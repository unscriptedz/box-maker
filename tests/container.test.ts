import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { initManifold, type ManifoldModule } from '../src/geometry/manifold';
import { encodeBinaryStl } from '../src/geometry/stl';
import { generateGeometry } from '../src/generators';
import { DEFAULT_PARAMETERS, type BoxParameters } from '../src/generators/storage-box/parameters';
import { storageBoxFiles } from '../src/generators/storage-box/persistence';
import { parseStoredParameters } from '../src/generators/storage-box/schema';
import { DEFAULT_ORGANISER, storageOrganiserDescriptor, type OrganiserParameters } from '../src/generators/storage-organiser/parameters';
import { storageOrganiserFiles } from '../src/generators/storage-organiser/persistence';
import { parseStoredOrganiser } from '../src/generators/storage-organiser/schema';
import { ContainerConversionError, fromBox, fromOrganiser, toBox, toOrganiser } from '../src/generators/container/convert';
import { generateContainer, selectBuilder } from '../src/generators/container/builders';
import type { ContainerParameters } from '../src/generators/container/parameters';
import boxFixtures from '../validation/stl/manifest.json';
import organiserFixtures from '../validation/organiser-stl/manifest.json';

let module: ManifoldModule;
beforeAll(async () => {
  module = await initManifold({ wasmBinary: await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url)) });
}, 20_000);

const stl = (mesh: Parameters<typeof encodeBinaryStl>[0]) => Buffer.from(encodeBinaryStl(mesh));
const box = (overrides: Partial<BoxParameters> = {}): BoxParameters => ({ ...DEFAULT_PARAMETERS, ...overrides });
const organiser = (overrides: Partial<OrganiserParameters> = {}): OrganiserParameters => ({ ...storageOrganiserDescriptor.createDefaultParameters(), ...overrides });
const fieldsOf = (action: () => unknown) => {
  try { action(); } catch (error) { if (error instanceof ContainerConversionError) return error.fields; throw error; }
  return null;
};

// Deterministic generator: decimals up to 9 places, as typed values may be.
function random(seed: number) {
  let state = seed;
  const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const decimal = (min: number, max: number) => Number((min + next() * (max - min)).toFixed(Math.floor(next() * 10)));
  const pick = <T,>(values: readonly T[]) => values[Math.floor(next() * values.length)];
  return { next, decimal, pick };
}

function randomBox(seed: number): BoxParameters {
  const r = random(seed);
  return {
    outline: r.pick(['rectangle', 'rounded', 'polygon'] as const), width: r.decimal(10, 500), depth: r.decimal(10, 500), height: r.decimal(5, 500),
    wallThickness: r.decimal(0.6, 10), floorThickness: r.decimal(0.6, 10), cornerRadius: r.pick([0, r.decimal(0.1, 60)]), polygonSides: 3 + Math.floor(r.next() * 10),
    label: r.pick(['', ' ', 'SCREWS', 'B8O', 'Ünïcode?']), labelMode: r.pick(['raised', 'engraved'] as const), labelSize: r.decimal(2, 60), labelDepth: r.decimal(0.2, 10),
  };
}

function randomOrganiser(seed: number): OrganiserParameters {
  const r = random(seed);
  const rows = 1 + Math.floor(r.next() * 20), columns = 1 + Math.floor(r.next() * 20);
  const height = r.decimal(5, 300);
  const p: OrganiserParameters = {
    length: r.decimal(10, 500), width: r.decimal(10, 500), height, wallThickness: r.decimal(0.6, 10), floorThickness: r.decimal(0.6, 10),
    layout: { kind: 'grid', rows, columns, dividerThickness: r.decimal(0.6, 5), dividerHeight: r.decimal(0.6, 200) },
  };
  const mode = r.pick([undefined, 'tray', 'custom'] as const);
  if (mode) p.layout.heightMode = mode;
  if (r.next() < 0.5) p.layout.columnPositions = Array.from({ length: columns - 1 }, (_, i) => r.decimal(i * 10, i * 10 + 9));
  if (r.next() < 0.5) p.layout.rowPositions = Array.from({ length: rows - 1 }, (_, i) => r.decimal(i * 10, i * 10 + 9));
  if (r.next() < 0.4) p.sideHeights = { front: height, back: r.decimal(5, height), left: r.decimal(5, height), right: r.decimal(5, height) };
  return p;
}

