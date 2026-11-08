import { describe, expect, it, vi } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { advanceCamera, createViewportRendering, NEUTRAL_PALETTE, partColours } from '../src/components/viewport-rendering';
import type { GeometryMesh } from '../src/geometry/types';

class ControlSurface extends EventTarget {
  clientWidth = 868;
  clientHeight = 480;
  style = { touchAction: '' };
  getRootNode() { return this; }
}

function panScenario() {
  const surface = new ControlSurface();
  const camera = new PerspectiveCamera(35, 868 / 480, .1, 10000);
  camera.up.set(0, 0, 1);
  camera.position.set(190, -240, 210);
  const controls = new OrbitControls(camera, surface as unknown as HTMLElement);
  controls.target.set(0, 0, 25);
  controls.enableDamping = true;
  controls.dampingFactor = .08;
  controls.screenSpacePanning = true;
  controls.update();
  controls.listenToKeyEvents(surface as unknown as HTMLElement);
  camera.updateMatrixWorld(true);
  const startX = new Vector3(0, 0, 25).project(camera).x;
  for (let i = 0; i < 8; i++) surface.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code: 'ArrowRight', ctrlKey: false, metaKey: false, shiftKey: false }));
  return { camera, controls, startX };
}

describe('elapsed-time camera damping', () => {
  it.each([5, 10, 30, 60, 120])('settles the same real keyboard pan at %s fps', (fps) => {
    const { camera, controls, startX } = panScenario();
    for (let i = 0; i < fps * 2; i++) advanceCamera(controls, 1 / fps);
    camera.updateMatrixWorld(true);
    const center = new Vector3(0, 0, 25).project(camera);
    const movement = (center.x - startX) * 868 / 2;
    expect(Math.abs(movement)).toBeCloseTo(8 * controls.keyPanSpeed, 1);
    const settled = camera.position.clone();
    for (let i = 0; i < fps; i++) advanceCamera(controls, 1 / fps);
    expect(camera.position.distanceTo(settled)).toBeLessThan(.01);
    expect(controls.dampingFactor).toBe(.08);
    controls.dispose();
  });

  it('keeps the normal damping factor for input-event updates, including after an update error', () => {
    const controls = { dampingFactor: .08, update: vi.fn(() => { throw new Error('test'); }) };
    expect(() => advanceCamera(controls, .1)).toThrow('test');
    expect(controls.dampingFactor).toBe(.08);
  });
});

describe('viewport rendering lifecycle', () => {
  function scenario() {
    let now = 0, nextId = 0;
    const frames = new Map<number, FrameRequestCallback>();
    const busy: boolean[] = [];
    const controls = { dampingFactor: .08, update: vi.fn(() => false) };
    const render = vi.fn();
    const loop = createViewportRendering({ controls, render, onBusy: (value) => busy.push(value), now: () => now,
      requestFrame: (callback) => { const id = ++nextId; frames.set(id, callback); return id; },
      cancelFrame: (id) => { frames.delete(id); },
    });
    const step = () => { now += 100; const scheduled = [...frames.values()]; frames.clear(); scheduled.forEach((callback) => callback(now)); };
    return { loop, frames, controls, render, busy, step };
  }

  it('coalesces invalidations and stops rendering an unchanged scene', () => {
    const s = scenario();
    s.loop.invalidate(); s.loop.invalidate(); s.loop.invalidate();
    expect(s.frames.size).toBe(1);
    expect(s.busy).toEqual([true]);
    s.step();
    expect(s.render).toHaveBeenCalledTimes(1);
    expect(s.busy).toEqual([true, false]);
    s.step(); s.step();
    expect(s.render).toHaveBeenCalledTimes(1);
    s.loop.invalidate(); s.step();
    expect(s.render).toHaveBeenCalledTimes(2);
  });

  it('reports settled only after drawing the last damping frame', () => {
    const s = scenario();
    s.controls.update.mockReturnValueOnce(true).mockReturnValueOnce(true).mockReturnValue(false);
    s.render.mockImplementation(() => { expect(s.busy.at(-1)).toBe(true); });
    s.loop.invalidate(); s.step(); s.step();
    expect(s.busy).toEqual([true]);
    s.step();
    expect(s.render).toHaveBeenCalledTimes(3);
    expect(s.busy).toEqual([true, false]);
    expect(s.frames.size).toBe(0);
  });

  it('handles an invalidation emitted during controls.update without duplicate loops', () => {
    const s = scenario();
    s.controls.update.mockImplementationOnce(() => { s.loop.invalidate(); return true; });
    s.loop.invalidate(); s.step();
    expect(s.frames.size).toBe(1);
    s.step();
    expect(s.render).toHaveBeenCalledTimes(2);
    expect(s.frames.size).toBe(0);
  });

  it('cancels queued frames and ignores invalidations after disposal', () => {
    const s = scenario();
    s.loop.invalidate();
    const delayed = [...s.frames.values()][0];
    s.loop.dispose(); s.loop.invalidate(); s.step(); delayed(1000);
    expect(s.frames.size).toBe(0);
    expect(s.render).not.toHaveBeenCalled();
  });
});

