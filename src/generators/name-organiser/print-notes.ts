import { formatMm } from '../storage-organiser/layout';
import type { NameOrganiserParameters } from './parameters';
import { isPlateInset } from './layout';

/** How to print and assemble block letters: the tray and the face-down letters. */
export const blockPrintInstructions = (p: NameOrganiserParameters) =>
  `Print the tray upright and the letters face down, each in its own colour. ${p.pocketDepth > 0 ? 'Glue the letters into their pockets.' : 'Glue the front flat onto the tray front.'}`;
/** How to print and assemble a plaque: the box and the flat plate with a filament change. */
export const plaquePrintInstructions = (p: NameOrganiserParameters) =>
  `Print the box upright. Print the plate flat and change filament at ${formatMm(p.plateThickness)} mm so the letters come out in their own colour. No supports are needed. ${isPlateInset(p) ? 'Drop the plate into the front pocket and glue it to the box front.' : 'Glue the plate to the front of the box.'}`;
