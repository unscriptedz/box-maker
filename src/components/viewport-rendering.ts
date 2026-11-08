import type { Colour, GeometryMesh } from '../geometry/types';

interface DampedControls {
  dampingFactor: number;
  update: () => boolean;
}

/** OrbitControls damping is per update, even when update receives deltaTime.
 * Preserve the existing 60 Hz feel while consuming inertia by elapsed time. */
export function advanceCamera(controls: DampedControls, elapsedSeconds: number): boolean {
  const factor = controls.dampingFactor;
  controls.dampingFactor = 1 - Math.pow(1 - factor, Math.max(0, elapsedSeconds) * 60);
  try { return controls.update(); }
  finally { controls.dampingFactor = factor; }
}

interface ViewportRenderingOptions {
  controls: DampedControls;
  render: () => void;
  onBusy: (busy: boolean) => void;
  requestFrame?: (callback: FrameRequestCallback) => number;
  cancelFrame?: (id: number) => void;
  now?: () => number;
}

/** Draw changes and damping frames, then leave the idle GPU/CPU available to CAD
 * and input. Busy becomes false only after the final frame has been rendered. */
export function createViewportRendering({ controls, render, onBusy, requestFrame = requestAnimationFrame, cancelFrame = cancelAnimationFrame, now = () => performance.now() }: ViewportRenderingOptions) {
  let pending: number | null = null;
  let active = false;
  let disposed = false;
  let previousTime = 0;

  const invalidate = () => {
    if (disposed || pending !== null) return;
    if (!active) { previousTime = now(); active = true; onBusy(true); }
    pending = requestFrame(draw);
  };
  const draw: FrameRequestCallback = (time) => {
    if (disposed) return;
    pending = null;
    const moving = advanceCamera(controls, (time - previousTime) / 1000);
    previousTime = time;
    render();
    if (moving) invalidate();
    if (pending === null) { active = false; onBusy(false); }
  };
  return {
    invalidate,
    dispose: () => {
      disposed = true;
      if (pending !== null) cancelFrame(pending);
      pending = null;
    },
  };
}

/** Neutral preview greys (RGB 0–1), cycled per preview run: box, then plate (or tray letters), then letters.
 * The owner chooses filament colours at print time, so the preview never suggests one. */
export const NEUTRAL_PALETTE: readonly Colour[] = [[0.80, 0.80, 0.80], [0.62, 0.62, 0.62], [0.30, 0.30, 0.30]];

/** One RGB triple per preview vertex; null for single meshes. Every preview run — each
 * `previewPieces` entry, or a whole part without pieces — takes the next neutral grey in
 * order, so the box, plate slab and letters stay distinct. Piece colours are ignored. */
export function partColours(mesh: GeometryMesh): Float32Array | null {
  if (!mesh.parts) return null;
  const colours = new Float32Array(mesh.positions.length);
  let triangle = 0;
  let run = 0;
  const paint = (count: number) => {
    const [r, g, b] = NEUTRAL_PALETTE[run++ % NEUTRAL_PALETTE.length];
    for (let end = triangle + count; triangle < end; triangle++) {
      for (let corner = 0; corner < 3; corner++) {
        const vertex = mesh.indices[triangle * 3 + corner] * 3;
        colours[vertex] = r; colours[vertex + 1] = g; colours[vertex + 2] = b;
      }
    }
  };
  for (const part of mesh.parts) {
    if (part.previewPieces) for (const piece of part.previewPieces) paint(piece.triangles);
    else paint(part.previewTriangles);
  }
  return colours;
}
