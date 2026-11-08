import { DEFAULT_PARAMETERS, type BoxParameters } from '../storage-box/parameters';
import { DEFAULT_ORGANISER, type DividerWall, type OrganiserParameters, type TrayDimensions } from '../storage-organiser/parameters';
import { dividerPositions } from '../storage-organiser/layout';
import { toTray, trayHeight, trayLength } from '../name-organiser/layout';
import type { NameOrganiserParameters } from '../name-organiser/parameters';
import { boxInner, boxSize, dividerHeightAboveFloor, frontLayout, hasFront, NAME_FRONT_KEYS, nameOrganiserParameters, type Box, type BoxDividers, type BoxLabel, type BoxShape, type BoxSide, type NameFront } from './model';
import { gridToSpaces, LEAF, spaceWalls } from './spaces';

/** Thrown when a box has settings the target design type cannot keep. */
export class BoxConversionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BoxConversionError';
  }
}

/** Settings with no effect on organisers and name organisers, as the Storage Box editor starts them. */
const DORMANT_SHAPE: BoxShape = { outline: 'rectangle', cornerRadius: DEFAULT_PARAMETERS.cornerRadius, polygonSides: DEFAULT_PARAMETERS.polygonSides };
const DORMANT_LABEL: BoxLabel = { text: '', mode: DEFAULT_PARAMETERS.labelMode, size: DEFAULT_PARAMETERS.labelSize, depth: DEFAULT_PARAMETERS.labelDepth };

const sides = (value: Record<BoxSide, number>): Record<BoxSide, number> => ({ front: value.front, back: value.back, left: value.left, right: value.right });

function organiserDividers(layout: OrganiserParameters['layout']): BoxDividers {
  return { thickness: layout.dividerThickness, height: layout.dividerHeight, ...(layout.heightMode !== undefined ? { heightMode: layout.heightMode } : {}) };
}

/** The organiser grid as a split tree, with the exact wall floats its builder uses. */
function organiserSpaces(p: OrganiserParameters) {
  return gridToSpaces(dividerPositions(p, 'column'), dividerPositions(p, 'row'));
}

export function fromStorageBox(p: BoxParameters): Box {
  return {
    origin: 'storage-box',
    shape: { outline: p.outline, cornerRadius: p.cornerRadius, polygonSides: p.polygonSides },
    width: p.width, depth: p.depth, height: p.height,
    wallThickness: p.wallThickness, floorThickness: p.floorThickness,
    spaces: LEAF,
    dividers: { thickness: DEFAULT_ORGANISER.layout.dividerThickness, height: DEFAULT_ORGANISER.layout.dividerHeight, heightMode: 'tray' },
    label: { text: p.label, mode: p.labelMode, size: p.labelSize, depth: p.labelDepth },
    front: { style: 'none' },
  };
}

/** Organiser length (X) becomes width; organiser width (Y) becomes depth. */
export function fromOrganiser(p: OrganiserParameters): Box {
  return {
    origin: 'storage-organiser',
    shape: { ...DORMANT_SHAPE },
    width: p.length, depth: p.width, height: p.height,
    wallThickness: p.wallThickness, floorThickness: p.floorThickness,
    ...(p.sideHeights ? { sideHeights: sides(p.sideHeights) } : {}),
    spaces: organiserSpaces(p),
    dividers: organiserDividers(p.layout),
    label: { ...DORMANT_LABEL },
    front: { style: 'none' },
  };
}

/** Width and height are the fitted (or custom) tray size; only a plaque keeps a rounded back. */
export function fromNameOrganiser(p: NameOrganiserParameters): Box {
  const front = Object.fromEntries(NAME_FRONT_KEYS.map((key) => [key, p[key]])) as Omit<NameFront, 'style'>;
  return {
    origin: 'name-organiser',
    shape: { ...DORMANT_SHAPE, outline: p.frontStyle === 'plaque' && p.boxShape === 'rounded' ? 'rounded' : 'rectangle', cornerRadius: p.cornerRadius },
    width: p.lengthMode === 'custom' ? p.trayLength! : trayLength(p),
    depth: p.trayDepth,
    height: p.trayHeightMode === 'custom' ? p.trayHeight : trayHeight(p),
    wallThickness: p.wallThickness, floorThickness: p.floorThickness,
    spaces: organiserSpaces(toTray(p)),
    dividers: organiserDividers(p.layout),
    label: { ...DORMANT_LABEL },
    front: { style: p.frontStyle, ...front },
  };
}

export function toStorageBoxParameters(box: Box): BoxParameters {
  if (box.spaces.kind !== 'space') throw new BoxConversionError('A Storage Box has no compartment walls.');
  if (box.sideHeights) throw new BoxConversionError('A Storage Box has the same height on every side.');
  if (hasFront(box)) throw new BoxConversionError('A Storage Box has no name front.');
  return {
    outline: box.shape.outline, width: box.width, depth: box.depth, height: box.height,
    wallThickness: box.wallThickness, floorThickness: box.floorThickness,
    cornerRadius: box.shape.cornerRadius, polygonSides: box.shape.polygonSides,
    label: box.label.text, labelMode: box.label.mode, labelSize: box.label.size, labelDepth: box.label.depth,
  };
}

export function toTrayDimensions(box: Box): TrayDimensions {
  const { width, depth, height } = boxSize(box);
  return {
    length: width, width: depth, height, wallThickness: box.wallThickness, floorThickness: box.floorThickness,
    ...(box.sideHeights ? { sideHeights: sides(box.sideHeights) } : {}),
  };
}

/** CAD walls: constant-X walls by X, then constant-Y walls by Y. */
export function boxWalls(box: Box): DividerWall[] {
  return spaceWalls(box.spaces, boxInner(box), box.dividers.thickness, dividerHeightAboveFloor(box));
}

export function toNameOrganiserParameters(box: Box): NameOrganiserParameters {
  if (!hasFront(box)) throw new BoxConversionError('A Name Organiser needs a name front.');
  if (box.shape.outline === 'polygon') throw new BoxConversionError('A Name Organiser cannot be a polygon.');
  const layout = frontLayout(box);
  if (!layout) throw new BoxConversionError('A Name Organiser needs walls that run the full width or depth of the box.');
  return nameOrganiserParameters(box, layout);
}
