import { FontLoader, type Font, type FontData } from 'three/examples/jsm/loaders/FontLoader.js';
import archivoBlack from './archivo-black.typeface.json';
import sniglet from './sniglet.typeface.json';
import lilitaOne from './lilita-one.typeface.json';
import titanOne from './titan-one.typeface.json';
import bowlbyOne from './bowlby-one.typeface.json';

/** Display fonts for name organisers, converted by `npm run fonts:convert`.
 * Each is SIL Open Font License 1.1; the licence texts ship in public/licenses.
 * IDs are stored in design files and never change. Some licences reserve the
 * original font names for unmodified copies, so the app shows style names. */
export const FONT_IDS = ['archivo-black', 'sniglet', 'lilita-one', 'titan-one', 'bowlby-one'] as const;
export type FontId = (typeof FONT_IDS)[number];

export const FONT_LABELS: Record<FontId, string> = {
  'archivo-black': 'Chunky block',
  sniglet: 'Rounded',
  'lilita-one': 'Playful',
  'titan-one': 'Bubble',
  'bowlby-one': 'Extra block',
};

const sources: Record<FontId, unknown> = { 'archivo-black': archivoBlack, sniglet, 'lilita-one': lilitaOne, 'titan-one': titanOne, 'bowlby-one': bowlbyOne };
const cache = new Map<FontId, Font>();

export function isFontId(value: unknown): value is FontId {
  return typeof value === 'string' && (FONT_IDS as readonly string[]).includes(value);
}

/** Parse each bundled font once; parsing is pure and works in workers and Node. */
export function getFont(id: FontId): Font {
  let font = cache.get(id);
  if (!font) {
    font = new FontLoader().parse(sources[id] as FontData);
    cache.set(id, font);
  }
  return font;
}
