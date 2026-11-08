import type { FontId } from '../../fonts';
import type { GridLayout } from '../storage-organiser/parameters';

export type FrontStyle = 'block' | 'plaque';
export type PlateOutline = 'follow' | 'rounded';
export type BoxShape = 'rounded' | 'square';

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
  /** Extra spacing added between characters in mm; negative values tighten.
   * In join mode it applies only around spaces (shown as the word gap), and words
   * always stay at least MIN_WORD_GAP apart. */
  letterSpacing: number;
  /** Block letters: `join` pulls the letters of each word together until they overlap
   * by letterOverlap, forming one piece; `custom` spaces them by letterSpacing. */
  spacingMode: 'join' | 'custom';
  /** Join mode: how far neighbouring letters overlap at their closest point, mm. */
  letterOverlap: number;
  /** Height of the block letters' flat bottom, or the plaque's bottom edge, above the desk in mm. */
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
  /** Plaque outline above the rim: follows the letters, or a rounded rectangle. */
  plateOutline: PlateOutline;
  /** Plate edge distance around the letters, mm. */
  plateBorder: number;
  /** Plate slab thickness, mm; the filament change height when printing flat. */
  plateThickness: number;
  /** How far the letters stand above the plate, mm. */
  letterRelief: number;
  /** Rounded top edge of the plate, mm. */
  plateEdgeRadius: number;
  /** Plaque box shape; block style is always square. `rounded` keeps the front
   * corners square (the plate covers that face) and rounds the back corners. */
  boxShape: BoxShape;
  /** Rounded plaque box: exterior radius of the two back corners, mm. */
  cornerRadius: number;
  /** `plate`: a plaque box is as tall as the plate (the name plus one border above
   * and below it), a block box's rim is at the letters' top; `custom`: trayHeight. */
  trayHeightMode: 'plate' | 'custom';
  /** Plaque: the box's side walls and floor reach forward around the plate, which
   * drops into the pocket so its face and top are flush with the box. */
  plateInset: boolean;
}

export const PLAQUE_KEYS = ['frontStyle', 'plateOutline', 'plateBorder', 'plateThickness', 'letterRelief', 'plateEdgeRadius', 'boxShape', 'trayHeightMode', 'spacingMode', 'letterOverlap', 'cornerRadius', 'plateInset'] as const;
export type PlaqueKey = (typeof PLAQUE_KEYS)[number];

/** Values for fields missing from designs saved before plaques existed: they stay block letters, unchanged. */
export const PLAQUE_DEFAULTS: Pick<NameOrganiserParameters, PlaqueKey> = {
  frontStyle: 'block', plateOutline: 'follow', plateBorder: 7, plateThickness: 2.4, letterRelief: 1.2,
  plateEdgeRadius: 1, boxShape: 'rounded', trayHeightMode: 'custom', spacingMode: 'custom', letterOverlap: 1.5, cornerRadius: 15,
  plateInset: false,
};

export const DEFAULT_NAME_ORGANISER: NameOrganiserParameters = {
  name: 'CHLOE', font: 'archivo-black',
  letterHeight: 42, letterDepth: 15, letterSpacing: 2, letterLift: 0,
  trayDepth: 80, trayHeight: 50, wallThickness: 3, floorThickness: 3,
  lengthMode: 'fit', endMargin: 0, pocketDepth: 0, pocketClearance: 0.15,
  layout: { kind: 'grid', rows: 1, columns: 3, dividerThickness: 2, dividerHeight: 47, heightMode: 'tray' },
  ...PLAQUE_DEFAULTS,
  frontStyle: 'plaque', trayHeightMode: 'plate', spacingMode: 'join',
  plateThickness: 6, letterRelief: 4, plateBorder: 5, plateInset: true,
};

export const nameOrganiserDescriptor = {
  id: 'name-organiser',
  createDefaultParameters: (): NameOrganiserParameters => ({ ...DEFAULT_NAME_ORGANISER, layout: { ...DEFAULT_NAME_ORGANISER.layout } }),
};

/** 45° bottom chamfer on the plate, against first-layer flare, mm. */
export const BOTTOM_CHAMFER = 0.4;
