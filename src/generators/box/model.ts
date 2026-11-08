/** One box model for every design (UI-safe: no geometry or WASM imports).
 * Width = X (left to right), Depth = Y (front to back), Height = Z, exterior mm. */
import { sumDecimal } from '../../components/ui/precision';
import { lowestSideHeight } from '../storage-organiser/layout';
import type { GridLayout } from '../storage-organiser/parameters';
import { nameMetrics, trayHeight, trayLength } from '../name-organiser/layout';
import type { NameOrganiserParameters } from '../name-organiser/parameters';
import { countSpaces, LEAF, resizeSpaces, spacesMinimumInner, spacesToGrid, type Inner, type Space } from './spaces';

export type BoxOutline = 'rectangle' | 'rounded' | 'polygon';
export type BoxSide = 'front' | 'back' | 'left' | 'right';
/** Where a design came from: picks the CAD builder so old designs keep their exact STL. */
export type BoxOrigin = 'box' | 'storage-box' | 'storage-organiser' | 'name-organiser';
export interface BoxShape { outline: BoxOutline; cornerRadius: number; polygonSides: number }
/** `height` is measured from the inside floor; `tray` follows the lowest side instead. */
export interface BoxDividers { thickness: number; height: number; heightMode?: 'tray' | 'custom' }
export interface BoxLabel { text: string; mode: 'raised' | 'engraved'; size: number; depth: number }
export type FrontStyle = 'block' | 'plaque';
/** A name organiser's front: every setting except those the box itself carries. */
export type NameFront = { style: FrontStyle } & Omit<NameOrganiserParameters, 'frontStyle' | 'trayDepth' | 'trayHeight' | 'trayLength' | 'wallThickness' | 'floorThickness' | 'layout' | 'boxShape' | 'cornerRadius'>;
export type BoxFront = { style: 'none' } | NameFront;
export type HolderSide = 'left' | 'right';
/** A polygon or round cup fused to the middle of the box's left or right end. */
export interface SideHolder {
  side: HolderSide;
  outline: 'round' | 'polygon';
  /** 3–12; kept while round so switching back restores it. */
  sides: number;
  /** mm across: a round cup's diameter, or the circle through a polygon's corners. */
  size: number;
  /** 'box': as tall as the end it is on. */
  heightMode: 'box' | 'custom';
  /** Used when heightMode is 'custom'. */
  height: number;
}
export interface Box {
  origin: BoxOrigin;
  shape: BoxShape;
  /** Exterior X, Y, Z; with a fitted front, width/height mirror the fitted size. */
  width: number;
  depth: number;
  height: number;
  wallThickness: number;
  floorThickness: number;
  /** Exterior top Z per side; absent means every side uses `height`. */
  sideHeights?: Record<BoxSide, number>;
  spaces: Space;
  dividers: BoxDividers;
  label: BoxLabel;
  front: BoxFront;
  /** Absent means no side holder; old designs never have one. */
  sideHolder?: SideHolder;
}
export type HeldBox = Box & { sideHolder: SideHolder };

export const NAME_FRONT_KEYS = [
  'name', 'font', 'letterHeight', 'letterDepth', 'letterSpacing', 'spacingMode', 'letterOverlap', 'letterLift',
  'lengthMode', 'endMargin', 'pocketDepth', 'pocketClearance',
  'plateOutline', 'plateBorder', 'plateThickness', 'letterRelief', 'plateEdgeRadius', 'trayHeightMode', 'plateInset',
] as const satisfies readonly Exclude<keyof NameFront, 'style'>[];
type MissingFrontKey = Exclude<Exclude<keyof NameFront, 'style'>, (typeof NAME_FRONT_KEYS)[number]>;
// Fails to compile when NameOrganiserParameters gains a front setting not listed above.
const _everyFrontKey: MissingFrontKey extends never ? true : never = true;
void _everyFrontKey;

export const hasLabel = (box: Box) => box.label.text.trim() !== '';

/** The proven CAD builder a box is made with. */
export type BoxBuilder = 'storage-box' | 'tray' | 'rounded-tray' | 'name-organiser';

