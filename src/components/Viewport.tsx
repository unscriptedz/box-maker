import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Box, LoaderCircle, MousePointer2 } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { GeometryMesh } from '../geometry/types';
import { boundsAreInFrame, calculateCameraFrame, DEFAULT_VIEW_DIRECTION, significantSizeChange } from './camera-framing';
import { createViewportRendering } from './viewport-rendering';

interface ViewportProps {
  mesh: GeometryMesh | null;
  busy: boolean;
  error: string | null;
  gridVisible: boolean;
  resetToken: number;
  fitToken: number;
  ariaLabel: string;
  loadingTitle: string;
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
}

function fitView(state: SceneState, resetDirection = true) {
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

export function Viewport({ mesh, busy, error, gridVisible, resetToken, fitToken, ariaLabel, loadingTitle }: ViewportProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<SceneState | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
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

    scene.add(new THREE.HemisphereLight(0xf1f5ff, 0x5e5361, 2.5));
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 3.2);
    keyLight.position.set(-120, -180, 300);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xb7d8ff, 1.5);
    fillLight.position.set(150, 70, 120);
    scene.add(fillLight);
    const rimLight = new THREE.DirectionalLight(0xffffff, 1);
    rimLight.position.set(0, 150, 200);
    scene.add(rimLight);

    const material = new THREE.MeshStandardMaterial({ color: 0xe6b89a, roughness: 0.64, metalness: 0.04, side: THREE.FrontSide, flatShading: true });
    const model = new THREE.Mesh(new THREE.BufferGeometry(), material);
    model.visible = false;
    scene.add(model);
    const grid = new THREE.GridHelper(1000, 50, 0x526174, 0x344052);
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
      },
      onBusy: (busy) => renderer.domElement.setAttribute('aria-busy', String(busy)),
    });
    controls.addEventListener('change', rendering.invalidate);
    const state: SceneState = { scene, camera, renderer, controls, model, grid, fitted: false, lastSize: new THREE.Vector3(), sourceMesh: null, userAdjusted: false, invalidate: rendering.invalidate };
    stateRef.current = state;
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
      setRenderError('The graphics connection was interrupted. The CAD geometry and STL export remain available. Reload if the preview does not recover.');
    };
    const handleContextRestored = () => { setRenderError(null); rendering.invalidate(); };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);
    return () => {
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
    } else if (!state.fitted || (changed && (significantSizeChange(state.lastSize, size) || (!state.userAdjusted && !boundsAreInFrame(bounds, state.camera))))) {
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

  const visibleError = error ?? renderError;
  return (
    <div className="viewport-content">
      <div className="three-host" ref={hostRef} />
      {visibleError && <div className="viewport-message" role="alert"><AlertCircle size={26} /><strong>{error ? 'Let’s adjust your design' : '3D preview unavailable'}</strong><span>{visibleError}</span></div>}
      {!visibleError && busy && !mesh && <div className="viewport-message"><LoaderCircle className="spin" size={25} /><strong>{loadingTitle}</strong><span>Calculating printable geometry…</span></div>}
      {!visibleError && !busy && !mesh && <div className="viewport-message"><Box size={28} /><strong>Your design will appear here</strong></div>}
      <div className="viewport-topline"><span className="view-label"><span /> PERSPECTIVE</span><span className={`live-label ${busy ? 'is-busy' : ''}`}><span /> {visibleError ? error ? 'Check your settings' : 'Preview unavailable' : busy ? 'Updating geometry' : 'Live preview'}</span></div>
      <div className="viewport-help"><MousePointer2 size={13} /><span className="gesture-desktop">Drag to orbit<span className="help-divider">·</span>Scroll to zoom<span className="help-divider">·</span>Right-drag to pan</span><span className="gesture-touch">Drag to orbit<span className="help-divider">·</span>Pinch to zoom</span></div>
      <div className="axis-key" aria-label="Z up coordinate system"><span className="axis axis-z">Z</span><span className="axis axis-y">Y</span><span className="axis axis-x">X</span><i className="axis-line z-line" /><i className="axis-line y-line" /><i className="axis-line x-line" /></div>
    </div>
  );
}
