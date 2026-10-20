import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Box, LoaderCircle, MousePointer2 } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { GeometryMesh } from '../geometry/types';

interface ViewportProps {
  mesh: GeometryMesh | null;
  busy: boolean;
  error: string | null;
  gridVisible: boolean;
  resetToken: number;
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
  lastSize: number;
}

function fitView(state: SceneState) {
  const geometry = state.model.geometry;
  if (!geometry.getAttribute('position')) return;
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  if (!bounds) return;
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const radius = size.length() / 2;
  const halfFov = THREE.MathUtils.degToRad(state.camera.fov / 2);
  const horizontalHalfFov = Math.atan(Math.tan(halfFov) * state.camera.aspect);
  const distance = radius / Math.sin(Math.min(halfFov, horizontalHalfFov)) * 1.24;
  state.camera.near = Math.max(0.01, distance / 1000);
  state.camera.far = Math.max(10000, distance * 100);
  state.camera.position.copy(center).add(new THREE.Vector3(1.28, -1.6, 1.4).normalize().multiplyScalar(distance));
  state.camera.updateProjectionMatrix();
  state.controls.target.copy(center);
  state.controls.minDistance = Math.max(1, radius * 0.15);
  state.controls.maxDistance = Math.max(1000, radius * 20);
  state.controls.update();
  state.fitted = true;
  state.lastSize = radius;
}

export function Viewport({ mesh, busy, error, gridVisible, resetToken, ariaLabel, loadingTitle }: ViewportProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<SceneState | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);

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
    const state: SceneState = { scene, camera, renderer, controls, model, grid, fitted: false, lastSize: 0 };
    stateRef.current = state;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Home') { event.preventDefault(); fitView(state); }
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
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    });
    resizeObserver.observe(host);
    const { width, height } = host.getBoundingClientRect();
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);

    let frame = 0;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();
    const handleContextLost = (event: Event) => {
      event.preventDefault();
      setRenderError('The graphics connection was interrupted. The CAD geometry and STL export remain available. Reload if the preview does not recover.');
    };
    const handleContextRestored = () => setRenderError(null);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);
    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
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
    if (!mesh || error) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions.slice(), 3));
    geometry.setIndex(new THREE.BufferAttribute(mesh.indices.slice(), 1));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    state.model.geometry.dispose();
    state.model.geometry = geometry;
    const radius = geometry.boundingSphere?.radius ?? 1;
    if (!state.fitted || radius > state.lastSize * 2 || radius < state.lastSize / 2) fitView(state);
  }, [mesh, error]);

  useEffect(() => {
    if (stateRef.current) stateRef.current.grid.visible = gridVisible;
  }, [gridVisible]);

  useEffect(() => {
    if (stateRef.current) fitView(stateRef.current);
  }, [resetToken]);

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