describe('lossless legacy ↔ container conversion', () => {
  it.each(boxFixtures.map((fixture) => [fixture.file, fixture.parameters as BoxParameters]))('round-trips box fixture %s exactly, including its JSON file', (_, p) => {
    const unified = fromBox(p);
    expect(unified.origin).toBe('storage-box');
    expect(unified.compartments).toBeUndefined();
    expect(toBox(unified)).toStrictEqual(p);
    expect(storageBoxFiles.encode({ name: 'Fixture', parameters: toBox(unified) })).toBe(storageBoxFiles.encode({ name: 'Fixture', parameters: p }));
    expect(parseStoredParameters(toBox(unified))).toStrictEqual(parseStoredParameters(p));
  });

  it.each(organiserFixtures.map((fixture) => [fixture.file, fixture.parameters as OrganiserParameters]))('round-trips organiser fixture %s exactly, including its JSON file', (_, p) => {
    const unified = fromOrganiser(p);
    expect(unified.origin).toBe('storage-organiser');
    expect(toOrganiser(unified)).toStrictEqual(p);
    expect(storageOrganiserFiles.encode({ name: 'Fixture', parameters: toOrganiser(unified) })).toBe(storageOrganiserFiles.encode({ name: 'Fixture', parameters: p }));
    expect(parseStoredOrganiser(toOrganiser(unified))).toStrictEqual(parseStoredOrganiser(p));
  });

  it('round-trips 1,000 seeded random boxes and organisers with every optional field and decimal precision', () => {
    for (let seed = 1; seed <= 1000; seed++) {
      const b = randomBox(seed);
      expect(toBox(fromBox(b))).toStrictEqual(b);
      const o = randomOrganiser(seed);
      expect(toOrganiser(fromOrganiser(o))).toStrictEqual(o);
    }
  });

  it('maps organiser Length/Width to Width/Depth and keeps wall positions on their axes', () => {
    const p = organiserFixtures[10].parameters as OrganiserParameters;
    const c = fromOrganiser(p);
    expect([c.width, c.depth, c.height]).toEqual([183.456789, 117.123456, 55.678912]);
    expect([c.wallThickness, c.floorThickness]).toEqual([1.23456, 2.34567]);
    expect(c.compartments).toStrictEqual({ kind: 'grid', rows: 2, columns: 3, dividerThickness: 1.8, dividerHeight: 10.765432, heightMode: 'custom', columnPositions: [40.123456, 120.456789], rowPositions: [35.987654] });
    expect(c.sideHeights).toStrictEqual({ front: 18.123456, back: 55.678912, left: 35.234567, right: 22.345678 });
    const b = fromBox(box({ width: 123.456789, depth: 98.7654321 }));
    expect([b.width, b.depth]).toEqual([123.456789, 98.7654321]);
  });

  it('preserves optional-field presence exactly and never aliases arrays', () => {
    const legacy = organiser({ layout: { kind: 'grid', rows: 2, columns: 2, dividerThickness: 1.8, dividerHeight: 25 } });
    const unified = fromOrganiser(legacy);
    expect(Object.hasOwn(unified.compartments!, 'heightMode')).toBe(false);
    expect(Object.hasOwn(unified, 'sideHeights')).toBe(false);
    expect(Object.hasOwn(toOrganiser(unified).layout, 'heightMode')).toBe(false);
    const arranged = organiser({ layout: { ...DEFAULT_ORGANISER.layout, columnPositions: [50, 100] } });
    const c = fromOrganiser(arranged);
    c.compartments!.columnPositions![0] = 1;
    expect(arranged.layout.columnPositions).toEqual([50, 100]);
    expect(toOrganiser(fromOrganiser(arranged)).layout.columnPositions).not.toBe(arranged.layout.columnPositions);
  });

  it('keeps text settings, including whitespace-only text and retained settings without text', () => {
    for (const p of [box({ label: 'THE LITTLE THINGS', labelMode: 'engraved', labelSize: 7.25, labelDepth: 1.234567 }), box({ label: '  ' }), box({ label: '', labelSize: 33.3, labelMode: 'engraved' })]) {
      expect(fromBox(p).label).toStrictEqual({ text: p.label, mode: p.labelMode, size: p.labelSize, depth: p.labelDepth });
      expect(toBox(fromBox(p))).toStrictEqual(p);
    }
  });
});

