import { getFont, type FontId } from '../fonts';
import { shapeContours } from './text';
import type { Point2 } from './types';

export interface IslandBounds { minX: number; maxX: number; minY: number; maxY: number }

export interface RenderedName {
  /** Outer contours counter-clockwise, holes clockwise, in millimetres. */
  polygons: Point2[][];
  /** One bounding box per outer contour: the pieces a face-down print produces. */
  islands: IslandBounds[];
  /** The same polygons grouped per glyph shape: an outer contour followed by its holes. */
  shapes: Point2[][][];
  /** Characters reaching more than DESCENDER_LIMIT of the capital height below the baseline, in order of appearance. */
  descenders: string[];
  width: number;
  height: number;
}

/** Characters without a glyph in the font, each listed once. Spaces are allowed. */
export function unsupportedNameCharacters(name: string, fontId: FontId): string[] {
  const glyphs = getFont(fontId).data.glyphs;
  return [...new Set([...name].filter((character) => character !== ' ' && !glyphs[character]))];
}

function signedArea(points: Point2[]): number {
  return points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + point[0] * next[1] - next[0] * point[1];
  }, 0) / 2;
}

function bounds(points: Point2[]): IslandBounds {
  return points.reduce((box, [x, y]) => ({ minX: Math.min(box.minX, x), maxX: Math.max(box.maxX, x), minY: Math.min(box.minY, y), maxY: Math.max(box.maxY, y) }),
    { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });
}

/** Round letters dip about 2–7% of the capital height below the baseline
 * (overshoot); real descenders (g j p q y, some Q tails) reach 19–40%. */
export const DESCENDER_LIMIT = 0.1;

/** Render a name character by character: the font baseline at Y = 0 and the
 * tallest letter `letterHeight` above it, with `letterSpacing` millimetres added
 * between characters, centred on X = 0. Round overshoot stays slightly below
 * Y = 0; the CAD trims it so every letter stands flat. Returns null when no
 * character produces an outline. Unsupported characters are skipped; callers
 * reject them with unsupportedNameCharacters() first. */
export function renderName(name: string, fontId: FontId, letterHeight: number, letterSpacing: number): RenderedName | null {
  const font = getFont(fontId);
  const characters = [...name];
  // Pass one: glyph contours at size 1 with their advances.
  const placed: { character: string; advance: number; shapes: Point2[][][] }[] = [];
  for (const character of characters) {
    const glyph = font.data.glyphs[character];
    if (!glyph) continue;
    const advance = glyph.ha / font.data.resolution;
    placed.push({ character, advance, shapes: character === ' ' ? [] : font.generateShapes(character, 1).map(shapeContours) });
  }
  const outlined = placed.flatMap(({ shapes }) => shapes.flat(2));
  if (!outlined.length) return null;
  const unscaled = bounds(outlined);
  if (unscaled.maxY <= 0) return null;
  const scale = letterHeight / unscaled.maxY;
  const capHeight = Math.max(...font.generateShapes('H', 1).flatMap(shapeContours).flat().map(([, y]) => y));
  const descenders = [...new Set(placed.filter(({ shapes }) => shapes.flat(2).some(([, y]) => y < -DESCENDER_LIMIT * capHeight)).map(({ character }) => character))];
  // Pass two: advance each character in millimetres, adding spacing between characters.
  const scaledShapes: Point2[][][] = [];
  let offset = 0;
  placed.forEach(({ advance, shapes }, index) => {
    const shift = offset + index * letterSpacing;
    for (const shape of shapes) scaledShapes.push(shape.map((polygon) => polygon.map(([x, y]): Point2 => [x * scale + shift, y * scale])));
    offset += advance * scale;
  });
  const box = bounds(scaledShapes.flat(2));
  const centreX = (box.minX + box.maxX) / 2;
  const shapes = scaledShapes.map((shape) => shape.map((polygon) => polygon.map(([x, y]): Point2 => [x - centreX, y])));
  const centred = shapes.flat();
  const islands = centred.filter((polygon) => signedArea(polygon) > 0).map(bounds);
  return { polygons: centred, islands, shapes, descenders, width: box.maxX - box.minX, height: box.maxY };
}