describe('partColours', () => {
  const single: GeometryMesh = { positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]), volume: 1, surfaceArea: 1, triangleCount: 1, bounds: { min: [0, 0, 0], max: [1, 1, 1] } };
  it('returns null for single meshes', () => {
    expect(partColours(single)).toBeNull();
  });
  it('colours the vertices of each part in neutral greys, in part order', () => {
    const two: GeometryMesh = { ...single, positions: new Float32Array(18), indices: new Uint32Array([0, 1, 2, 3, 4, 5]), triangleCount: 2, parts: [
      { id: 'a', label: 'A', filename: 'a', mesh: single, previewTriangles: 1 },
      { id: 'b', label: 'B', filename: 'b', mesh: single, previewTriangles: 1 },
    ] };
    const colours = partColours(two)!;
    expect(colours).toHaveLength(18);
    expect(Array.from(colours.slice(0, 3))).toEqual(Array.from(new Float32Array(NEUTRAL_PALETTE[0])));
    expect(Array.from(colours.slice(9, 12))).toEqual(Array.from(new Float32Array(NEUTRAL_PALETTE[1])));
  });
});

describe('partColours with coloured pieces', () => {
  it('ignores piece colours and paints every run in order with the next grey', () => {
    const single: GeometryMesh = { positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]), volume: 1, surfaceArea: 1, triangleCount: 1, bounds: { min: [0, 0, 0], max: [1, 1, 1] } };
    const mesh: GeometryMesh = { ...single, positions: new Float32Array(36), indices: new Uint32Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), triangleCount: 4, parts: [
      { id: 'box', label: 'box', filename: 'box', mesh: single, previewTriangles: 1, previewPieces: [{ triangles: 1, colour: [0.6, 0.7, 0.6] }] },
      { id: 'plate', label: 'plate', filename: 'plate', mesh: single, previewTriangles: 2, previewPieces: [{ triangles: 1, colour: [1, 1, 1] }, { triangles: 1, colour: [1, 0.5, 0.5] }] },
      { id: 'extra', label: 'extra', filename: 'extra', mesh: single, previewTriangles: 1 },
    ] };
    const colours = partColours(mesh)!;
    const grey = (run: number) => Array.from(new Float32Array(NEUTRAL_PALETTE[run]));
    expect(Array.from(colours.slice(0, 3))).toEqual(grey(0));
    expect(Array.from(colours.slice(9, 12))).toEqual(grey(1));
    expect(Array.from(colours.slice(18, 21))).toEqual(grey(2));
    expect(Array.from(colours.slice(27, 30))).toEqual(grey(0));
  });
  it('has three distinct neutral greys: box, plate and letters', () => {
    expect(NEUTRAL_PALETTE).toEqual([[0.80, 0.80, 0.80], [0.62, 0.62, 0.62], [0.30, 0.30, 0.30]]);
  });
});