describe('explicit rejection instead of silent loss', () => {
  const withCompartments = (c: ContainerParameters): ContainerParameters => ({ ...c, compartments: { ...DEFAULT_ORGANISER.layout, heightMode: 'tray' } });

  it('names every field a target format cannot keep', () => {
    const labelled = withCompartments(fromBox(box({ label: 'A', outline: 'rounded' })));
    expect(fieldsOf(() => toBox(labelled))).toEqual(['compartments']);
    // The default 12 mm radius equals the organiser's retained value, so only these are lost.
    expect(fieldsOf(() => toOrganiser(labelled))).toEqual(['shape.outline', 'label.text']);
    expect(() => toOrganiser(labelled)).toThrow(/cannot be represented as a Storage Organiser without losing: .*label\.text/);
    const stepped = { ...fromBox(box()), sideHeights: { front: 50, back: 40, left: 50, right: 50 } };
    expect(fieldsOf(() => toBox(stepped))).toEqual(['sideHeights']);
    expect(fieldsOf(() => toOrganiser(stepped))).toEqual(['compartments']);
  });

  it('refuses file conversions that would drop retained but unused settings', () => {
    // A 1 × 1 organiser keeps divider settings a Storage Box file cannot store.
    expect(fieldsOf(() => toBox(fromOrganiser(organiser({ layout: { ...DEFAULT_ORGANISER.layout, rows: 1, columns: 1 } }))))).toEqual(['compartments']);
    // A box's unused corner radius or label style cannot be stored in an organiser file.
    const boxWithGrid = (p: BoxParameters) => withCompartments(fromBox(p));
    expect(fieldsOf(() => toOrganiser(boxWithGrid(box({ cornerRadius: 20 }))))).toEqual(['shape.cornerRadius']);
    expect(fieldsOf(() => toOrganiser(boxWithGrid(box({ labelSize: 12 }))))).toEqual(['label.size']);
    expect(fieldsOf(() => toOrganiser(boxWithGrid(box({ label: ' ' }))))).toEqual(['label.text']);
    expect(fieldsOf(() => toOrganiser(boxWithGrid(box())))).toBeNull();
    // Geometry-only conversion may ignore them because they cannot change the solid.
    expect(fieldsOf(() => toOrganiser(boxWithGrid(box({ cornerRadius: 20, labelSize: 12, label: ' ' })), { geometryOnly: true }))).toBeNull();
    expect(fieldsOf(() => toOrganiser(boxWithGrid(box({ outline: 'rounded' })), { geometryOnly: true }))).toEqual(expect.arrayContaining(['shape.outline']));
  });
});

