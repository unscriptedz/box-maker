import { FONT_LABELS } from '../../fonts';
import { renderName, unsupportedNameCharacters, type RenderedName } from '../../geometry/name-text';
import { editOrganiserNumber, formatMm, validateOrganiser } from '../storage-organiser/layout';
import type { OrganiserParameters } from '../storage-organiser/parameters';
import { BOTTOM_CHAMFER, type NameOrganiserParameters } from './parameters';
import type { Point2 } from '../../geometry/types';

export const MIN_WALL_BEHIND_POCKET = 0.6;
/** Smallest face contact (mm²) a letter piece needs to be glued to the tray. */
export const MIN_CONTACT_AREA = 1;
/** Letters stand at least this far proud of their pockets (mm). */
export const MIN_LETTER_PROUD = 1;
/** A plaque needs at least this share of its area against the flat box front. */
export const MIN_GLUE_SHARE = 0.25;

/** Signed area of a polygon clipped to an axis-aligned rectangle (Sutherland–Hodgman). */
function clippedArea(polygon: readonly Point2[], x0: number, x1: number, y0: number, y1: number): number {
  const edges: [(point: Point2) => boolean, (a: Point2, b: Point2) => Point2][] = [
    [([x]) => x >= x0, (a, b) => [x0, a[1] + (b[1] - a[1]) * (x0 - a[0]) / (b[0] - a[0])]],
    [([x]) => x <= x1, (a, b) => [x1, a[1] + (b[1] - a[1]) * (x1 - a[0]) / (b[0] - a[0])]],
    [([, y]) => y >= y0, (a, b) => [a[0] + (b[0] - a[0]) * (y0 - a[1]) / (b[1] - a[1]), y0]],
    [([, y]) => y <= y1, (a, b) => [a[0] + (b[0] - a[0]) * (y1 - a[1]) / (b[1] - a[1]), y1]],
  ];
  let points: Point2[] = [...polygon];
  for (const [inside, cross] of edges) {
    const next: Point2[] = [];
    points.forEach((point, index) => {
      const previous = points[(index + points.length - 1) % points.length];
      if (inside(point)) { if (!inside(previous)) next.push(cross(previous, point)); next.push(point); }
      else if (inside(previous)) next.push(cross(previous, point));
    });
    points = next;
    if (!points.length) return 0;
  }
  return points.reduce((sum, [x, y], index) => { const [nx, ny] = points[(index + 1) % points.length]; return sum + x * ny - nx * y; }, 0) / 2;
}

/** Group glyph shapes whose bounding boxes overlap into pieces (each a list of contours). */
function overlappingPieces(shapes: readonly Point2[][][]): Point2[][][] {
  const boxes = shapes.map((shape) => {
    const points = shape.flat();
    return [Math.min(...points.map(([x]) => x)), Math.max(...points.map(([x]) => x)), Math.min(...points.map(([, y]) => y)), Math.max(...points.map(([, y]) => y))];
  });
  const parent = shapes.map((_, index) => index);
  const root = (index: number): number => parent[index] === index ? index : (parent[index] = root(parent[index]));
  for (let a = 0; a < shapes.length; a++) for (let b = a + 1; b < shapes.length; b++) {
    const [ax0, ax1, ay0, ay1] = boxes[a], [bx0, bx1, by0, by1] = boxes[b];
    if (ax0 <= bx1 && bx0 <= ax1 && ay0 <= by1 && by0 <= ay1) parent[root(a)] = root(b);
  }
  const groups = new Map<number, Point2[][]>();
  shapes.forEach((shape, index) => groups.set(root(index), [...(groups.get(root(index)) ?? []), ...shape]));
  return [...groups.values()];
}

/** Area of one glyph shape (outer contour minus holes) inside a rectangle. */
function contactArea(shape: readonly Point2[][], x0: number, x1: number, y0: number, y1: number): number {
  return shape.reduce((sum, polygon) => sum + clippedArea(polygon, x0, x1, y0, y1), 0);
}
export const NAME_MAX_LENGTH = 24;
/** Build plates the warnings mention, smallest first. */
export const BUILD_PLATES: readonly { size: number; label: string }[] = [{ size: 180, label: 'A1 mini' }, { size: 256, label: 'P1, X1, A1' }];