/** Old designs keep their builder so their STL stays byte-identical: a one-space
 * box goes to the Storage Box unless it is a plain rectangle that came from elsewhere. */
export function boxBuilder(box: Box): BoxBuilder {
  if (hasFront(box)) return 'name-organiser';
  // A side holder needs a builder with real walls; polygons have none (validation explains it).
  if (box.sideHolder && box.shape.outline !== 'polygon') return box.shape.outline === 'rounded' ? 'rounded-tray' : 'tray';
  const oneSpace = countSpaces(box.spaces) === 1;
  if (oneSpace && !box.sideHeights && (box.shape.outline !== 'rectangle' || hasLabel(box) || box.origin === 'storage-box')) return 'storage-box';
  if (box.shape.outline === 'rectangle') return 'tray';
  // Polygons have one space; validation explains any others.
  return box.shape.outline === 'polygon' ? 'storage-box' : 'rounded-tray';
}

export function hasFront(box: Box): box is Box & { front: NameFront } {
  return box.front.style !== 'none';
}

/** The box's walls as a name organiser grid, or null when they are not one. */
export function frontLayout(box: Box): GridLayout | null {
  const grid = spacesToGrid(box.spaces, boxInner(box));
  return grid && gridLayout(box, grid.columns, grid.rows);
}

function gridLayout(box: Box, columns: readonly number[], rows: readonly number[]): GridLayout {
  const { thickness, height, heightMode } = box.dividers;
  return {
    kind: 'grid', rows: rows.length + 1, columns: columns.length + 1, dividerThickness: thickness, dividerHeight: height,
    ...(heightMode !== undefined ? { heightMode } : {}),
    columnPositions: [...columns], rowPositions: [...rows],
  };
}

/** The one Box → name organiser mapping; width and height are the stored sizes, which mirror a fitted front. */
export function nameOrganiserParameters(box: Box & { front: NameFront }, layout: GridLayout): NameOrganiserParameters {
  const { style, ...front } = box.front;
  return {
    ...front,
    frontStyle: style,
    trayDepth: box.depth, trayHeight: box.height,
    wallThickness: box.wallThickness, floorThickness: box.floorThickness,
    ...(front.lengthMode === 'custom' ? { trayLength: box.width } : {}),
    layout,
    boxShape: box.shape.outline === 'rounded' ? 'rounded' : 'square',
    cornerRadius: box.shape.cornerRadius,
  };
}

/** The box as name organiser parameters; when the walls are not a grid the layout is 1 × 1, good for sizes only. */
export function frontParameters(box: Box & { front: NameFront }): NameOrganiserParameters {
  return nameOrganiserParameters(box, frontLayout(box) ?? gridLayout(box, [], []));
}

/** Exterior size of the box itself; a fitted front sets width and/or height. */
export function boxSize(box: Box): { width: number; depth: number; height: number } {
  if (!hasFront(box)) return { width: box.width, depth: box.depth, height: box.height };
  // Sizes do not depend on the walls, so any layout will do.
  const p = nameOrganiserParameters(box, gridLayout(box, [], []));
  return {
    width: box.front.lengthMode === 'fit' ? trayLength(p) : box.width,
    depth: box.depth,
    height: box.front.trayHeightMode === 'plate' ? trayHeight(p) : box.height,
  };
}

export function boxInner(box: Box): Inner {
  const { width, depth } = boxSize(box);
  return { width: width - 2 * box.wallThickness, depth: depth - 2 * box.wallThickness };
}

export function dividerHeightAboveFloor(box: Box): number {
  if (box.dividers.heightMode !== 'tray') return box.dividers.height;
  const { width, depth, height } = boxSize(box);
  return lowestSideHeight({ length: width, width: depth, height, wallThickness: box.wallThickness, floorThickness: box.floorThickness, sideHeights: box.sideHeights }) - box.floorThickness;
}

/** Overall X, Y, Z including the front. */
export function boxMeasurements(box: Box): readonly [number, number, number] {
  const metrics = hasFront(box) ? nameMetrics(frontParameters(box)) : null;
  if (metrics) return [metrics.length, metrics.overallDepth, metrics.overallHeight];
  const { width, depth, height } = boxSize(box);
  return [width, depth, height];
}

