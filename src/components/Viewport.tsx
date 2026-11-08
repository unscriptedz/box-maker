import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Box, LoaderCircle, MousePointer2 } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { GeometryMesh } from '../geometry/types';
import { boundsAreInFrame, calculateCameraFrame, DEFAULT_VIEW_DIRECTION, significantSizeChange } from './camera-framing';
import { createViewportRendering, NEUTRAL_PALETTE, partColours } from './viewport-rendering';
import { installViewportEditing, type ModelLabel, type ViewportInteraction } from './viewport-editing';
import { nudgeNumber } from './ui/precision';

/** The part greys are display (sRGB) values, like the `--preview-*` tokens; a single-mesh model uses the box grey. */
const PLAIN_GREY = new THREE.Color().setRGB(...NEUTRAL_PALETTE[0], THREE.SRGBColorSpace);
/** Vertex colours are linear in three.js: convert the few distinct greys once each. */
function linearColours(colours: Float32Array): Float32Array {
  const linear = new Map<number, number>();
  for (let index = 0; index < colours.length; index++) {
    const value = colours[index];
    let converted = linear.get(value);
    if (converted === undefined) linear.set(value, converted = new THREE.Color().setRGB(value, value, value, THREE.SRGBColorSpace).r);
    colours[index] = converted;
  }
  return colours;
}

interface ViewportProps {
  mesh: GeometryMesh | null;
  busy: boolean;
  error: string | null;
  gridVisible: boolean;
  resetToken: number;
  fitToken: number;
  ariaLabel: string;
  loadingTitle: string;
  interaction?: ViewportInteraction;
  /** Measurements drawn beside the model, re-projected every frame. */
  labels?: readonly ModelLabel[];
}

interface SceneState {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  model: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  grid: THREE.GridHelper;
  fitted: boolean;
  lastSize: THREE.Vector3;
  sourceMesh: GeometryMesh | null;
  userAdjusted: boolean;
  invalidate: () => void;
  editor: ReturnType<typeof installViewportEditing> | null;
}

function fitView(state: SceneState, resetDirection = true) {
  state.editor?.cancel();
  const geometry = state.model.geometry;
  if (!geometry.getAttribute('position')) return;
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  if (!bounds) return;
  const direction = resetDirection ? DEFAULT_VIEW_DIRECTION : state.camera.position.clone().sub(state.controls.target);
  const frame = calculateCameraFrame(bounds, state.camera.getEffectiveFOV(), state.camera.aspect, direction);
  // Flush residual orbit/pan damping before setting a deliberate camera frame.
  const damping = state.controls.enableDamping;
  state.controls.enableDamping = false;
  state.controls.update();
  state.camera.near = frame.near;
  state.camera.far = frame.far;
  state.camera.position.copy(frame.position);
  state.camera.updateProjectionMatrix();
  state.controls.target.copy(frame.center);
  state.controls.minDistance = Math.max(1, frame.radius * 0.15);
  state.controls.maxDistance = Math.max(1000, frame.radius * 20);
  state.controls.update();
  state.controls.enableDamping = damping;
  state.fitted = true;
  state.userAdjusted = false;
  bounds.getSize(state.lastSize);
  state.invalidate();
}

