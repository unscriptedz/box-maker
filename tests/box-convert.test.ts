import { describe, expect, it } from 'vitest';
import boxFixtures from '../validation/stl/manifest.json';
import organiserFixtures from '../validation/organiser-stl/manifest.json';
import type { BoxParameters } from '../src/generators/storage-box/parameters';
import type { OrganiserParameters } from '../src/generators/storage-organiser/parameters';
import { resolveGrid } from '../src/generators/storage-organiser/layout';
import { parseNameOrganiserParameters } from '../src/generators/name-organiser/schema';
import { effectiveCornerRadius, toTray, trayHeight, trayLength } from '../src/generators/name-organiser/layout';
import { boxWalls, fromNameOrganiser, fromOrganiser, fromStorageBox, toNameOrganiserParameters, toStorageBoxParameters, toTrayDimensions, BoxConversionError } from '../src/generators/box/convert';
import { boxInner, editBox, NAME_FRONT_KEYS, setShape } from '../src/generators/box/model';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { countSpaces, LEAF, planWalls } from '../src/generators/box/spaces';
import { nameCases } from './helpers/box';

const strip = ({ id: _id, ...wall }: { id: string }) => wall;

describe('Box conversions', () => {
  it('converts every Storage Box fixture to a Box and back without change', () => {
    for (const { parameters } of boxFixtures) expect(toStorageBoxParameters(fromStorageBox(parameters as BoxParameters))).toEqual(parameters);
  });
  it('turns an organiser into a box whose walls match the organiser grid', () => {
    for (const { parameters } of organiserFixtures) {
      const p = parameters as OrganiserParameters, box = fromOrganiser(p);
      expect(box.origin).toBe('storage-organiser');
      expect(toTrayDimensions(box)).toEqual({ length: p.length, width: p.width, height: p.height, wallThickness: p.wallThickness, floorThickness: p.floorThickness, ...(p.sideHeights ? { sideHeights: p.sideHeights } : {}) });
      expect(boxWalls(box).map(strip)).toEqual(resolveGrid(p).map(strip));
      expect(Object.hasOwn(box.dividers, 'heightMode')).toBe(p.layout.heightMode !== undefined);
    }
  });
  it('keeps every name front setting of a name organiser', () => {
    for (const parameters of nameCases) {
      const p = parseNameOrganiserParameters(parameters);
      const back = toNameOrganiserParameters(fromNameOrganiser(p));
      for (const key of NAME_FRONT_KEYS) expect(back[key], key).toEqual(p[key]);
      expect(back.frontStyle).toBe(p.frontStyle);
      expect(effectiveCornerRadius(back)).toBe(effectiveCornerRadius(p));
      expect(trayLength(back)).toBe(trayLength(p));
      expect(trayHeight(back)).toBe(trayHeight(p));
      expect(back.trayDepth).toBe(p.trayDepth);
      expect(resolveGrid(toTray(back))).toEqual(resolveGrid(toTray(p)));
    }
  });
  it('opens a name organiser saved with a cloud box as a plaque on the rounded-back box', () => {
    const p = parseNameOrganiserParameters({ ...nameCases[0], frontStyle: 'plaque', boxShape: 'cloud' });
    const box = fromNameOrganiser(p);
    expect(box.shape.outline).toBe('rounded');
    expect(box.front.style).toBe('plaque');
  });
  it('opens a name organiser saved with the stadium (rounded) box as a plaque on the rounded-back box', () => {
    const p = parseNameOrganiserParameters({ ...nameCases[0], frontStyle: 'plaque', boxShape: 'rounded', cornerRadius: 20 });
    const box = fromNameOrganiser(p);
    expect(box.shape).toMatchObject({ outline: 'rounded', cornerRadius: 20 });
    expect(box.front.style).toBe('plaque');
    expect(toNameOrganiserParameters(box)).toMatchObject({ frontStyle: 'plaque', boxShape: 'rounded', cornerRadius: 20 });
  });
  it('refuses to turn a box with walls into a Storage Box', () => {
    expect(() => toStorageBoxParameters(DEFAULT_BOX)).toThrow(BoxConversionError);
  });
  it('starts new boxes as a 180 × 120 × 35 mm box with six spaces and no front', () => {
    expect([DEFAULT_BOX.width, DEFAULT_BOX.depth, DEFAULT_BOX.height]).toEqual([180, 120, 35]);
    expect(countSpaces(DEFAULT_BOX.spaces)).toBe(6);
    expect(DEFAULT_BOX).toMatchObject({ origin: 'box', front: { style: 'none' }, dividers: { heightMode: 'tray' } });
  });
  it('choosing Polygon removes walls, the name front and side heights', () => {
    const named = fromNameOrganiser(parseNameOrganiserParameters(nameCases[0]));
    const polygon = setShape({ ...named, sideHeights: { front: 30, back: 35, left: 35, right: 35 } }, 'polygon');
    expect(polygon).toMatchObject({ shape: { outline: 'polygon' }, spaces: LEAF, front: { style: 'none' } });
    expect(polygon).not.toHaveProperty('sideHeights');
  });
  it('a longer name widens a fitted box and its walls scale with the inside', () => {
    const before = fromNameOrganiser(parseNameOrganiserParameters({ ...nameCases[0], lengthMode: 'fit' }));
    if (before.front.style === 'none') throw new Error('expected a name front');
    const after = editBox(before, { ...before, front: { ...before.front, name: before.front.name + 'X' } });
    expect(after.width).toBeGreaterThan(before.width);
    const scale = boxInner(after).width / boxInner(before).width;
    const x = (box: typeof before) => planWalls(box.spaces, boxInner(box)).filter(({ axis }) => axis === 'x').map(({ position }) => position);
    x(after).forEach((position, i) => expect(position).toBeCloseTo(x(before)[i] * scale, 9));
  });
});
