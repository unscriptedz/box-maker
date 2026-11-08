import { describe, expect, it } from 'vitest';
import { parseBoxParameters, parseStoredBox } from '../src/generators/box/schema';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { fromNameOrganiser } from '../src/generators/box/convert';
import { DEFAULT_NAME_ORGANISER } from '../src/generators/name-organiser/parameters';
import { MANY_SPACES } from './helpers/box';
import { setSideHolder } from '../src/generators/box/side-holder';

const json = <T>(value: T): T => JSON.parse(JSON.stringify(value));

describe('Box schema', () => {
  it('reads a plain box and a name-front box back exactly', () => {
    for (const box of [DEFAULT_BOX, fromNameOrganiser(DEFAULT_NAME_ORGANISER)]) expect(parseBoxParameters(json(box))).toEqual(box);
  });
  it('keeps optional side heights and divider height mode only when present', () => {
    const { heightMode: _mode, ...dividers } = DEFAULT_BOX.dividers;
    expect(parseBoxParameters(json({ ...DEFAULT_BOX, dividers })).dividers).not.toHaveProperty('heightMode');
    const stepped = { ...DEFAULT_BOX, height: 40, sideHeights: { front: 20, back: 40, left: 30, right: 30 } };
    expect(parseBoxParameters(json(stepped)).sideHeights).toEqual(stepped.sideHeights);
  });
  it.each([
    ['top level', { ...DEFAULT_BOX, extra: 1 }, 'design.parameters contains an unsupported field: extra.'],
    ['shape', { ...DEFAULT_BOX, shape: { ...DEFAULT_BOX.shape, colour: 'red' } }, 'design.parameters.shape contains an unsupported field: colour.'],
    ['space', { ...DEFAULT_BOX, spaces: { kind: 'space', at: 3 } }, 'design.parameters.spaces contains an unsupported field: at.'],
    ['front', { ...DEFAULT_BOX, front: { style: 'none', name: 'A' } }, 'design.parameters.front contains an unsupported field: name.'],
  ])('rejects unknown fields in the %s', (_where, value, message) => {
    expect(() => parseBoxParameters(json(value))).toThrow(message);
  });
  it('rejects more than 400 spaces and walls without a finite position', () => {
    expect(() => parseBoxParameters(json({ ...DEFAULT_BOX, width: 400, depth: 400, spaces: MANY_SPACES }))).toThrow('design.parameters.spaces has more than 400 spaces.');
    expect(() => parseBoxParameters({ ...json(DEFAULT_BOX), spaces: { kind: 'split', axis: 'x', at: 'left', first: { kind: 'space' }, second: { kind: 'space' } } })).toThrow('must be a finite number');
  });
  it('returns null for unreadable stored records', () => {
    expect(parseStoredBox({ ...json(DEFAULT_BOX), front: { style: 'cloud' } })).toBeNull();
  });
});

describe('Box schema: side holder', () => {
  const holder = setSideHolder(DEFAULT_BOX, 'right').sideHolder!;
  it('reads a side holder back exactly and leaves it out when absent', () => {
    const box = setSideHolder(DEFAULT_BOX, 'right');
    expect(parseBoxParameters(json(box))).toEqual(box);
    expect(parseBoxParameters(json(DEFAULT_BOX))).not.toHaveProperty('sideHolder');
  });
  it.each([
    ['an unknown field', { colour: 'red' }, 'design.parameters.sideHolder contains an unsupported field: colour.'],
    ['a fractional side count', { sides: 6.5 }, 'design.parameters.sideHolder.sides must be an integer.'],
    ['an end that is not left or right', { side: 'front' }, 'design.parameters.sideHolder.side must be one of: left, right.'],
    ['an unknown height mode', { heightMode: 'tray' }, 'design.parameters.sideHolder.heightMode must be one of: box, custom.'],
  ])('rejects a side holder with %s', (_case, patch, message) => {
    expect(() => parseBoxParameters(json({ ...DEFAULT_BOX, sideHolder: { ...holder, ...patch } }))).toThrow(message);
  });
  it('requires every side holder setting', () => {
    const { size: _size, ...missing } = holder;
    expect(() => parseBoxParameters(json({ ...DEFAULT_BOX, sideHolder: missing }))).toThrow('design.parameters.sideHolder.size');
  });
});