export function Viewport({ mesh, busy, error, gridVisible, resetToken, fitToken, ariaLabel, loadingTitle, interaction, labels }: ViewportProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<SceneState | null>(null);
  const wallActionsRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<readonly ModelLabel[]>([]);
  labelsRef.current = labels ?? [];
  const labelElements = useRef(new Map<string, HTMLSpanElement>());
  const [renderError, setRenderError] = useState<string | null>(null);
  const [navigationMode, setNavigationMode] = useState<'rotate' | 'pan'>('rotate');
  const interactionRef = useRef<ViewportInteraction | undefined>(undefined);
  interactionRef.current = interaction ? { ...interaction, disabled: interaction.disabled || navigationMode === 'pan' || Boolean(renderError) } : undefined;
  const handledReset = useRef(resetToken);
  const handledFit = useRef(fitToken);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setRenderError('3D preview needs WebGL. Try enabling hardware acceleration in your browser.');
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.4;
    renderer.domElement.setAttribute('aria-label', ariaLabel);
    renderer.domElement.setAttribute('role', 'img');
    renderer.domElement.setAttribute('tabindex', '0');
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 10000);
    camera.up.set(0, 0, 1);
    camera.position.set(190, -240, 210);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.screenSpacePanning = true;
    controls.enablePan = true;
    controls.listenToKeyEvents(renderer.domElement);
    controls.target.set(0, 0, 20);
    controls.update();

    scene.add(new THREE.HemisphereLight(0xffffff, 0x5c5c5c, 2.5));
    const keyLight = new THREE.DirectionalLight(0xffffff, 3.2);
    keyLight.position.set(-120, -180, 300);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xffffff, 1.5);
    fillLight.position.set(150, 70, 120);
    scene.add(fillLight);
    const rimLight = new THREE.DirectionalLight(0xffffff, 1);
    rimLight.position.set(0, 150, 200);
    scene.add(rimLight);

    const material = new THREE.MeshStandardMaterial({ color: PLAIN_GREY, roughness: 0.64, metalness: 0.04, side: THREE.FrontSide, flatShading: true });
    const model = new THREE.Mesh(new THREE.BufferGeometry(), material);
    model.visible = false;
    scene.add(model);
    const grid = new THREE.GridHelper(1000, 50, 0x8c8c8c, 0x8c8c8c);
    grid.rotation.x = Math.PI / 2;
    grid.position.z = -0.06;
    grid.material.transparent = true;
    grid.material.opacity = 0.33;
    scene.add(grid);
    const rendering = createViewportRendering({
      controls,
      render: () => {
        renderer.render(scene, camera);
        renderer.domElement.dataset.renderedSize = `${renderer.domElement.width}x${renderer.domElement.height}`;
        // Only measure the host when there are labels to place.
        const { width: hostWidth, height: hostHeight } = labelsRef.current.length ? host.getBoundingClientRect() : { width: 0, height: 0 };
        for (const label of labelsRef.current) {
          const element = labelElements.current.get(label.id);
          if (!element) continue;
          const point = new THREE.Vector3(...label.position).project(camera);
          // Hidden behind the camera, outside the view or with no model to measure.
          const shown = model.visible && point.z > -1 && point.z < 1 && Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1;
          element.style.visibility = shown ? 'visible' : 'hidden';
          element.style.left = `${(point.x + 1) * hostWidth / 2}px`;
          element.style.top = `${(1 - point.y) * hostHeight / 2}px`;
        }
        const overlay = wallActionsRef.current;
        if (overlay) {
          const editing = interactionRef.current;
          const surface = editing?.surfaces.find(({ id }) => id === editing.selectedId);
          const point = surface?.anchor ? new THREE.Vector3(...surface.anchor).project(camera) : null;
          overlay.style.visibility = point && model.visible && point.z > -1 && point.z < 1 && Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1 ? 'visible' : 'hidden';
          if (point) {
            const { width, height } = host.getBoundingClientRect();
            const halfWidth = overlay.offsetWidth / 2 + 8;
            overlay.style.left = `${THREE.MathUtils.clamp((point.x + 1) * width / 2, halfWidth, width - halfWidth)}px`;
            overlay.style.top = `${THREE.MathUtils.clamp((1 - point.y) * height / 2 - 16, 50, height - 90)}px`;
          }
        }
      },
      onBusy: (busy) => renderer.domElement.setAttribute('aria-busy', String(busy)),
    });
    controls.addEventListener('change', rendering.invalidate);
    const state: SceneState = { scene, camera, renderer, controls, model, grid, fitted: false, lastSize: new THREE.Vector3(), sourceMesh: null, userAdjusted: false, invalidate: rendering.invalidate, editor: null };
    stateRef.current = state;
    state.editor = installViewportEditing({ element: renderer.domElement, camera, model, controls, scene, invalidate: rendering.invalidate, getInteraction: () => interactionRef.current, onUserEdit: () => { state.userAdjusted = true; } });
    const onStart = () => { state.userAdjusted = true; };
    controls.addEventListener('start', onStart);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Home') { event.preventDefault(); fitView(state); }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-'].includes(event.key)) state.userAdjusted = true;
      if (!['+', '=', '-'].includes(event.key)) return;
      event.preventDefault();
      const offset = camera.position.clone().sub(controls.target);
      const distance = THREE.MathUtils.clamp(offset.length() * (event.key === '-' ? 1.1 : 1 / 1.1), controls.minDistance, controls.maxDistance);
      camera.position.copy(controls.target).add(offset.setLength(distance));
      controls.update();
    };
    renderer.domElement.addEventListener('keydown', onKeyDown);

    const resizeObserver = new ResizeObserver(() => {
      const { width, height } = host.getBoundingClientRect();
      if (!width || !height) return;
      const oldAspect = camera.aspect;
      if (Math.abs((width / height) / oldAspect - 1) > .02) state.editor?.cancel();
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      if (state.fitted && Math.abs(camera.aspect / oldAspect - 1) > .02) fitView(state, false);
      rendering.invalidate();
    });
    resizeObserver.observe(host);
    const { width, height } = host.getBoundingClientRect();
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);

    rendering.invalidate();
    const handleContextLost = (event: Event) => {
      event.preventDefault();
      state.editor?.cancel();
      setRenderError('The graphics connection was interrupted. The CAD geometry and STL export remain available. Reload if the preview does not recover.');
    };
    const handleContextRestored = () => { setRenderError(null); rendering.invalidate(); };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);
    return () => {
      state.editor?.dispose();
      controls.removeEventListener('change', rendering.invalidate);
      rendering.dispose();
      resizeObserver.disconnect();
      controls.removeEventListener('start', onStart);
      controls.dispose();
      model.geometry.dispose();
      material.dispose();
      grid.geometry.dispose();
      grid.material.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      renderer.domElement.removeEventListener('keydown', onKeyDown);
      renderer.dispose();
      renderer.domElement.remove();
      stateRef.current = null;
    };
  }, []);

  useEffect(() => {
    stateRef.current?.renderer.domElement.setAttribute('aria-label', ariaLabel);
  }, [ariaLabel]);

  // New label text or positions arrive with the parameters, before the mesh: re-project them now.
  useEffect(() => { stateRef.current?.invalidate(); }, [labels]);

  useEffect(() => {
    const state = stateRef.current;
    if (!state) return;
    state.model.visible = Boolean(mesh) && !error;
    state.invalidate();
    if (!mesh || error || busy) return;
    const changed = mesh !== state.sourceMesh;
    if (changed) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions.slice(), 3));
      geometry.setIndex(new THREE.BufferAttribute(mesh.indices.slice(), 1));
      // Multi-part designs paint each preview run its own grey; single meshes keep the plain material colour.
      const greys = partColours(mesh);
      const colours = greys && linearColours(greys);
      if (colours) geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
      const material = state.model.material;
      if (material.vertexColors !== Boolean(colours)) {
        material.vertexColors = Boolean(colours);
        material.color.set(colours ? 0xffffff : PLAIN_GREY);
        material.needsUpdate = true;
      }
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      state.model.geometry.dispose();
      state.model.geometry = geometry;
      state.sourceMesh = mesh;
    }
    const bounds = state.model.geometry.boundingBox;
    if (!bounds) return;
    const size = bounds.getSize(new THREE.Vector3());
    if (handledReset.current !== resetToken) {
      fitView(state);
      handledReset.current = resetToken;
      handledFit.current = fitToken;
    } else if (handledFit.current !== fitToken) {
      fitView(state, false);
      handledFit.current = fitToken;
    } else if (!state.fitted || (changed && ((!interaction && significantSizeChange(state.lastSize, size)) || (!state.userAdjusted && !boundsAreInFrame(bounds, state.camera))))) {
      fitView(state, !state.fitted);
    }
    state.lastSize.copy(size);
  }, [mesh, error, busy, resetToken, fitToken]);

  useEffect(() => {
    if (stateRef.current) {
      stateRef.current.grid.visible = gridVisible;
      stateRef.current.invalidate();
    }
  }, [gridVisible]);

  useEffect(() => {
    const state = stateRef.current;
    if (!state) return;
    state.controls.mouseButtons.LEFT = navigationMode === 'pan' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
    state.controls.touches.ONE = navigationMode === 'pan' ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    state.editor?.refresh();
  }, [navigationMode, interaction, mesh, busy, error, renderError]);

  const selected = interaction?.surfaces.find(({ id }) => id === interaction.selectedId);
  const nudge = (direction: number, step: number) => {
    if (!interaction || interaction.disabled || !selected || navigationMode === 'pan') return;
    if (interaction.onStart(selected.id)) {
      interaction.onMove(selected.id, nudgeNumber(selected.position, step, direction, selected.min, selected.max));
      interaction.onEnd();
    }
  };

  const visibleError = error ?? renderError;
  const editDisabled = interaction?.disabled || navigationMode === 'pan' || Boolean(renderError);
  const lowerLabel = selected?.nudgeLabels?.lower ?? (selected?.axis === 'z' ? 'Lower selected side' : selected?.kind === 'side' ? selected.axis === 'x' ? 'Make tray shorter' : 'Make tray narrower' : selected?.axis === 'x' ? 'Move divider left' : 'Move divider forward');
  const raiseLabel = selected?.nudgeLabels?.raise ?? (selected?.axis === 'z' ? 'Raise selected side' : selected?.kind === 'side' ? selected.axis === 'x' ? 'Make tray longer' : 'Make tray wider' : selected?.axis === 'x' ? 'Move divider right' : 'Move divider backward');
  return (
    <div className="viewport-content">
      <div className="three-host" ref={hostRef} />
      {!visibleError && labels?.map((label) => <span key={label.id} className="model-label" data-testid={`model-label-${label.id}`} style={{ visibility: 'hidden' }}
        ref={(element) => { if (element) labelElements.current.set(label.id, element); else labelElements.current.delete(label.id); }}>{label.text}</span>)}
      {visibleError && <div className="viewport-message" role="alert"><AlertCircle size={26} /><strong>{error ? 'Let’s adjust your design' : '3D preview unavailable'}</strong><span>{visibleError}</span></div>}
      {!visibleError && busy && !mesh && <div className="viewport-message"><LoaderCircle className="spin" size={25} /><strong>{loadingTitle}</strong><span>Calculating printable geometry…</span></div>}
      {!visibleError && !busy && !mesh && <div className="viewport-message"><Box size={28} /><strong>Your design will appear here</strong></div>}
      {/* The error overlay and export panel report problems; only show transient progress here. */}
      {!visibleError && busy && mesh && <div className="viewport-topline"><span className="live-label is-busy"><span /> Updating geometry</span></div>}
      {!visibleError && interaction && <div className="viewport-navigation" role="group" aria-label="3D view navigation"><button type="button" aria-pressed={navigationMode === 'rotate'} onClick={() => setNavigationMode('rotate')}>Rotate view</button><button type="button" aria-pressed={navigationMode === 'pan'} onClick={() => setNavigationMode('pan')}>Move view</button></div>}
      {!visibleError && selected && <>
        <div className="viewport-wall-tools" role="group" aria-label={selected.kind === 'side' ? 'Selected 3D side' : 'Selected 3D divider'}>
          <strong>{selected.label}</strong>
          <span>{new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 }).format(selected.position - selected.displayOffset)} {selected.measurementLabel ?? `mm from inside ${selected.axis === 'x' ? 'left' : 'front'} edge`}</span>
          <div>
            <button type="button" disabled={editDisabled || selected.position <= selected.min} aria-label={lowerLabel} onClick={(event) => nudge(-1, event.altKey ? .1 : event.shiftKey ? 10 : 1)}>{selected.axis === 'x' ? '←' : '↓'} 1 mm</button>
            <button type="button" disabled={editDisabled || selected.position >= selected.max} aria-label={raiseLabel} onClick={(event) => nudge(1, event.altKey ? .1 : event.shiftKey ? 10 : 1)}>{selected.axis === 'x' ? '→' : '↑'} 1 mm</button>
            <button type="button" aria-label={selected.deselectLabel ?? 'Deselect divider'} onClick={() => interaction?.onSelect(null)}>Done</button>
          </div>
          <small>{selected.guidance ?? 'Use + on the wall to add a divider, or − to remove it.'}</small>
          {selected.actions?.some((action) => action.placement === 'panel') && <div>{selected.actions.filter((action) => action.placement === 'panel').map((action) => <button type="button" key={action.id} disabled={editDisabled || action.disabled} title={action.guidance} onClick={() => interaction?.onAction?.(selected.id, action.id)}>{action.text}</button>)}</div>}
        </div>
        <div ref={wallActionsRef} className="viewport-wall-actions" role="group" aria-label="Actions on selected wall">
          {selected.handles?.map((handle) => <button type="button" key={handle.id} className={handle.id.startsWith('resize-') ? 'wall-resize-grip' : 'wall-height-grip'} aria-label={handle.label} title={handle.guidance} disabled={editDisabled} onPointerDown={(event) => stateRef.current?.editor?.beginSurface(event.nativeEvent, handle.id)}>{handle.text}</button>)}
          {selected.actions?.filter((action) => action.placement !== 'panel').map((action) => <button type="button" key={action.id} disabled={editDisabled || action.disabled} aria-label={action.label} title={`${action.label}${action.guidance ? `. ${action.guidance}` : ''}${action.disabled ? ' — not enough space, or maximum count reached.' : ''}`} onClick={() => interaction?.onAction?.(selected.id, action.id)}>{action.text}</button>)}
        </div>
      </>}
      <div className="viewport-help"><MousePointer2 size={13} /><span className="gesture-desktop">{navigationMode === 'pan' ? 'Drag to move view' : interaction ? interaction.hint?.desktop ?? 'Drag a divider to edit · Alt-drag to rotate' : 'Drag to orbit'}<span className="help-divider">·</span>Scroll to zoom<span className="help-divider">·</span>Right-drag to pan</span><span className="gesture-touch">{navigationMode === 'pan' ? 'Drag to move view' : interaction ? interaction.hint?.touch ?? 'Drag a divider to edit · Empty space rotates' : 'Drag to orbit'}<span className="help-divider">·</span>Pinch to zoom</span></div>
      <div className="axis-key" aria-label="Z up coordinate system"><span className="axis axis-z">Z</span><span className="axis axis-y">Y</span><span className="axis axis-x">X</span><i className="axis-line z-line" /><i className="axis-line y-line" /><i className="axis-line x-line" /></div>
    </div>
  );
}
