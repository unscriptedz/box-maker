import { FONT_LABELS } from '../../fonts';
import { renderName, unsupportedNameCharacters, type RenderedName } from '../../geometry/name-text';
import { editOrganiserNumber, formatMm, validateOrganiser } from '../storage-organiser/layout';
import type { OrganiserParameters } from '../storage-organiser/parameters';
import type { NameOrganiserParameters } from './parameters';

export const MIN_WALL_BEHIND_POCKET = 0.6;
export const NAME_MAX_LENGTH = 24;
/** Build plates the warnings mention, smallest first. */
export const BUILD_PLATES: readonly { size: number; label: string }[] = [{ size: 180, label: 'A1 mini' }, { size: 256, label: 'P1, X1, A1' }];

export const NAME_RANGES = {
  letterHeight: ['Letter height', 10, 200], letterDepth: ['Letter depth', 2, 100], letterSpacing: ['Letter spacing', -20, 100],
  trayDepth: ['Tray depth', 10, 500], trayHeight: ['Tray height', 5, 500], wallThickness: ['Wall thickness', 0.6, 100], floorThickness: ['Floor thickness', 0.6, 100],
  trayLength: ['Tray length', 10, 500], endMargin: ['End margin', 0, 100], pocketDepth: ['Pocket depth', 0, 10], pocketClearance: ['Pocket clearance', 0, 1],
} as const satisfies Record<string, readonly [string, number, number]>;

export type NameNumericKey = keyof typeof NAME_RANGES | 'rows' | 'columns' | 'dividerThickness' | 'dividerHeight';

// The editor, layout, summaries and 3D adapters all ask for the same rendering
// on every render; keep the few most recent results. Results are never mutated.
const renderCache = new Map<string, RenderedName | null>();
const RENDER_CACHE_SIZE = 8;

/** The rendered name, or null when the parameters cannot produce outlines. */
export function renderedName(p: NameOrganiserParameters): RenderedName | null {
  if (typeof p.name !== 'string' || !Number.isFinite(p.letterHeight) || p.letterHeight <= 0 || !Number.isFinite(p.letterSpacing)) return null;
  const key = JSON.stringify([p.name, p.font, p.letterHeight, p.letterSpacing]);
  if (renderCache.has(key)) return renderCache.get(key)!;
  const rendered = renderName(p.name, p.font, p.letterHeight, p.letterSpacing);
  renderCache.set(key, rendered);
  if (renderCache.size > RENDER_CACHE_SIZE) renderCache.delete(renderCache.keys().next().value!);
  return rendered;
}

/** Exterior tray length: the custom value, or the name width plus both end margins. */
export function trayLength(p: NameOrganiserParameters): number {
  if (p.lengthMode === 'custom') return p.trayLength ?? NaN;
  const rendered = renderedName(p);
  return rendered ? rendered.width + 2 * p.endMargin : 10;
}

/** The organiser tray this design is built from; only its layout is editable through it. */
export function toTray(p: NameOrganiserParameters): OrganiserParameters {
  return { length: trayLength(p), width: p.trayDepth, height: p.trayHeight, wallThickness: p.wallThickness, floorThickness: p.floorThickness, layout: p.layout };
}

export function withLayout(p: NameOrganiserParameters, tray: OrganiserParameters): NameOrganiserParameters {
  return { ...p, layout: tray.layout };
}

export interface NameMetrics {
  width: number;
  height: number;
  length: number;
  overallDepth: number;
  overallHeight: number;
}

export function nameMetrics(p: NameOrganiserParameters): NameMetrics | null {
  const rendered = renderedName(p);
  if (!rendered) return null;
  return {
    width: rendered.width, height: rendered.height, length: trayLength(p),
    overallDepth: p.trayDepth + p.letterDepth - p.pocketDepth,
    overallHeight: Math.max(p.trayHeight, rendered.height),
  };
}

export function validateNameOrganiser(p: NameOrganiserParameters): string[] {
  const errors: string[] = [];
  for (const [key, [label, min, max]] of Object.entries(NAME_RANGES)) {
    if (key === 'trayLength' && p.lengthMode !== 'custom') continue;
    const value = p[key as keyof typeof NAME_RANGES];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) errors.push(`${label} must be between ${min} and ${max} mm.`);
  }
  if (!['fit', 'custom'].includes(p.lengthMode)) errors.push('Choose a valid tray length mode.');
  if (errors.length) return errors;
  if (p.pocketDepth > 0 && p.wallThickness < p.pocketDepth + MIN_WALL_BEHIND_POCKET - 1e-9) {
    errors.push(`Wall thickness must be at least ${formatMm(p.pocketDepth + MIN_WALL_BEHIND_POCKET)} mm so the ${formatMm(p.pocketDepth)} mm pockets leave ${formatMm(MIN_WALL_BEHIND_POCKET)} mm of wall.`);
  }
  if (typeof p.name !== 'string' || p.name.length > NAME_MAX_LENGTH || /[\r\n\t]/.test(p.name)) {
    errors.push(`The name must be a single line of at most ${NAME_MAX_LENGTH} characters.`);
  } else {
    const unsupported = unsupportedNameCharacters(p.name, p.font);
    if (unsupported.length) errors.push(`The ${FONT_LABELS[p.font]} font does not contain: ${unsupported.join(' ')}.`);
  }
  if (errors.length) return errors;
  const rendered = renderedName(p);
  if (!rendered) return ['Type a name with at least one letter.'];
  const length = trayLength(p);
  const above = rendered.islands.some((island) => island.minY >= p.trayHeight - 1e-9);
  const beyond = rendered.islands.some((island) => island.maxX <= -length / 2 + 1e-9 || island.minX >= length / 2 - 1e-9);
  if (above) errors.push('Part of the name sits above the tray with nothing behind it. Increase the tray height or reduce the letter height.');
  if (beyond) errors.push('Part of the name falls beyond the tray ends. Increase the tray length or reduce the letter size.');
  return [...errors, ...validateOrganiser(toTray(p))];
}

/** Non-blocking notes: the largest build plate the overall length exceeds. */
export function nameOrganiserWarnings(p: NameOrganiserParameters): string[] {
  if (!renderedName(p)) return [];
  const length = trayLength(p);
  const plate = [...BUILD_PLATES].reverse().find(({ size }) => length > size + 1e-9);
  return plate ? [`Overall length ${formatMm(length)} mm exceeds a ${plate.size} mm bed (${plate.label}).`] : [];
}

/** Keep arranged dividers proportional when an edit changes the fitted length or the walls. */
export function withRescaledLayout(before: NameOrganiserParameters, after: NameOrganiserParameters): NameOrganiserParameters {
  if (!after.layout.columnPositions) return after;
  const length = trayLength(after);
  if (!Number.isFinite(trayLength(before)) || !Number.isFinite(length)) return after;
  let tray = editOrganiserNumber(toTray(before), 'length', length);
  if (after.wallThickness !== before.wallThickness) tray = editOrganiserNumber(tray, 'wallThickness', after.wallThickness);
  return withLayout(after, tray);
}

export function editNameOrganiserNumber(p: NameOrganiserParameters, key: NameNumericKey, value: number): NameOrganiserParameters {
  if (key === 'rows' || key === 'columns' || key === 'dividerThickness' || key === 'dividerHeight') return withLayout(p, editOrganiserNumber(toTray(p), key, value));
  return withRescaledLayout(p, { ...p, [key]: value });
}
