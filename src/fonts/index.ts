import { FontLoader, type Font, type FontData } from 'three/examples/jsm/loaders/FontLoader.js';
import archivoBlack from './archivo-black.typeface.json';
import sniglet from './sniglet.typeface.json';
import lilitaOne from './lilita-one.typeface.json';

/** Display fonts for name organisers, converted by `npm run fonts:convert`.
 * Each is SIL Open Font License 1.1; the licence texts ship in public/licenses. */
export const FONT_IDS = ['archivo-black', 'sniglet', 'lilita-one'] as const;
export type FontId = (typeof FONT_IDS)[number];

export const FONT_LABELS: Record<FontId, string> = {
  'archivo-black': 'Archivo Black',
  sniglet: 'Sniglet',
  'lilita-one': 'Lilita One',
};

const sources: Record<FontId, unknown> = { 'archivo-black': archivoBlack, sniglet, 'lilita-one': lilitaOne };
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
