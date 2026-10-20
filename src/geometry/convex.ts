import type { Point2 } from './types';

// These helpers require a convex, counter-clockwise outline. Concave paths
// should use Manifold CrossSection operations rather than half-plane clipping.
function edgeDistance(point: Point2, a: Point2, b: Point2): number {
  return ((b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0])) / Math.hypot(b[0] - a[0], b[1] - a[1]);
}

export function insideInset(point: Point2, outline: Point2[], distance: number): boolean {
  return outline.every((a, index) => edgeDistance(point, a, outline[(index + 1) % outline.length]) >= distance - 1e-7);
}

/** Half-plane clipping detects collapsed cavities before calling the CAD kernel. */
export function insetPoints(outline: Point2[], distance: number): Point2[] {
  let result = outline;
  for (let edge = 0; edge < outline.length && result.length; edge++) {
    const a = outline[edge];
    const b = outline[(edge + 1) % outline.length];
    const input = result;
    result = [];
    for (let index = 0; index < input.length; index++) {
      const current = input[index];
      const next = input[(index + 1) % input.length];
      const from = edgeDistance(current, a, b) - distance;
      const to = edgeDistance(next, a, b) - distance;
      if (from >= 0) result.push(current);
      if ((from < 0) !== (to < 0)) {
        const fraction = from / (from - to);
        result.push([current[0] + fraction * (next[0] - current[0]), current[1] + fraction * (next[1] - current[1])]);
      }
    }
  }
  return result;
}
