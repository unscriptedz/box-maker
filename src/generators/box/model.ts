/** One box model for every design (UI-safe: no geometry or WASM imports).
 * Width = X (left to right), Depth = Y (front to back), Height = Z, exterior mm. */
import { lowestSideHeight } from '../storage-organiser/layout';
import type { GridLayout } from '../storage-organiser/parameters';
import { nameMetrics, trayHeight, trayLength } from '../name-organiser/layout';
import type { NameOrganiserParameters } from '../name-organiser/parameters';
import { countSpaces, LEAF, resizeSpaces, spacesToGrid, type Inner, type Space } from './spaces';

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
}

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

/** Polygons have no walls, front or side heights; rounded boxes no side heights. */
export function setShape(box: Box, outline: BoxOutline): Box {
  const { sideHeights, ...rest } = box;
  const next: Box = { ...rest, shape: { ...box.shape, outline } };
  if (outline === 'polygon') return { ...next, spaces: LEAF, front: { style: 'none' } };
  if (outline === 'rounded' || !sideHeights) return next;
  return { ...next, sideHeights };
}
