import type { FontId } from '../../fonts';
import type { GridLayout } from '../storage-organiser/parameters';

/** A compartment tray fronted by a name in 3D letters, printed as two parts.
 * X runs along the name, Y from the front (negative) to the back, Z up. */
export interface NameOrganiserParameters {
  /** 1–24 capital characters on one line, rendered with the chosen font. */
  name: string;
  font: FontId;
  /** Height of the rendered name's bounding box in mm. */
  letterHeight: number;
  /** Letter thickness from front to back in mm. */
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
  /** `fit` follows the name width plus end margins; `custom` uses trayLength. */
  lengthMode: 'fit' | 'custom';
  /** Exterior tray length in mm; present only when lengthMode is `custom`. */
  trayLength?: number;
  /** Tray extension beyond the name at each end when fitting, in mm. */
  endMargin: number;
  /** Depth of the letter-shaped pockets in the tray's front face; 0 disables them. */
  pocketDepth: number;
  /** Air between a letter and its pocket wall on every side, in mm. */
  pocketClearance: number;
  layout: GridLayout;
}

export const DEFAULT_NAME_ORGANISER: NameOrganiserParameters = {
  name: 'CHLOE', font: 'archivo-black',
  letterHeight: 45, letterDepth: 20, letterSpacing: 2, letterLift: 2,
  trayDepth: 80, trayHeight: 50, wallThickness: 3, floorThickness: 3,
  lengthMode: 'fit', endMargin: 0, pocketDepth: 1, pocketClearance: 0.15,
  layout: { kind: 'grid', rows: 1, columns: 3, dividerThickness: 2, dividerHeight: 47, heightMode: 'tray' },
};

export const nameOrganiserDescriptor = {
  id: 'name-organiser',
  createDefaultParameters: (): NameOrganiserParameters => ({ ...DEFAULT_NAME_ORGANISER, layout: { ...DEFAULT_NAME_ORGANISER.layout } }),
};
