import nameFixtures from '../../validation/name-organiser-stl/manifest.json';
import { gridToSpaces } from '../../src/generators/box/spaces';

/** An old 20 × 20 organiser: 441 spaces, past the 400 a stored box may hold. */
export const MANY_SPACES = gridToSpaces(Array.from({ length: 20 }, (_, i) => 18 * (i + 1)), Array.from({ length: 20 }, (_, i) => 18 * (i + 1)));

/** Each distinct name organiser fixture's parameters once (the tray and letters share them). */
export const nameCases = [...new Map(nameFixtures.map(({ parameters }) => [JSON.stringify(parameters), parameters])).values()];
