import { DEFAULT_NAME_ORGANISER, PLAQUE_DEFAULTS, type NameOrganiserParameters } from '../../src/generators/name-organiser/parameters';

/** Block letters with plain rims: the defaults from before plaques existed. */
export const BLOCK_NAME_ORGANISER: NameOrganiserParameters = { ...DEFAULT_NAME_ORGANISER, ...PLAQUE_DEFAULTS, rimCloud: { ...PLAQUE_DEFAULTS.rimCloud } };
