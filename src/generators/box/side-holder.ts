/** The optional side holder: a polygon or round cup fused to the middle of the box's left or right end
 * (UI-safe: no geometry kernel imports). World mm, box centred on X and Y, X = width, Y = depth. */
import { insetPoints } from '../../geometry/convex';
import type { Point2 } from '../../geometry/types';
import { effectiveCornerRadius } from '../name-organiser/layout';
import { formatMm } from '../storage-organiser/layout';
import { boxMeasurements, boxSize, frontParameters, hasFront, hasLabel, MAX_BOX_SIZE, type Box, type HeldBox, type HolderSide, type SideHolder } from './model';

export const HOLDER_SIZE_MIN = 10;
export const HOLDER_SIZE_MAX = 250;
export const HOLDER_SIDES_MIN = 3;
export const HOLDER_SIDES_MAX = 12;
/** mm kept clear at each end of the straight part. */
export const HOLDER_CLEARANCE = 0.5;
export const DEFAULT_HOLDER_SIZE = 50;
export const POLYGON_HOLDER = 'Polygon boxes have no side holder.';
export const LABEL_HOLDER = 'A floor label cannot be combined with a side holder.';
const SHORT_END = 'This end of the box is too short for a side holder. Reduce the corner radius or make the box deeper.';
const MIN_HOLDER_HEIGHT = 5;
const MAX_HOLDER_HEIGHT = 500;
const MIN_INSIDE_HEIGHT = 0.6;
/** Extra wall clearance a holder's inside must keep (the inset test). */
const INSIDE_MARGIN = 0.3;
/** Largest gap between a round cup's facets and its true circle, mm. */
const ROUND_TOLERANCE = 0.025;

type HolderShape = Pick<SideHolder, 'outline' | 'sides'>;

export function hasSideHolder(box: Box): box is HeldBox {
  return box.sideHolder !== undefined;
}

/** The straight part of an end wall in world Y, clear of rounded corners and the letter pocket. */
export function holderSpan(box: Box): { y0: number; y1: number } {
  const half = boxSize(box).depth / 2;
  let y0 = -half, y1 = half;
  if (hasFront(box)) {
    if (box.front.style === 'block') y0 += box.front.pocketDepth;
    else y1 -= effectiveCornerRadius(frontParameters(box));
  } else if (box.shape.outline === 'rounded') {
    y0 += box.shape.cornerRadius;
    y1 -= box.shape.cornerRadius;
  }
  return { y0, y1 };
}

/** Corner count of a round cup: facets within `ROUND_TOLERANCE` of the circle, a multiple of 4. */
function roundSides(size: number): number {
  return 4 * Math.ceil(Math.max(16, Math.PI / Math.acos(1 - Math.min(ROUND_TOLERANCE / (size / 2), 1))) / 4);
}

/** Corner angles; the right end's cup is the left end's mirrored, so its flat faces the box. */
function cornerAngles(side: HolderSide, n: number): number[] {
  const start = (side === 'right' ? Math.PI : 0) + Math.PI / n;
  return Array.from({ length: n }, (_, k) => start + (2 * Math.PI * k) / n);
}

/** The outline's Y extent per mm of size. */
function across(shape: HolderShape): number {
  if (shape.outline === 'round') return 1;
  const sines = cornerAngles('left', shape.sides).map(Math.sin);
  return (Math.max(...sines) - Math.min(...sines)) / 2;
}

const floor3 = (value: number) => Math.floor(value * 1000) / 1000;

/** Largest size that fits the straight part with `HOLDER_CLEARANCE` at each end, floored to 0.001 mm. */
export function maxHolderSize(box: Box, shape: HolderShape = box.sideHolder ?? { outline: 'round', sides: 6 }): number {
  const { y0, y1 } = holderSpan(box);
  return floor3((y1 - y0 - 2 * HOLDER_CLEARANCE) / across(shape));
}

export function holderEndHeight(box: Box, side: HolderSide): number {
  return box.sideHeights?.[side] ?? boxSize(box).height;
}

export function holderHeight(box: HeldBox): number {
  return box.sideHolder.heightMode === 'box' ? holderEndHeight(box, box.sideHolder.side) : box.sideHolder.height;
}

/** Convex hull (monotone chain), counter-clockwise; turns within 1e-9 of straight are dropped. */
function convexHull(points: readonly Point2[]): Point2[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Point2, a: Point2, b: Point2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const chain = (list: readonly Point2[]) => {
    const result: Point2[] = [];
    for (const point of list) {
      while (result.length >= 2 && cross(result[result.length - 2], result[result.length - 1], point) <= 1e-9) result.pop();
      result.push(point);
    }
    result.pop();
    return result;
  };
  return [...chain(sorted), ...chain([...sorted].reverse())];
}

/** The holder's outside outline in world mm: convex, counter-clockwise, its flat back on the middle of the end wall. */
export function holderOutline(box: HeldBox): Point2[] {
  const { side, outline, sides, size } = box.sideHolder;
  const span = holderSpan(box);
  const dir = side === 'right' ? 1 : -1;
  const flatX = dir * (boxSize(box).width / 2 - box.wallThickness / 2);
  const cy = (span.y0 + span.y1) / 2;
  if (outline === 'polygon') {
    const R = size / 2;
    const cx = flatX + dir * R * Math.cos(Math.PI / sides);
    return cornerAngles(side, sides).map((theta): Point2 => [cx + R * Math.cos(theta), cy + R * Math.sin(theta)]);
  }
  const n = roundSides(size);
  const R = size / 2 / Math.cos(Math.PI / n);
  const cx = flatX + (dir * size) / 2;
  const corners = cornerAngles(side, n).map((theta): Point2 => [cx + R * Math.cos(theta), cy + R * Math.sin(theta)]);
  return convexHull([...corners, [flatX, cy - size / 4], [flatX, cy + size / 4]]);
}

