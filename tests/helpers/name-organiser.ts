import { DEFAULT_NAME_ORGANISER, PLAQUE_DEFAULTS, type NameOrganiserParameters } from '../../src/generators/name-organiser/parameters';

/** Block letters with plain rims: the defaults from before plaques existed
 * (45 mm letters; plaques default smaller so the plate fits a 256 mm bed). */
/** A plaque glued flat on the box front, as designed before sunk plates (and as
 * designs saved without the setting still open). */
export const FLAT_PLAQUE: NameOrganiserParameters = { ...DEFAULT_NAME_ORGANISER, plateInset: false };

export const BLOCK_NAME_ORGANISER: NameOrganiserParameters = { ...DEFAULT_NAME_ORGANISER, ...PLAQUE_DEFAULTS, letterHeight: 45, letterDepth: 20, letterLift: 2, pocketDepth: 1 };
