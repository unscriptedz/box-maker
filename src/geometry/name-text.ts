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
  /** The word each shape belongs to, counting words from 0; a space starts the next word. */
  words: number[];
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

/** X positions where the horizontal line at height y crosses the outline. Half-open
 * on Y so a vertex on the line counts once and horizontal edges never count. */
function rowCrossings(polygons: Point2[][], y: number): number[] {
  const xs: number[] = [];
  for (const polygon of polygons) {
    polygon.forEach(([x0, y0], index) => {
      const [x1, y1] = polygon[(index + 1) % polygon.length];
      if ((y0 <= y && y < y1) || (y1 <= y && y < y0)) xs.push(x0 + (y - y0) / (y1 - y0) * (x1 - x0));
    });
  }
  return xs;
}

/** Smallest horizontal gap from the right side of `left` to the left side of
 * `right` over rows `step` apart where both have material; null when no row has both. */
function smallestRowGap(left: Point2[][], right: Point2[][], step: number): number | null {
  const a = bounds(left.flat()), b = bounds(right.flat());
  const low = Math.max(a.minY, b.minY), high = Math.min(a.maxY, b.maxY);
  let smallest: number | null = null;
  for (let row = 0; low + row * step <= high; row++) {
    const y = low + row * step;
    const leftXs = rowCrossings(left, y), rightXs = rowCrossings(right, y);
    if (!leftXs.length || !rightXs.length) continue;
    const gap = Math.min(...rightXs) - Math.max(...leftXs);
    if (smallest === null || gap < smallest) smallest = gap;
  }
  return smallest;
}

/** Round letters dip about 2–7% of the capital height below the baseline
 * (overshoot); real descenders (g j p q y, some Q tails) reach 19–40%. */
export const DESCENDER_LIMIT = 0.1;
/** Joined letters overlap by at most this share of the narrower letter's width, so a
 * large overlap never swallows a narrow letter such as I or an apostrophe. */
export const MAX_OVERLAP_SHARE = 0.25;
/** The cap never brings the overlap below this, mm (the smallest overlap allowed). */
export const MIN_JOIN_OVERLAP = 0.5;
/** Joined words stay at least this far apart in every row they share, mm, so a
 * negative word gap can never merge two words into one piece. */
export const MIN_WORD_GAP = 1;

/** Render a name character by character: the font baseline at Y = 0 and the
 * tallest letter `letterHeight` above it, with `letterSpacing` millimetres added
 * between characters, centred on X = 0. Round overshoot stays slightly below
 * Y = 0; the CAD trims it so every letter stands flat. Returns null when no
 * character produces an outline. Unsupported characters are skipped; callers
 * reject them with unsupportedNameCharacters() first.
 *
 * With `options.overlap`, the letters of each word are joined instead:
 * `letterSpacing` is ignored between them and each letter is moved so its closest
 * point to the previous letter, measured along rows every `letterHeight / 200` mm,
 * overlaps it by `overlap` mm (at most MAX_OVERLAP_SHARE of the narrower letter's
 * width, but never less than MIN_JOIN_OVERLAP). A space keeps its own advance plus
 * `letterSpacing` (the word gap), and the next word stays at least MIN_WORD_GAP clear. */
export function renderName(name: string, fontId: FontId, letterHeight: number, letterSpacing: number, options: { overlap?: number } = {}): RenderedName | null {
  const font = getFont(fontId);
  const characters = [...name];
  // Pass one: glyph contours at size 1 with their advances.
  const placed: { character: string; advance: number; shapes: Point2[][][]; word: number }[] = [];
  let word = 0;
  for (const character of characters) {
    if (character === ' ') word++;
    const glyph = font.data.glyphs[character];
    if (!glyph) continue;
    const advance = glyph.ha / font.data.resolution;
    placed.push({ character, advance, shapes: character === ' ' ? [] : font.generateShapes(character, 1).map(shapeContours), word });
  }
  const outlined = placed.flatMap(({ shapes }) => shapes.flat(2));
  if (!outlined.length) return null;
  const unscaled = bounds(outlined);
  if (unscaled.maxY <= 0) return null;
  const scale = letterHeight / unscaled.maxY;
  const capHeight = Math.max(...font.generateShapes('H', 1).flatMap(shapeContours).flat().map(([, y]) => y));
  const descenders = [...new Set(placed.filter(({ shapes }) => shapes.flat(2).some(([, y]) => y < -DESCENDER_LIMIT * capHeight)).map(({ character }) => character))];
  // Pass two: advance each character in millimetres, adding spacing between characters
  // (or, when joining, overlapping each letter with the one before it).
  const scaledShapes: Point2[][][] = [];
  const words = placed.flatMap(({ shapes, word: index }) => shapes.map(() => index));
  if (options.overlap === undefined) {
    let offset = 0;
    placed.forEach(({ advance, shapes }, index) => {
      const shift = offset + index * letterSpacing;
      for (const shape of shapes) scaledShapes.push(shape.map((polygon) => polygon.map(([x, y]): Point2 => [x * scale + shift, y * scale])));
      offset += advance * scale;
    });
  } else {
    const overlap = options.overlap;
    const step = letterHeight / 200;
    const width = (polygons: Point2[][]) => { const box = bounds(polygons.flat()); return box.maxX - box.minX; };
    const moved = (polygons: Point2[][], shift: number) => polygons.map((polygon) => polygon.map(([x, y]): Point2 => [x + shift, y]));
    // The previous character's placed outline, or null after a space (or at the start).
    let previous: Point2[][] | null = null;
    // Everything placed so far, which a new word must stay clear of.
    const before: Point2[][] = [];
    let next = 0; // Normal position for the next character: previous shift + advance + spacing.
    for (const { character, advance, shapes } of placed) {
      const polygons = shapes.flat().map((polygon) => polygon.map(([x, y]): Point2 => [x * scale, y * scale]));
      let shift = next;
      if (character !== ' ' && previous?.length) {
        const gap = smallestRowGap(previous, polygons, step);
        const limit = Math.max(MIN_JOIN_OVERLAP, MAX_OVERLAP_SHARE * Math.min(width(previous), width(polygons)));
        if (gap !== null) shift = -gap - Math.min(overlap, limit);
      } else if (polygons.length && before.length) {
        // The first letter of a later word keeps clear of the words before it.
        const gap = smallestRowGap(before, moved(polygons, shift), step);
        if (gap !== null && gap < MIN_WORD_GAP) shift += MIN_WORD_GAP - gap;
      }
      for (const shape of shapes) scaledShapes.push(shape.map((polygon) => polygon.map(([x, y]): Point2 => [x * scale + shift, y * scale])));
      previous = character === ' ' ? null : moved(polygons, shift);
      before.push(...moved(polygons, shift));
      next = shift + advance * scale + letterSpacing;
    }
  }
  const box = bounds(scaledShapes.flat(2));
  const centreX = (box.minX + box.maxX) / 2;
  const shapes = scaledShapes.map((shape) => shape.map((polygon) => polygon.map(([x, y]): Point2 => [x - centreX, y])));
  const centred = shapes.flat();
  const islands = centred.filter((polygon) => signedArea(polygon) > 0).map(bounds);
  return { polygons: centred, islands, shapes, words, descenders, width: box.maxX - box.minX, height: box.maxY };
}