/** Overall X, Y, Z of the box, its front and the holder. */
export function overallMeasurements(box: Box): readonly [number, number, number] {
  const measured = boxMeasurements(box);
  if (!hasSideHolder(box)) return measured;
  const xs = holderOutline(box).map(([x]) => (box.sideHolder.side === 'right' ? x : -x));
  const reach = Math.max(...xs) - boxSize(box).width / 2;
  return [measured[0] + reach, measured[1], Math.max(measured[2], holderHeight(box))];
}

/** Why Left or Right cannot be chosen, or null. */
export function holderBlocker(box: Box): string | null {
  if (box.shape.outline === 'polygon') return POLYGON_HOLDER;
  if (hasLabel(box)) return LABEL_HOLDER;
  if (maxHolderSize(box, { outline: 'round', sides: 6 }) < HOLDER_SIZE_MIN) return SHORT_END;
  return null;
}

/** Every reason the holder cannot be built; [] without a holder. Stops after the first group with any. */
export function holderIssues(box: Box): string[] {
  if (!hasSideHolder(box)) return [];
  const { outline, sides, size, heightMode, height } = box.sideHolder;
  const limits: string[] = [];
  if (outline === 'polygon' && !(Number.isInteger(sides) && sides >= HOLDER_SIDES_MIN && sides <= HOLDER_SIDES_MAX)) limits.push('Side holder sides must be a whole number between 3 and 12.');
  if (!(Number.isFinite(size) && size >= HOLDER_SIZE_MIN && size <= HOLDER_SIZE_MAX)) limits.push('Side holder size must be between 10 and 250 mm.');
  if (heightMode === 'custom' && !(Number.isFinite(height) && height >= MIN_HOLDER_HEIGHT && height <= MAX_HOLDER_HEIGHT)) limits.push('Side holder height must be between 5 and 500 mm.');
  const { width, depth, height: boxHeight } = boxSize(box);
  const sized = [width, depth, boxHeight].every((value) => Number.isFinite(value) && value > 0);
  if (limits.length || !sized) return limits;
  if (!(holderHeight(box) - box.floorThickness >= MIN_INSIDE_HEIGHT - 1e-9)) return ['The side holder floor must leave at least 0.6 mm of inside height.'];
  const max = maxHolderSize(box);
  if (max < HOLDER_SIZE_MIN) return [SHORT_END];
  if (size > max) return [`The side holder is too big for this end of the box. Make it ${formatMm(max)} mm or smaller.`];
  const issues: string[] = [];
  if (insetPoints(holderOutline(box), box.wallThickness + INSIDE_MARGIN).length < 3) issues.push('The side holder is too small for its walls. Make it bigger or the walls thinner.');
  if (overallMeasurements(box)[0] > MAX_BOX_SIZE + 1e-9) issues.push('The box and side holder together must be at most 500 mm wide.');
  return issues;
}

/** Add, move or remove the holder; a new one is a round cup at the end's height, 50 mm across or as big as fits. */
export function setSideHolder(box: Box, side: HolderSide | 'none'): Box {
  if (side === 'none') {
    const { sideHolder: _removed, ...rest } = box;
    return rest;
  }
  if (hasSideHolder(box)) return { ...box, sideHolder: { ...box.sideHolder, side } };
  if (holderBlocker(box) !== null) return box;
  const size = Math.min(DEFAULT_HOLDER_SIZE, Math.floor(maxHolderSize(box)));
  return { ...box, sideHolder: { side, outline: 'round', sides: 6, size, heightMode: 'box', height: holderEndHeight(box, side) } };
}

/** Change holder settings; choosing its own height starts from the height it had. */
export function editSideHolder(box: Box, patch: Partial<SideHolder>): Box {
  if (!hasSideHolder(box)) return box;
  const next: SideHolder = { ...box.sideHolder, ...patch };
  if (patch.heightMode === 'custom' && box.sideHolder.heightMode !== 'custom' && patch.height === undefined) next.height = holderHeight(box);
  return { ...box, sideHolder: next };
}

const shapeWords = ({ outline, sides }: HolderShape) => (outline === 'round' ? 'round' : `${sides} sides`);

/** 'Round · 50 mm across · right end', plus ' · 60 mm tall' with its own height. */
export function holderSummary(box: HeldBox): string {
  const { side, size, heightMode, height } = box.sideHolder;
  const shape = shapeWords(box.sideHolder);
  const parts = [shape[0].toUpperCase() + shape.slice(1), `${formatMm(size)} mm across`, `${side} end`];
  if (heightMode === 'custom') parts.push(`${formatMm(height)} mm tall`);
  return parts.join(' · ');
}

/** 'Side holder on the right: round, 50 mm across'. */
export function holderPlanLabel(box: HeldBox): string {
  const { side, size } = box.sideHolder;
  return `Side holder on the ${side}: ${shapeWords(box.sideHolder)}, ${formatMm(size)} mm across`;
}