/** Apply an edit: walls scale with a changed inside size; fitted sizes are written back. */
export function editBox(before: Box, after: Box): Box {
  const size = boxSize(after);
  const next: Box = { ...after, width: size.width, height: size.height };
  const innerBefore = boxInner(before), innerAfter = boxInner(next);
  const changed = innerBefore.width !== innerAfter.width || innerBefore.depth !== innerAfter.depth;
  // Walls cannot scale from or to an impossible inside size; validation reports it.
  const scalable = [innerBefore.width, innerBefore.depth, innerAfter.width, innerAfter.depth].every((value) => Number.isFinite(value) && value > 0);
  if (changed && scalable) next.spaces = resizeSpaces(next.spaces, innerBefore, innerAfter);
  return next;
}

/** Replace the walls; the outside size stays the same. */
export function editSpaces(box: Box, spaces: Space): Box {
  return { ...box, spaces };
}

export const MAX_BOX_SIZE = 500;
const MIN_BOX_FOOTPRINT = 10;

/** Smallest and largest exterior width or depth that keeps every space 0.6 mm clear as the walls scale. */
export function boxResizeBounds(box: Box, dimension: 'width' | 'depth'): { min: number; max: number } {
  const inner = boxInner(box);
  const scalable = inner.width > 0 && inner.depth > 0;
  const needed = scalable ? spacesMinimumInner(box.spaces, inner, box.dividers.thickness)[dimension] + 2 * box.wallThickness : 0;
  // Rounded up to 0.001 mm so the limit itself is never under the clearance.
  return { min: Math.max(MIN_BOX_FOOTPRINT, Number.isFinite(needed) ? Math.ceil(needed * 1000) / 1000 : 0), max: MAX_BOX_SIZE };
}

/** Set the exterior width or depth (clamped to `boxResizeBounds`); walls scale with it and a fitted name length becomes custom. */
export function resizeBox(box: Box, dimension: 'width' | 'depth', value: number): Box {
  const { min, max } = boxResizeBounds(box, dimension);
  const next: Box = { ...box, [dimension]: Math.min(max, Math.max(min, value)) };
  if (dimension === 'width' && hasFront(box) && box.front.lengthMode === 'fit') next.front = { ...box.front, lengthMode: 'custom' };
  return editBox(box, next);
}

/** Set one height for the whole box: different wall heights are dropped and a plate-matched height becomes custom. */
export function setBoxHeight(box: Box, value: number): Box {
  const { sideHeights: _dropped, ...rest } = box;
  const next: Box = { ...rest, height: value };
  if (hasFront(box) && box.front.trayHeightMode === 'plate') next.front = { ...box.front, trayHeightMode: 'custom' };
  return editBox(box, next);
}

export const MIN_SIDE_HEIGHT = 5;

/** With different wall heights the height is the tallest wall: changing it moves every
 * wall by the same amount, but never below `MIN_SIDE_HEIGHT`. */
export function shiftBoxHeight(box: Box, height: number): Box {
  if (!box.sideHeights) return { ...box, height };
  const shift = sumDecimal(height, -box.height);
  const sideHeights = Object.fromEntries(Object.entries(box.sideHeights).map(([side, value]) =>
    [side, value === box.height ? height : Math.min(height, Math.max(MIN_SIDE_HEIGHT, sumDecimal(value, shift)))])) as Record<BoxSide, number>;
  return { ...box, height, sideHeights };
}

/** Polygons have no walls, front, side heights or side holder; rounded boxes no side heights. */
export function setShape(box: Box, outline: BoxOutline): Box {
  const { sideHeights, ...rest } = box;
  const next: Box = { ...rest, shape: { ...box.shape, outline } };
  if (outline === 'polygon') {
    const { sideHolder: _dropped, ...plain } = next;
    return { ...plain, spaces: LEAF, front: { style: 'none' } };
  }
  if (outline === 'rounded' || !sideHeights) return next;
  return { ...next, sideHeights };
}
