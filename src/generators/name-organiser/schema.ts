import { enumChoice, finiteNumber, plainRecord, singleLineText } from '../../designs/validation';
import { FONT_IDS } from '../../fonts';
import { parseGridLayout } from '../storage-organiser/schema';
import type { NameOrganiserParameters } from './parameters';

const REQUIRED = ['name', 'font', 'letterHeight', 'letterDepth', 'letterSpacing', 'letterLift', 'trayDepth', 'trayHeight', 'wallThickness', 'floorThickness', 'lengthMode', 'endMargin', 'pocketDepth', 'pocketClearance', 'layout'] as const;

/** Strict file-input parser: exact keys, and `trayLength` only with a custom length. */
export function parseNameOrganiserParameters(value: unknown): NameOrganiserParameters {
  const custom = Boolean(value && typeof value === 'object' && Object.hasOwn(value, 'trayLength'));
  const p = plainRecord(value, 'design.parameters', [...REQUIRED, ...(custom ? ['trayLength'] : [])]);
  const lengthMode = enumChoice(p.lengthMode, 'Length mode', ['fit', 'custom']);
  if ((lengthMode === 'custom') !== custom) throw new Error('A custom tray length is required exactly when the length mode is custom.');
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
  };
}

export function parseStoredNameOrganiser(value: unknown): NameOrganiserParameters | null {
  try { return parseNameOrganiserParameters(value); } catch { return null; }
}
