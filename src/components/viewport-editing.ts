import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { nudgeNumber, snapTravel } from './ui/precision';

/** Generator-neutral, world-millimetre edit targets; never part of STL geometry. */
export interface EditableSurface {
  id: string;
  label: string;
  axis: 'x' | 'y' | 'z';
  position: number;
  min: number;
  max: number;
  displayOffset: number;
  kind?: 'side';
  pickable?: boolean;
  /** Parameter change per mm of pointer travel (centred resizing uses ±2). */
  movementScale?: number;
  /** Names of the nudge buttons for this surface; the divider and tray wording is used when absent. */
  nudgeLabels?: { lower: string; raise: string };
  /** Accessible name of the Done button that deselects this surface; the divider wording is used when absent. */
  deselectLabel?: string;
  guidance?: string;
  handles?: readonly { id: string; label: string; text: string; guidance: string }[];
  measurementLabel?: string;
  anchor?: [number, number, number];
  actions?: readonly { id: string; label: string; text: string; disabled?: boolean; guidance?: string; placement?: 'panel' }[];
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

/** A measurement shown beside the model at a world-millimetre point. */
export interface ModelLabel { id: string; text: string; position: [number, number, number] }

/** Gesture help shown under the view; the divider wording is used when absent. */
export interface ViewportHint { desktop: string; touch: string }

export interface ViewportInteraction {
  surfaces: readonly EditableSurface[];
  hint?: ViewportHint;
  selectedId: string | null;
  disabled: boolean;
  onSelect: (id: string | null) => void;
  onStart: (id: string) => boolean;
  onMove: (id: string, position: number) => void;
  onEnd: () => void;
  onCancel: () => void;
  onAction?: (id: string, action: string) => void;
}

/** Choose the visible wall face at a mesh ray hit, including crossing dividers. */
export function surfaceAtPoint(surfaces: readonly EditableSurface[], point: THREE.Vector3, normal: THREE.Vector3) {
  return surfaces.filter(({ bounds, pickable }) => pickable !== false && point.toArray().every((v, i) => v >= bounds.min[i] - .001 && v <= bounds.max[i] + .001))
    .sort((a, b) => Math.abs(normal[b.axis]) - Math.abs(normal[a.axis])
      || Math.abs(point[a.axis] - a.position) - Math.abs(point[b.axis] - b.position))[0] ?? null;
}

/** A camera-facing plane containing the translation axis, stable after orbiting. */
export function dividerDragPlane(cameraDirection: THREE.Vector3, axis: 'x' | 'y' | 'z', anchor: THREE.Vector3) {
  const normal = cameraDirection.clone();
  normal[axis] = 0;
  if (normal.lengthSq() < 1e-8) return null;
  return new THREE.Plane().setFromNormalAndCoplanarPoint(normal.normalize(), anchor);
}

/** Own event routing so editing and OrbitControls never handle the same gesture. */
export function installViewportEditing({ element, camera, model, controls, scene, invalidate, getInteraction, onUserEdit }: {
  element: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  model: THREE.Mesh;
  controls: OrbitControls;
  scene: THREE.Scene;
  invalidate: () => void;
  getInteraction: () => ViewportInteraction | undefined;
  onUserEdit: () => void;
}) {
  const raycaster = new THREE.Raycaster();
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshBasicMaterial({ color: 0xf39460, transparent: true, opacity: .35, depthWrite: false, toneMapped: false });
  const highlight = new THREE.Mesh(geometry, material);
  const outlineGeometry = new THREE.EdgesGeometry(geometry);
  const outlineMaterial = new THREE.LineBasicMaterial({ color: 0xffa16a, depthWrite: false, toneMapped: false });
  highlight.add(new THREE.LineSegments(outlineGeometry, outlineMaterial));
  highlight.visible = false;
  scene.add(highlight);
  let hover: string | null = null;
  let active: { surface: EditableSurface; plane: THREE.Plane; anchor: THREE.Vector3; pointer: number; previousEnabled: boolean; callbacks: ViewportInteraction } | null = null;
  const setRay = (x: number, y: number) => {
    const box = element.getBoundingClientRect();
    if (!box.width || !box.height) return;
    raycaster.setFromCamera(new THREE.Vector2((x - box.left) / box.width * 2 - 1, -(y - box.top) / box.height * 2 + 1), camera);
  };
  const refresh = () => {
    const interaction = getInteraction();
    const surface = interaction?.surfaces.find(({ id }) => id === (active?.surface.id ?? hover ?? interaction.selectedId));
    highlight.visible = Boolean(surface && model.visible);
    if (surface) {
      const box = new THREE.Box3(new THREE.Vector3(...surface.bounds.min), new THREE.Vector3(...surface.bounds.max));
      box.getCenter(highlight.position);
      box.getSize(highlight.scale).addScalar(.04);
    }
    element.style.cursor = active ? 'grabbing' : hover && !interaction?.disabled ? surface?.axis === 'z' ? 'ns-resize' : 'grab' : '';
    invalidate();
  };
  const pick = (event: PointerEvent) => {
    const interaction = getInteraction();
    if (!interaction || interaction.disabled || !model.visible || !model.geometry.getAttribute('position')) return null;
    setRay(event.clientX, event.clientY);
    const hit = raycaster.intersectObject(model, false)[0];
    if (!hit?.face) return null;
    const normal = hit.face.normal.clone().transformDirection(model.matrixWorld);
    const surface = surfaceAtPoint(interaction.surfaces, hit.point, normal);
    return surface ? { surface, hit: hit.point } : null;
  };
  const stop = (cancel: boolean) => {
    if (!active) return;
    const current = active;
    active = null;
    controls.enabled = current.previousEnabled;
    if (element.hasPointerCapture(current.pointer)) element.releasePointerCapture(current.pointer);
    if (cancel) current.callbacks.onCancel(); else current.callbacks.onEnd();
    refresh();
  };
  const down = (event: PointerEvent, forcedId?: string) => {
    if (active) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    // Alt-drag always navigates, including over a divider.
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const interaction = getInteraction();
    const forced = forcedId && !interaction?.disabled ? interaction?.surfaces.find(({ id }) => id === forcedId) : null;
    const picked = forced ? { surface: forced, hit: forced.anchor ? new THREE.Vector3(...forced.anchor) : new THREE.Vector3(...forced.bounds.min).add(new THREE.Vector3(...forced.bounds.max)).multiplyScalar(.5) } : pick(event);
    if (!picked || !interaction) return;
    interaction.onSelect(picked.surface.id);
    const plane = dividerDragPlane(camera.getWorldDirection(new THREE.Vector3()), picked.surface.axis, picked.hit);
    if (forced && plane) {
      setRay(event.clientX, event.clientY);
      raycaster.ray.intersectPlane(plane, picked.hit);
    }
    if (!plane || !interaction.onStart(picked.surface.id)) return;
    event.preventDefault(); event.stopImmediatePropagation();
    // Consume residual damping without moving the visible camera.
    const position = camera.position.clone(), target = controls.target.clone(), damping = controls.enableDamping;
    controls.enableDamping = false; controls.update();
    camera.position.copy(position); controls.target.copy(target); controls.update(); controls.enableDamping = damping;
    active = { surface: picked.surface, plane, anchor: picked.hit, pointer: event.pointerId, previousEnabled: controls.enabled, callbacks: interaction };
    controls.enabled = false;
    onUserEdit();
    element.focus({ preventScroll: true });
    element.setPointerCapture(event.pointerId);
    hover = picked.surface.id;
    refresh();
  };
  const move = (event: PointerEvent) => {
    if (active) {
      event.preventDefault(); event.stopImmediatePropagation();
      if (event.pointerId !== active.pointer) return;
      setRay(event.clientX, event.clientY);
      const point = raycaster.ray.intersectPlane(active.plane, new THREE.Vector3());
      if (!point) return;
      const { surface } = active;
      // 0.1 mm steps added with exact decimals (no 44.800000000000004).
      const travel = (point[surface.axis] - active.anchor[surface.axis]) * (surface.movementScale ?? 1);
      active.callbacks.onMove(surface.id, Math.min(surface.max, Math.max(surface.min, snapTravel(surface.position, travel))));
      refresh();
      return;
    }
    if (event.buttons) return;
    const id = pick(event)?.surface.id ?? null;
    if (id !== hover) { hover = id; refresh(); }
  };
  const up = (event: PointerEvent) => {
    if (!active || event.pointerId !== active.pointer) return;
    event.preventDefault(); event.stopImmediatePropagation(); stop(false);
  };
  const lost = () => stop(true);
  const leave = () => { if (!active) { hover = null; refresh(); } };
  const key = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && active) { event.preventDefault(); event.stopImmediatePropagation(); stop(true); return; }
    const interaction = getInteraction();
    const surface = interaction?.surfaces.find(({ id }) => id === interaction.selectedId);
    if (!interaction || interaction.disabled || !surface || event.target !== element || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault(); event.stopImmediatePropagation();
    const direction = ['ArrowLeft', 'ArrowDown'].includes(event.key) ? -1 : 1;
    const step = event.altKey ? .1 : event.shiftKey ? 10 : 1;
    if (interaction.onStart(surface.id)) {
      interaction.onMove(surface.id, nudgeNumber(surface.position, step, direction, surface.min, surface.max));
      interaction.onEnd();
    }
  };
  element.addEventListener('pointerdown', down, true);
  element.addEventListener('pointermove', move, true);
  element.addEventListener('pointerup', up, true);
  element.addEventListener('pointercancel', lost, true);
  element.addEventListener('lostpointercapture', lost);
  element.addEventListener('pointerleave', leave);
  element.addEventListener('keydown', key, true);
  window.addEventListener('keydown', key, true);
  window.addEventListener('blur', lost);
  return {
    beginSurface: (event: PointerEvent, id: string) => down(event, id),
    cancel: () => stop(true),
    refresh: () => { if (active && getInteraction()?.disabled) stop(true); refresh(); },
    dispose: () => {
      stop(true);
      element.removeEventListener('pointerdown', down, true);
      element.removeEventListener('pointermove', move, true);
      element.removeEventListener('pointerup', up, true);
      element.removeEventListener('pointercancel', lost, true);
      element.removeEventListener('lostpointercapture', lost);
      element.removeEventListener('pointerleave', leave);
      element.removeEventListener('keydown', key, true);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('blur', lost);
      scene.remove(highlight); geometry.dispose(); material.dispose(); outlineGeometry.dispose(); outlineMaterial.dispose();
    },
  };
}
