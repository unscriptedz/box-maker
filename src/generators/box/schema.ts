import { enumChoice, finiteNumber, plainRecord, singleLineText } from '../../designs/validation';
import { FONT_IDS } from '../../fonts';
import type { Box, BoxFront, BoxSide, NameFront, SideHolder } from './model';
import { NAME_FRONT_KEYS } from './model';
import { MAX_STORED_SPACES, type Space } from './spaces';

const P = 'design.parameters';
const BOX_KEYS = ['origin', 'shape', 'width', 'depth', 'height', 'wallThickness', 'floorThickness', 'spaces', 'dividers', 'label', 'front'] as const;
const SIDES: readonly BoxSide[] = ['front', 'back', 'left', 'right'];

const has = (value: unknown, key: string) => Boolean(value && typeof value === 'object' && Object.hasOwn(value, key));
/** A field's value without invoking an accessor (plainRecord rejects accessors afterwards). */
const peek = (value: unknown, key: string) => (has(value, key) ? Object.getOwnPropertyDescriptor(value, key)?.value : undefined);

/** Strict file-input parser: exact keys at every level; only `sideHeights`, `sideHolder` and
 * `dividers.heightMode` are optional. CAD limits are checked by validation. */
export function parseBoxParameters(value: unknown): Box {
  const hasSides = has(value, 'sideHeights'), hasHolder = has(value, 'sideHolder');
  const p = plainRecord(value, P, [...BOX_KEYS, ...(hasSides ? ['sideHeights'] : []), ...(hasHolder ? ['sideHolder'] : [])]);
  return {
    origin: enumChoice(p.origin, `${P}.origin`, ['box', 'storage-box', 'storage-organiser', 'name-organiser']),
    shape: parseShape(p.shape),
    width: finiteNumber(p.width, `${P}.width`),
    depth: finiteNumber(p.depth, `${P}.depth`),
    height: finiteNumber(p.height, `${P}.height`),
    wallThickness: finiteNumber(p.wallThickness, `${P}.wallThickness`),
    floorThickness: finiteNumber(p.floorThickness, `${P}.floorThickness`),
    ...(hasSides ? { sideHeights: parseSideHeights(p.sideHeights) } : {}),
    spaces: parseSpaces(p.spaces),
    dividers: parseDividers(p.dividers),
    label: parseLabel(p.label),
    front: parseFront(p.front),
    ...(hasHolder ? { sideHolder: parseSideHolder(p.sideHolder) } : {}),
  };
}

export function parseStoredBox(value: unknown): Box | null {
  try { return parseBoxParameters(value); } catch { return null; }
}

function parseShape(value: unknown): Box['shape'] {
  const path = `${P}.shape`;
  const shape = plainRecord(value, path, ['outline', 'cornerRadius', 'polygonSides']);
  const polygonSides = finiteNumber(shape.polygonSides, `${path}.polygonSides`);
  if (!Number.isInteger(polygonSides)) throw new Error(`${path}.polygonSides must be an integer.`);
  return {
    outline: enumChoice(shape.outline, `${path}.outline`, ['rectangle', 'rounded', 'polygon']),
    cornerRadius: finiteNumber(shape.cornerRadius, `${path}.cornerRadius`),
    polygonSides,
  };
}

function parseSideHeights(value: unknown): Record<BoxSide, number> {
  const path = `${P}.sideHeights`;
  const sides = plainRecord(value, path, SIDES);
  return { front: finiteNumber(sides.front, `${path}.front`), back: finiteNumber(sides.back, `${path}.back`), left: finiteNumber(sides.left, `${path}.left`), right: finiteNumber(sides.right, `${path}.right`) };
}

function parseSideHolder(value: unknown): SideHolder {
  const path = `${P}.sideHolder`;
  const h = plainRecord(value, path, ['side', 'outline', 'sides', 'size', 'heightMode', 'height']);
  const sides = finiteNumber(h.sides, `${path}.sides`);
  if (!Number.isInteger(sides)) throw new Error(`${path}.sides must be an integer.`);
  return {
    side: enumChoice(h.side, `${path}.side`, ['left', 'right']),
    outline: enumChoice(h.outline, `${path}.outline`, ['round', 'polygon']),
    sides,
    size: finiteNumber(h.size, `${path}.size`),
    heightMode: enumChoice(h.heightMode, `${path}.heightMode`, ['box', 'custom']),
    height: finiteNumber(h.height, `${path}.height`),
  };
}

