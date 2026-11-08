import { enumChoice, finiteNumber, plainRecord, singleLineText } from '../../designs/validation';
import { FONT_IDS } from '../../fonts';
import { parseGridLayout } from '../storage-organiser/schema';
import { PLAQUE_DEFAULTS, PLAQUE_KEYS, type NameOrganiserParameters, type PlaqueKey } from './parameters';

const REQUIRED = ['name', 'font', 'letterHeight', 'letterDepth', 'letterSpacing', 'letterLift', 'trayDepth', 'trayHeight', 'wallThickness', 'floorThickness', 'lengthMode', 'endMargin', 'pocketDepth', 'pocketClearance', 'layout'] as const;

/** Cloud settings removed from the app: older designs may still carry them; they are accepted and dropped. */
export const LEGACY_KEYS = ['bumpSize', 'rimCloud', 'rimBumpSize'] as const;

/** Strict file-input parser: exact keys, and `trayLength` only with a custom length.
 * Plaque fields are optional: designs saved before plaques existed read as block letters.
 * Cloud outlines and cloud boxes no longer exist: they open as the plain outline and rounded box. */
export function parseNameOrganiserParameters(value: unknown): NameOrganiserParameters {
  const custom = Boolean(value && typeof value === 'object' && Object.hasOwn(value, 'trayLength'));
  const present = PLAQUE_KEYS.filter((key) => Boolean(value && typeof value === 'object' && Object.hasOwn(value, key)));
  const legacy = LEGACY_KEYS.filter((key) => Boolean(value && typeof value === 'object' && Object.hasOwn(value, key)));
  const p = plainRecord(value, 'design.parameters', [...REQUIRED, ...(custom ? ['trayLength'] : []), ...present, ...legacy]);
  const has = (key: PlaqueKey) => present.includes(key);
  const lengthMode = enumChoice(p.lengthMode, 'Length mode', ['fit', 'custom']);
  if ((lengthMode === 'custom') !== custom) throw new Error('A custom tray length is required exactly when the length mode is custom.');
  const number = (key: PlaqueKey & ('plateBorder' | 'plateThickness' | 'letterRelief' | 'plateEdgeRadius' | 'letterOverlap' | 'cornerRadius'), label: string) =>
    has(key) ? finiteNumber(p[key], label) : PLAQUE_DEFAULTS[key];
  return {
    name: singleLineText(p.name, 'Name', 24, false),
    font: enumChoice(p.font, 'Font', FONT_IDS),
    letterHeight: finiteNumber(p.letterHeight, 'Letter height'),
    letterDepth: finiteNumber(p.letterDepth, 'Letter depth'),
    letterSpacing: finiteNumber(p.letterSpacing, 'Letter spacing'),
    letterLift: finiteNumber(p.letterLift, 'Letter lift'),
    trayDepth: finiteNumber(p.trayDepth, 'Tray depth'),
    trayHeight: finiteNumber(p.trayHeight, 'Tray height'),
    wallThickness: finiteNumber(p.wallThickness, 'Wall thickness'),
    floorThickness: finiteNumber(p.floorThickness, 'Floor thickness'),
    lengthMode,
    ...(custom ? { trayLength: finiteNumber(p.trayLength, 'Tray length') } : {}),
    endMargin: finiteNumber(p.endMargin, 'End margin'),
    pocketDepth: finiteNumber(p.pocketDepth, 'Pocket depth'),
    pocketClearance: finiteNumber(p.pocketClearance, 'Pocket clearance'),
    layout: parseGridLayout(p.layout),
    frontStyle: has('frontStyle') ? enumChoice(p.frontStyle, 'Front style', ['block', 'plaque']) : PLAQUE_DEFAULTS.frontStyle,
    plateOutline: has('plateOutline') ? plainOutline(enumChoice(p.plateOutline, 'Plate outline', ['follow', 'cloud', 'rounded'])) : PLAQUE_DEFAULTS.plateOutline,
    plateBorder: number('plateBorder', 'Plate border'),
    plateThickness: number('plateThickness', 'Plate thickness'),
    letterRelief: number('letterRelief', 'Letter relief'),
    plateEdgeRadius: number('plateEdgeRadius', 'Plate edge rounding'),
    boxShape: has('boxShape') ? plainBox(enumChoice(p.boxShape, 'Box shape', ['cloud', 'rounded', 'square'])) : PLAQUE_DEFAULTS.boxShape,
    trayHeightMode: has('trayHeightMode') ? enumChoice(p.trayHeightMode, 'Box height mode', ['plate', 'custom']) : PLAQUE_DEFAULTS.trayHeightMode,
    spacingMode: has('spacingMode') ? enumChoice(p.spacingMode, 'Letter spacing mode', ['join', 'custom']) : PLAQUE_DEFAULTS.spacingMode,
    letterOverlap: number('letterOverlap', 'Letter overlap'),
    cornerRadius: number('cornerRadius', 'Corner radius'),
    plateInset: has('plateInset') ? boolean(p.plateInset, 'Sink the plate into the box') : PLAQUE_DEFAULTS.plateInset,
  };
}

function boolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') throw new Error(`${label} must be true or false.`);
  return value;
}

const plainOutline = (outline: 'follow' | 'cloud' | 'rounded'): NameOrganiserParameters['plateOutline'] => (outline === 'cloud' ? 'follow' : outline);
const plainBox = (shape: 'cloud' | 'rounded' | 'square'): NameOrganiserParameters['boxShape'] => (shape === 'cloud' ? 'rounded' : shape);

export function parseStoredNameOrganiser(value: unknown): NameOrganiserParameters | null {
  try { return parseNameOrganiserParameters(value); } catch { return null; }
}