export const NAME_RANGES = {
  letterHeight: ['Letter height', 10, 200], letterDepth: ['Letter depth', 2, 100], letterSpacing: ['Letter spacing', -20, 100], letterLift: ['Letter lift', 0, 20],
  trayDepth: ['Tray depth', 10, 500], trayHeight: ['Tray height', 5, 500], wallThickness: ['Wall thickness', 0.6, 100], floorThickness: ['Floor thickness', 0.6, 100],
  trayLength: ['Tray length', 10, 500], endMargin: ['End margin', 0, 100], pocketDepth: ['Pocket depth', 0, 10], pocketClearance: ['Pocket clearance', 0, 1],
  plateBorder: ['Plate border', 2, 40], bumpSize: ['Bump size', 3, 40], plateThickness: ['Plate thickness', 1.2, 10], letterRelief: ['Letter relief', 0.4, 10],
  plateEdgeRadius: ['Plate edge rounding', 0, 3], rimBumpSize: ['Rim bump size', 3, 20],
} as const satisfies Record<string, readonly [string, number, number]>;

export type NameNumericKey = keyof typeof NAME_RANGES | 'rows' | 'columns' | 'dividerThickness' | 'dividerHeight';

// The editor, layout, summaries and 3D adapters all ask for the same rendering
// on every render; keep the few most recent results. Results are never mutated.
const renderCache = new Map<string, RenderedName | null>();
const RENDER_CACHE_SIZE = 8;

/** The rendered name, or null when the parameters cannot produce outlines. */
export function renderedName(p: NameOrganiserParameters): RenderedName | null {
  if (typeof p.name !== 'string' || !Number.isFinite(p.letterHeight) || p.letterHeight <= 0 || !Number.isFinite(p.letterSpacing)) return null;
  const key = JSON.stringify([p.name, p.font, p.letterHeight, p.letterSpacing]);
  if (renderCache.has(key)) return renderCache.get(key)!;
  const rendered = renderName(p.name, p.font, p.letterHeight, p.letterSpacing);
  renderCache.set(key, rendered);
  if (renderCache.size > RENDER_CACHE_SIZE) renderCache.delete(renderCache.keys().next().value!);
  return rendered;
}

/** The plaque's largest possible width: name width plus the border (and a full
 * cloud bump) at each end. The real outline is never wider, so a fitted box
 * always covers the plate. Exact for the rounded rectangle. */
export function plateWidth(p: NameOrganiserParameters): number {
  const rendered = renderedName(p);
  if (!rendered) return NaN;
  return rendered.width + 2 * (p.plateBorder + (p.plateOutline === 'cloud' ? p.bumpSize : 0));
}

/** The plaque's largest possible height: every letter (including any tail) plus
 * the border above and below, and a cloud bump on top. */
export function plateHeight(p: NameOrganiserParameters): number {
  const rendered = renderedName(p);
  if (!rendered) return NaN;
  const lowest = Math.min(0, ...rendered.polygons.flat().map(([, y]) => y));
  return rendered.height - lowest + 2 * p.plateBorder + (p.plateOutline === 'cloud' ? p.bumpSize : 0);
}

/** Exterior tray length: the custom value, or the name (block) or plate (plaque) width plus both end margins. */
export function trayLength(p: NameOrganiserParameters): number {
  // A cloud box follows the plate exactly: custom length and end margin do not apply.
  if (isCloudBox(p)) return renderedName(p) ? plateWidth(p) : 10;
  if (p.lengthMode === 'custom') return p.trayLength ?? NaN;
  const rendered = renderedName(p);
  if (!rendered) return 10;
  return (p.frontStyle === 'plaque' ? plateWidth(p) : rendered.width) + 2 * p.endMargin;
}

/** A plaque on a cloud box: the box takes the plate's shape. */
export const isCloudBox = (p: NameOrganiserParameters) => p.frontStyle === 'plaque' && p.boxShape === 'cloud';

/** Exterior tray height: a plaque box can match the plate's top (a cloud box always does). */
export function trayHeight(p: NameOrganiserParameters): number {
  if (p.frontStyle === 'plaque' && (p.trayHeightMode === 'plate' || p.boxShape === 'cloud')) {
    const height = p.letterLift + plateHeight(p);
    return Number.isFinite(height) ? height : p.trayHeight;
  }
  return p.trayHeight;
}

/** The organiser tray this design is built from; only its layout is editable through it. */
export function toTray(p: NameOrganiserParameters): OrganiserParameters {
  return { length: trayLength(p), width: p.trayDepth, height: trayHeight(p), wallThickness: p.wallThickness, floorThickness: p.floorThickness, layout: p.layout };
}

export function withLayout(p: NameOrganiserParameters, tray: OrganiserParameters): NameOrganiserParameters {
  return { ...p, layout: tray.layout };
}

export interface NameMetrics {
  width: number;
  height: number;
  length: number;
  overallDepth: number;
  overallHeight: number;
}

