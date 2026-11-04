import type { FontId } from '../../fonts';
import type { GridLayout } from '../storage-organiser/parameters';

export type FrontStyle = 'block' | 'plaque';
export type PlateOutline = 'follow' | 'cloud' | 'rounded';
/** `cloud`: the box follows the plate's cloud from the front and has cloud sides from above. */
export type BoxShape = 'cloud' | 'rounded' | 'square';
export interface RimSides { back: boolean; left: boolean; right: boolean }
export const RIM_SIDES = ['back', 'left', 'right'] as const;

/** A compartment tray fronted by a name in 3D letters, printed as two parts.
 * X runs along the name, Y from the front (negative) to the back, Z up. */
export interface NameOrganiserParameters {
  /** 1–24 capital characters on one line, rendered with the chosen font. */
  name: string;
  font: FontId;
  /** Height of the tallest letter above the line the letters stand on, in mm. */
  letterHeight: number;
  /** Block letters: thickness from front to back in mm. */
  letterDepth: number;
  /** Extra spacing added between characters in mm; negative values tighten. */
  letterSpacing: number;
  /** Height of the letters' flat bottom above the desk in mm, so only the tray touches it. */
  letterLift: number;
  /** Tray exterior front-to-back size in mm. */
  trayDepth: number;
  trayHeight: number;
  wallThickness: number;
  floorThickness: number;
  /** `fit` follows the name (or plate) width plus end margins; `custom` uses trayLength. */
  lengthMode: 'fit' | 'custom';
  /** Exterior tray length in mm; present only when lengthMode is `custom`. */
  trayLength?: number;
  /** Tray extension beyond the name at each end when fitting, in mm. */
  endMargin: number;
  /** Block letters: depth of the letter-shaped pockets in the tray's front face; 0 disables them. */
  pocketDepth: number;
  /** Block letters: air between a letter and its pocket wall on every side, in mm. */
  pocketClearance: number;
  layout: GridLayout;
  /** Block letters form the front; a plaque is a plate with raised letters glued to the box. */
  frontStyle: FrontStyle;
  /** Plaque outline: follows the letters, even cloud bumps, or a rounded rectangle. */
  plateOutline: PlateOutline;
  /** Plate edge distance around the letters, mm. */
  plateBorder: number;
  /** Cloud bump radius, mm. */
  bumpSize: number;
  /** Plate slab thickness, mm; the filament change height when printing flat. */
  plateThickness: number;
  /** How far the letters stand above the plate, mm. */
  letterRelief: number;
  /** Rounded top edge of the plate, mm. */
  plateEdgeRadius: number;
  /** Plaque box shape; block style is always square. */
  boxShape: BoxShape;
  /** `plate`: the box rim matches the plate top; `custom`: trayHeight. */
  trayHeightMode: 'plate' | 'custom';
  /** Sides that get cloud bumps (on the rim, or around the footprint of a cloud box); never the front. */
  rimCloud: RimSides;
  /** Rim bump radius, mm. */
  rimBumpSize: number;
}

export const PLAQUE_KEYS = ['frontStyle', 'plateOutline', 'plateBorder', 'bumpSize', 'plateThickness', 'letterRelief', 'plateEdgeRadius', 'boxShape', 'trayHeightMode', 'rimCloud', 'rimBumpSize'] as const;
export type PlaqueKey = (typeof PLAQUE_KEYS)[number];

/** Values for fields missing from designs saved before plaques existed: they stay block letters, unchanged. */
export const PLAQUE_DEFAULTS: Pick<NameOrganiserParameters, PlaqueKey> = {
  frontStyle: 'block', plateOutline: 'follow', plateBorder: 7, bumpSize: 14, plateThickness: 2.4, letterRelief: 1.2,
  plateEdgeRadius: 1, boxShape: 'rounded', trayHeightMode: 'custom', rimCloud: { back: false, left: false, right: false }, rimBumpSize: 8,
};

export const DEFAULT_NAME_ORGANISER: NameOrganiserParameters = {
  name: 'CHLOE', font: 'archivo-black',
  letterHeight: 42, letterDepth: 20, letterSpacing: 2, letterLift: 2,
  trayDepth: 80, trayHeight: 50, wallThickness: 3, floorThickness: 3,
  lengthMode: 'fit', endMargin: 0, pocketDepth: 1, pocketClearance: 0.15,
  layout: { kind: 'grid', rows: 1, columns: 3, dividerThickness: 2, dividerHeight: 47, heightMode: 'tray' },
  ...PLAQUE_DEFAULTS,
  frontStyle: 'plaque', boxShape: 'cloud', trayHeightMode: 'plate', rimCloud: { back: true, left: true, right: true },
};

export const nameOrganiserDescriptor = {
  id: 'name-organiser',
  createDefaultParameters: (): NameOrganiserParameters => ({ ...DEFAULT_NAME_ORGANISER, layout: { ...DEFAULT_NAME_ORGANISER.layout }, rimCloud: { ...DEFAULT_NAME_ORGANISER.rimCloud } }),
};

/** 45° bottom chamfer on the plate, against first-layer flare, mm. */
export const BOTTOM_CHAMFER = 0.4;
