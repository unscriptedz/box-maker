import { enumChoice, finiteNumber, plainRecord, singleLineText } from '../../designs/validation';
import { FONT_IDS } from '../../fonts';
import { parseGridLayout } from '../storage-organiser/schema';
import { PLAQUE_DEFAULTS, PLAQUE_KEYS, RIM_SIDES, type NameOrganiserParameters, type PlaqueKey, type RimSides } from './parameters';

const REQUIRED = ['name', 'font', 'letterHeight', 'letterDepth', 'letterSpacing', 'letterLift', 'trayDepth', 'trayHeight', 'wallThickness', 'floorThickness', 'lengthMode', 'endMargin', 'pocketDepth', 'pocketClearance', 'layout'] as const;

/** Strict file-input parser: exact keys, and `trayLength` only with a custom length.
 * Plaque fields are optional: designs saved before plaques existed read as block letters. */
export function parseNameOrganiserParameters(value: unknown): NameOrganiserParameters {
  const custom = Boolean(value && typeof value === 'object' && Object.hasOwn(value, 'trayLength'));
  const present = PLAQUE_KEYS.filter((key) => Boolean(value && typeof value === 'object' && Object.hasOwn(value, key)));
  const p = plainRecord(value, 'design.parameters', [...REQUIRED, ...(custom ? ['trayLength'] : []), ...present]);
  const has = (key: PlaqueKey) => present.includes(key);
  const lengthMode = enumChoice(p.lengthMode, 'Length mode', ['fit', 'custom']);
  if ((lengthMode === 'custom') !== custom) throw new Error('A custom tray length is required exactly when the length mode is custom.');
  const number = (key: PlaqueKey & ('plateBorder' | 'bumpSize' | 'plateThickness' | 'letterRelief' | 'plateEdgeRadius' | 'rimBumpSize'), label: string) =>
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
    plateOutline: has('plateOutline') ? enumChoice(p.plateOutline, 'Plate outline', ['follow', 'cloud', 'rounded']) : PLAQUE_DEFAULTS.plateOutline,
    plateBorder: number('plateBorder', 'Plate border'),
    bumpSize: number('bumpSize', 'Bump size'),
    plateThickness: number('plateThickness', 'Plate thickness'),
    letterRelief: number('letterRelief', 'Letter relief'),
    plateEdgeRadius: number('plateEdgeRadius', 'Plate edge rounding'),
    boxShape: has('boxShape') ? enumChoice(p.boxShape, 'Box shape', ['cloud', 'rounded', 'square']) : PLAQUE_DEFAULTS.boxShape,
    trayHeightMode: has('trayHeightMode') ? enumChoice(p.trayHeightMode, 'Box height mode', ['plate', 'custom']) : PLAQUE_DEFAULTS.trayHeightMode,
    rimCloud: has('rimCloud') ? parseRimSides(p.rimCloud) : { ...PLAQUE_DEFAULTS.rimCloud },
    rimBumpSize: number('rimBumpSize', 'Rim bump size'),
  };
}

function parseRimSides(value: unknown): RimSides {
  const sides = plainRecord(value, 'Cloud rim sides', RIM_SIDES);
  for (const side of RIM_SIDES) if (typeof sides[side] !== 'boolean') throw new Error(`Cloud rim ${side} must be true or false.`);
  return { back: sides.back as boolean, left: sides.left as boolean, right: sides.right as boolean };
}

export function parseStoredNameOrganiser(value: unknown): NameOrganiserParameters | null {
  try { return parseNameOrganiserParameters(value); } catch { return null; }
}