export function nameMetrics(p: NameOrganiserParameters): NameMetrics | null {
  const rendered = renderedName(p);
  if (!rendered) return null;
  if (p.frontStyle === 'plaque') return {
    width: rendered.width, height: rendered.height, length: trayLength(p),
    overallDepth: p.trayDepth + p.plateThickness + p.letterRelief,
    overallHeight: Math.max(trayHeight(p), p.letterLift + plateHeight(p)),
  };
  return {
    width: rendered.width, height: rendered.height, length: trayLength(p),
    overallDepth: p.trayDepth + p.letterDepth - p.pocketDepth,
    overallHeight: Math.max(p.trayHeight, p.letterLift + rendered.height),
  };
}

export function validateNameOrganiser(p: NameOrganiserParameters): string[] {
  const errors: string[] = [];
  for (const [key, [label, min, max]] of Object.entries(NAME_RANGES)) {
    if (key === 'trayLength' && p.lengthMode !== 'custom') continue;
    const value = p[key as keyof typeof NAME_RANGES];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) errors.push(`${label} must be between ${min} and ${max} mm.`);
  }
  if (!['fit', 'custom'].includes(p.lengthMode)) errors.push('Choose a valid tray length mode.');
  if (errors.length) return errors;
  const block = p.frontStyle === 'block';
  if (block && p.pocketDepth > 0 && p.wallThickness < p.pocketDepth + MIN_WALL_BEHIND_POCKET - 1e-9) {
    errors.push(`Wall thickness must be at least ${formatMm(p.pocketDepth + MIN_WALL_BEHIND_POCKET)} mm so the ${formatMm(p.pocketDepth)} mm pockets leave ${formatMm(MIN_WALL_BEHIND_POCKET)} mm of wall.`);
  }
  if (block && p.pocketDepth > 0 && p.letterLift < p.pocketClearance + MIN_WALL_BEHIND_POCKET - 1e-9) {
    errors.push(`Letter lift must be at least ${formatMm(p.pocketClearance + MIN_WALL_BEHIND_POCKET)} mm so the tray keeps a solid ${formatMm(MIN_WALL_BEHIND_POCKET)} mm strip under the letter pockets.`);
  }
  if (block && p.pocketDepth > 0 && p.letterDepth < p.pocketDepth + MIN_LETTER_PROUD - 1e-9) {
    errors.push(`Letter depth must be at least ${formatMm(p.pocketDepth + MIN_LETTER_PROUD)} mm so the letters stand ${formatMm(MIN_LETTER_PROUD)} mm proud of their ${formatMm(p.pocketDepth)} mm pockets.`);
  }
  if (typeof p.name !== 'string' || p.name.length > NAME_MAX_LENGTH || /[\r\n\t]/.test(p.name)) {
    errors.push(`The name must be a single line of at most ${NAME_MAX_LENGTH} characters.`);
  } else {
    // Names are capitals only: they stand on one flat line and suit both styles.
    const lowercase = [...new Set([...p.name].filter((character) => character !== character.toUpperCase()))];
    if (lowercase.length) errors.push(`Names use capital letters only: ${lowercase.join(' ')}.`);
    const unsupported = unsupportedNameCharacters(p.name, p.font);
    if (unsupported.length) errors.push(`The ${FONT_LABELS[p.font]} font does not contain: ${unsupported.join(' ')}.`);
  }
  if (errors.length) return errors;
  const rendered = renderedName(p);
  if (!rendered) return ['Type a name with at least one letter.'];
  const length = trayLength(p);
  const rims = p.rimCloud.back || p.rimCloud.left || p.rimCloud.right;
  // A cloud box's side bumps shape its footprint; they must stay small next to the depth.
  if (rims && isCloudBox(p) && p.rimBumpSize > p.trayDepth / 4 + 1e-9) {
    errors.push(`Cloud side bumps must be at most ${formatMm(p.trayDepth / 4)} mm for a box ${formatMm(p.trayDepth)} mm deep.`);
  }
  // Rim bumps rise from the wall top; they must stay smaller than the wall above the floor.
  if (rims && !isCloudBox(p) && p.rimBumpSize > trayHeight(p) - p.floorThickness + 1e-9) {
    errors.push(`Rim bumps must be at most ${formatMm(trayHeight(p) - p.floorThickness)} mm for this box height.`);
  }
  if (!block) return [...errors, ...validatePlaque(p, length), ...validateOrganiser(toTray(p))];
  // Block letters stand flat on the desk: nothing may hang below the others.
  // On a plaque the plate carries every letter, so a J or Q tail may hang lower.
  if (p.frontStyle === 'block' && rendered.descenders.length) errors.push(`These letters hang below the others and cannot stand flat: ${rendered.descenders.join(' ')}. Choose another font.`);
  // Nothing may reach past the tray ends.
  if (rendered.width > length + 1e-9) errors.push(`The name is wider than the tray. Use a tray length of at least ${formatMm(rendered.width)} mm, or Fit the name.`);
  // Each glyph shape needs real glue area on the tray face, not just an
  // overlapping bounding box. Clip its outline (holes subtract) to the face.
  // Shapes that overlap print as one piece (some fonts draw an accent in two
  // overlapping parts), so their contact counts together.
  let above = false, beyond = false;
  for (const shape of overlappingPieces(rendered.shapes)) {
    // Rendered letters stand on y = 0; on the tray they stand letterLift higher.
    if (contactArea(shape, -length / 2, length / 2, -p.letterLift, p.trayHeight - p.letterLift) >= MIN_CONTACT_AREA) continue;
    // Name each limit that cuts it off: the rim (it would touch within the tray's
    // length) and/or the ends (it would touch below the rim). Both when neither alone.
    const rim = contactArea(shape, -length / 2, length / 2, -Infinity, Infinity) >= MIN_CONTACT_AREA;
    const ends = contactArea(shape, -Infinity, Infinity, -p.letterLift, p.trayHeight - p.letterLift) >= MIN_CONTACT_AREA;
    if (rim || !ends) above = true;
    if (ends || !rim) beyond = true;
  }
  if (above) errors.push('Part of the name sits above the tray with nothing behind it. Increase the tray height or reduce the letter height.');
  if (beyond) errors.push('Part of the name falls beyond the tray ends. Increase the tray length or reduce the letter size.');
  return [...errors, ...validateOrganiser(toTray(p))];
}

