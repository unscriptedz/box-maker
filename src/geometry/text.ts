import { FontLoader, type FontData } from 'three/examples/jsm/loaders/FontLoader.js';
import fontData from 'three/examples/fonts/helvetiker_regular.typeface.json';
import type { Shape } from 'three';
import type { Point2 } from './types';

const font = new FontLoader().parse(fontData as FontData);

export function unsupportedCharacters(label: string): string[] {
  return [...new Set([...label].filter((character) => !font.data.glyphs[character]))];
}

function signedArea(points: Point2[]): number {
  return points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + point[0] * next[1] - next[0] * point[1];
  }, 0) / 2;
}

function contour(points: { x: number; y: number }[], positive: boolean): Point2[] {
  const result = points.map(({ x, y }): Point2 => [x, y]);
  // Three closes its sampled curves by repeating the first vertex. Manifold
  // consumes implicitly closed contours, and uses CCW outer / CW hole winding.
  if (result.length > 1 && Math.hypot(result[0][0] - result.at(-1)![0], result[0][1] - result.at(-1)![1]) < 1e-8) result.pop();
  if ((signedArea(result) > 0) !== positive) result.reverse();
  return result;
}

/** Sample one glyph shape into CAD contours: the outer contour first, then its holes. */
export function shapeContours(shape: Shape): Point2[][] {
  const points = shape.extractPoints(16);
  return [contour(points.shape, true), ...points.holes.map((hole) => contour(hole, false))];
}

/** Flatten the bundled font into real CAD contours, preserving counters/holes. */
export function textContours(label: string, size: number): Point2[][] {
  const shapes = font.generateShapes(label.trim(), size);
  const polygons: Point2[][] = shapes.flatMap(shapeContours);
  if (!polygons.length) return [];
  const all = polygons.flat();
  const xs = all.map(([x]) => x);
  const ys = all.map(([, y]) => y);
  const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const centerY = (Math.min(...ys) + Math.max(...ys)) / 2;
  return polygons.map((polygon) => polygon.map(([x, y]) => [x - centerX, y - centerY]));
}