/** Counts leaves while reading, so a huge tree stops at the limit instead of being walked. */
function parseSpaces(value: unknown): Space {
  let leaves = 0;
  const read = (node: unknown, path: string): Space => {
    const split = peek(node, 'kind') === 'split';
    const s = plainRecord(node, path, split ? ['kind', 'axis', 'at', 'first', 'second'] : ['kind']);
    enumChoice(s.kind, `${path}.kind`, ['space', 'split']);
    if (!split) {
      if (++leaves > MAX_STORED_SPACES) throw new Error(`${P}.spaces has more than ${MAX_STORED_SPACES} spaces.`);
      return { kind: 'space' };
    }
    const axis = enumChoice(s.axis, `${path}.axis`, ['x', 'y']);
    const at = finiteNumber(s.at, `${path}.at`);
    return { kind: 'split', axis, at, first: read(s.first, `${path}.first`), second: read(s.second, `${path}.second`) };
  };
  return read(value, `${P}.spaces`);
}

function parseDividers(value: unknown): Box['dividers'] {
  const path = `${P}.dividers`;
  const hasMode = has(value, 'heightMode');
  const d = plainRecord(value, path, ['thickness', 'height', ...(hasMode ? ['heightMode'] : [])]);
  return {
    thickness: finiteNumber(d.thickness, `${path}.thickness`),
    height: finiteNumber(d.height, `${path}.height`),
    ...(hasMode ? { heightMode: enumChoice(d.heightMode, `${path}.heightMode`, ['tray', 'custom']) } : {}),
  };
}

function parseLabel(value: unknown): Box['label'] {
  const path = `${P}.label`;
  const label = plainRecord(value, path, ['text', 'mode', 'size', 'depth']);
  return {
    text: singleLineText(label.text, `${path}.text`, 64, false),
    mode: enumChoice(label.mode, `${path}.mode`, ['raised', 'engraved']),
    size: finiteNumber(label.size, `${path}.size`),
    depth: finiteNumber(label.depth, `${path}.depth`),
  };
}

function parseFront(value: unknown): BoxFront {
  const path = `${P}.front`;
  const named = peek(value, 'style') === 'block' || peek(value, 'style') === 'plaque';
  const f = plainRecord(value, path, named ? ['style', ...NAME_FRONT_KEYS] : ['style']);
  const style = enumChoice(f.style, `${path}.style`, ['none', 'block', 'plaque']);
  return style === 'none' ? { style } : parseNameFront(style, f);
}

/** Same rules and messages as the name organiser parser; every key is required. */
function parseNameFront(style: NameFront['style'], f: Record<string, unknown>): NameFront {
  return {
    style,
    name: singleLineText(f.name, 'Name', 24, false),
    font: enumChoice(f.font, 'Font', FONT_IDS),
    letterHeight: finiteNumber(f.letterHeight, 'Letter height'),
    letterDepth: finiteNumber(f.letterDepth, 'Letter depth'),
    letterSpacing: finiteNumber(f.letterSpacing, 'Letter spacing'),
    spacingMode: enumChoice(f.spacingMode, 'Letter spacing mode', ['join', 'custom']),
    letterOverlap: finiteNumber(f.letterOverlap, 'Letter overlap'),
    letterLift: finiteNumber(f.letterLift, 'Letter lift'),
    lengthMode: enumChoice(f.lengthMode, 'Length mode', ['fit', 'custom']),
    endMargin: finiteNumber(f.endMargin, 'End margin'),
    pocketDepth: finiteNumber(f.pocketDepth, 'Pocket depth'),
    pocketClearance: finiteNumber(f.pocketClearance, 'Pocket clearance'),
    plateOutline: enumChoice(f.plateOutline, 'Plate outline', ['follow', 'rounded']),
    plateBorder: finiteNumber(f.plateBorder, 'Plate border'),
    plateThickness: finiteNumber(f.plateThickness, 'Plate thickness'),
    letterRelief: finiteNumber(f.letterRelief, 'Letter relief'),
    plateEdgeRadius: finiteNumber(f.plateEdgeRadius, 'Plate edge rounding'),
    trayHeightMode: enumChoice(f.trayHeightMode, 'Box height mode', ['plate', 'custom']),
    plateInset: boolean(f.plateInset, 'Sink the plate into the box'),
  };
}

function boolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') throw new Error(`${label} must be true or false.`);
  return value;
}