/** Plaque checks: a printable plate, a box it fits, and enough area to glue. */
function validatePlaque(p: NameOrganiserParameters, length: number): string[] {
  const errors: string[] = [];
  if (p.plateBorder < p.plateEdgeRadius + 1 - 1e-9) errors.push(`Plate border must be at least ${formatMm(p.plateEdgeRadius + 1)} mm so the rounded edge leaves 1 mm around the letters.`);
  const solid = p.plateEdgeRadius + BOTTOM_CHAMFER + MIN_WALL_BEHIND_POCKET;
  if (p.plateThickness < solid - 1e-9) errors.push(`Plate thickness must be at least ${formatMm(solid)} mm so the chamfer and rounded edge leave a solid plate.`);
  const rounded = p.boxShape === 'rounded' || p.boxShape === 'cloud';
  if (rounded && length < p.trayDepth - 1e-9) errors.push(`A ${p.boxShape} box must be at least as long as it is deep. ${p.boxShape === 'cloud' ? 'Use a longer name or larger letters, or' : 'Lengthen the box or'} reduce its depth.`);
  const width = plateWidth(p), height = plateHeight(p);
  if (width > length + 1e-9) errors.push(`The plate is wider than the box. Use a box length of at least ${formatMm(width)} mm, or Fit the plate.`);
  // The plate is glued to the flat part of the box front.
  const face = Math.max(0, length / 2 - (rounded ? p.trayDepth / 2 : 0));
  const contact = 2 * Math.min(width / 2, face) * Math.max(0, Math.min(p.letterLift + height, trayHeight(p)) - p.letterLift);
  if (contact < MIN_GLUE_SHARE * width * height) errors.push('The plate has nothing to glue to. Make the box taller or longer.');
  return errors;
}

/** Non-blocking notes: the largest build plate the overall length exceeds. */
export function nameOrganiserWarnings(p: NameOrganiserParameters): string[] {
  if (!renderedName(p)) return [];
  const length = trayLength(p);
  const plate = [...BUILD_PLATES].reverse().find(({ size }) => length > size + 1e-9);
  return plate ? [`Overall length ${formatMm(length)} mm exceeds a ${plate.size} mm bed (${plate.label}).`] : [];
}

/** Keep arranged dividers proportional when an edit changes the fitted length or the walls. */
export function withRescaledLayout(before: NameOrganiserParameters, after: NameOrganiserParameters): NameOrganiserParameters {
  if (!after.layout.columnPositions) return after;
  const length = trayLength(after);
  if (!Number.isFinite(trayLength(before)) || !Number.isFinite(length)) return after;
  let tray = editOrganiserNumber(toTray(before), 'length', length);
  if (after.wallThickness !== before.wallThickness) tray = editOrganiserNumber(tray, 'wallThickness', after.wallThickness);
  return withLayout(after, tray);
}

export function editNameOrganiserNumber(p: NameOrganiserParameters, key: NameNumericKey, value: number): NameOrganiserParameters {
  if (key === 'rows' || key === 'columns' || key === 'dividerThickness' || key === 'dividerHeight') return withLayout(p, editOrganiserNumber(toTray(p), key, value));
  return withRescaledLayout(p, { ...p, [key]: value });
}