describe('builder selection', () => {
  it('keeps the original builder for ambiguous empty rectangular trays', () => {
    const plainBox = fromBox(box({ width: 180, depth: 120, height: 35 }));
    const openTray = fromOrganiser(organiser({ layout: { ...DEFAULT_ORGANISER.layout, rows: 1, columns: 1 } }));
    expect([plainBox.width, plainBox.depth, plainBox.height]).toEqual([openTray.width, openTray.depth, openTray.height]);
    expect(selectBuilder(plainBox).builder).toBe('storage-box');
    expect(selectBuilder(openTray).builder).toBe('storage-organiser');
    // Both builders could make either tray; each design keeps its own bytes.
    expect(stl(generateContainer(module, plainBox))).toEqual(stl(generateGeometry(module, 'storage-box', toBox(plainBox))));
    expect(stl(generateContainer(module, openTray))).toEqual(stl(generateGeometry(module, 'storage-organiser', toOrganiser(openTray))));
  });

  it('falls back to the other proven builder only when it builds the same solid', () => {
    const roundedOpenTray: ContainerParameters = { ...fromOrganiser(organiser({ layout: { ...DEFAULT_ORGANISER.layout, rows: 1, columns: 1 } })), shape: { outline: 'rounded', cornerRadius: 8, polygonSides: 6 } };
    expect(selectBuilder(roundedOpenTray).builder).toBe('storage-box');
    const gridFromBox: ContainerParameters = { ...fromBox(box({ width: 180, depth: 120, height: 35, cornerRadius: 30 })), compartments: { ...DEFAULT_ORGANISER.layout, heightMode: 'tray' } };
    const selection = selectBuilder(gridFromBox);
    expect(selection.builder).toBe('storage-organiser');
    expect(stl(generateContainer(module, gridFromBox))).toEqual(stl(generateGeometry(module, 'storage-organiser', toOrganiser(gridFromBox, { geometryOnly: true }))));
    const steppedBox: ContainerParameters = { ...fromBox(box({ width: 180, depth: 120, height: 35 })), sideHeights: { front: 35, back: 20, left: 35, right: 35 } };
    expect(selectBuilder(steppedBox).builder).toBe('storage-organiser');
    expect(generateContainer(module, steppedBox).bounds.max[2]).toBeCloseTo(35, 9);
  });

  it.each([
    ['a rounded box with compartments', { ...fromBox(box({ outline: 'rounded' })), compartments: { ...DEFAULT_ORGANISER.layout } }],
    ['a polygon box with compartments', { ...fromBox(box({ outline: 'polygon' })), compartments: { ...DEFAULT_ORGANISER.layout } }],
    ['a labelled organiser', { ...fromOrganiser(organiser()), label: { text: 'BITS', mode: 'raised', size: 10, depth: 0.8 } }],
    ['a polygon box with unequal side heights', { ...fromBox(box({ outline: 'polygon' })), sideHeights: { front: 50, back: 40, left: 50, right: 50 } }],
    ['an engraved box with stepped sides', { ...fromBox(box({ label: 'A', labelMode: 'engraved' })), sideHeights: { front: 50, back: 40, left: 50, right: 50 } }],
  ] as [string, ContainerParameters][])('reports %s as needing the future composed builder', (_, design) => {
    const selection = selectBuilder(design);
    expect(selection.builder).toBeNull();
    expect(selection.builder === null && selection.reasons).toHaveLength(2);
    expect(() => generateContainer(module, design)).toThrow(/not supported yet/);
  });
});

describe('byte-identical STL through the container path', () => {
  it.each(boxFixtures.map((fixture) => [fixture.file, fixture]))('builds box fixture %s with identical bytes', async (_, fixture) => {
    const expected = await readFile(new URL(`../validation/stl/${fixture.file}`, import.meta.url));
    expect(stl(generateContainer(module, fromBox(fixture.parameters as BoxParameters)))).toEqual(expected);
  });

  it.each(organiserFixtures.map((fixture) => [fixture.file, fixture]))('builds organiser fixture %s with identical bytes', async (_, fixture) => {
    const expected = await readFile(new URL(`../validation/organiser-stl/${fixture.file}`, import.meta.url));
    expect(stl(generateContainer(module, fromOrganiser(fixture.parameters as OrganiserParameters)))).toEqual(expected);
  });

  it('matches the legacy generators, including their validation errors, for seeded random designs', () => {
    let built = 0;
    for (let seed = 1; seed <= 60; seed++) {
      for (const [id, legacy, unified] of [
        ['storage-box', randomBox(seed), fromBox(randomBox(seed))],
        ['storage-organiser', randomOrganiser(seed), fromOrganiser(randomOrganiser(seed))],
      ] as const) {
        let expected: Buffer | string;
        try { expected = stl(generateGeometry(module, id, legacy)); built++; } catch (error) { expected = (error as Error).message; }
        let actual: Buffer | string;
        try { actual = stl(generateContainer(module, unified)); } catch (error) { actual = (error as Error).message; }
        expect(actual).toEqual(expected);
      }
    }
    expect(built).toBeGreaterThan(10);
  });
});
