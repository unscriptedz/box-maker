/** The Front step: a name organiser front on a box (UI-safe: no geometry or WASM imports). */
import { DEFAULT_NAME_ORGANISER } from '../name-organiser/parameters';
import { boxInner, editBox, hasFront, hasLabel, NAME_FRONT_KEYS, type Box, type BoxOutline, type FrontStyle, type NameFront } from './model';
import { spacesToGrid } from './spaces';

/** A new front: the name organiser's defaults (a sunk plaque reading CHLOE, fitted to the name and plate). */
export const FRONT_DEFAULTS: NameFront = {
  style: DEFAULT_NAME_ORGANISER.frontStyle,
  ...Object.fromEntries(NAME_FRONT_KEYS.map((key) => [key, DEFAULT_NAME_ORGANISER[key]])) as Omit<NameFront, 'style'>,
};

/** The Front step's number fields, by their validity key. */
export const FRONT_FIELDS = [
  'letterHeight', 'letterDepth', 'letterSpacing', 'letterOverlap', 'letterLift', 'pocketDepth', 'pocketClearance', 'endMargin',
  'plateThickness', 'letterRelief', 'plateBorder', 'plateEdgeRadius',
] as const satisfies readonly (keyof NameFront)[];
export type FrontField = (typeof FRONT_FIELDS)[number];

const POLYGON_FRONT = 'Polygon boxes have no name front.';
const ROUNDED_BLOCK = 'Block letters need square corners. Change the shape in Size.';
const NOT_A_GRID = 'A name front needs walls that run the whole width or depth of the box. Remove the short walls in Compartments first.';
const SIDE_HEIGHTS = 'Different wall heights cannot be combined with a name front.';
const LABEL = 'A floor label cannot be combined with a name front.';

/** For each front choice, null when it can be used, else the reason it cannot. */
export function frontChoices(box: Box): Record<'none' | FrontStyle, string | null> {
  const both = box.shape.outline === 'polygon' ? POLYGON_FRONT
    : box.sideHeights ? SIDE_HEIGHTS
      : hasLabel(box) ? LABEL
        : spacesToGrid(box.spaces, boxInner(box)) === null ? NOT_A_GRID : null;
  return { none: null, block: both ?? (box.shape.outline === 'rectangle' ? null : ROUNDED_BLOCK), plaque: both };
}

/** Why the box cannot change to this shape, or null. Block letters make the
 * front themselves, so their box keeps square corners; a polygon drops the front. */
export function shapeBlocker(box: Box, outline: BoxOutline): string | null {
  return outline === 'rounded' && hasFront(box) && box.front.style === 'block' ? 'Block letters need square corners. Choose a plaque or no front in Front.' : null;
}

/** Add, change or remove the front. A new front starts from `remembered` or the defaults;
 * switching style keeps every other setting; removing it keeps the current size. */
export function setFrontStyle(box: Box, style: 'none' | FrontStyle, remembered?: NameFront): Box {
  if (style === 'none') return hasFront(box) ? editBox(box, { ...box, front: { style: 'none' } }) : box;
  const base = hasFront(box) ? box.front : remembered ?? FRONT_DEFAULTS;
  return editBox(box, { ...box, front: { ...base, style } });
}

/** Change front settings; the walls rescale when the fitted width changes. */
export function editFront(box: Box, patch: Partial<NameFront>): Box {
  if (!hasFront(box)) return box;
  return editBox(box, { ...box, front: { ...box.front, ...patch } });
}

/** Make the width follow the name again. */
export const fitWidth = (box: Box): Box => editFront(box, { lengthMode: 'fit' });
/** Make the height match the plate (plaque) or the letters (block) again. */
export const matchHeight = (box: Box): Box => editFront(box, { trayHeightMode: 'plate' });
