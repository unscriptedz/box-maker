import { readFile } from 'node:fs/promises';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { initManifold, type ManifoldModule } from '../src/geometry/manifold';
import { encodeBinaryStl } from '../src/geometry/stl';
import { generateGeometry } from '../src/generators';
import { buildTrayWithWalls } from '../src/generators/storage-organiser/generate';
import { DEFAULT_ORGANISER, storageOrganiserDescriptor, type OrganiserParameters } from '../src/generators/storage-organiser/parameters';
import { compartmentSpans, dividerBounds, dividerPositions, editOrganiserNumber, effectiveDividerHeight, equaliseCompartments, gridMeasurements, moveDivider, resolveGrid, validateOrganiser } from '../src/generators/storage-organiser/layout';
import { parseOrganiserParameters, parseStoredOrganiser } from '../src/generators/storage-organiser/schema';
import { storageOrganiserFiles, storageOrganiserStorage } from '../src/generators/storage-organiser/persistence';
import { inspectStl } from './helpers/inspect-stl';
import { storageOrganiserStudioModule } from '../src/generators/storage-organiser/studio';
import { organiserSurfaces } from '../src/generators/storage-organiser/viewport-editing';
import { validateTray } from '../src/generators/storage-organiser/layout';

let module: ManifoldModule;
beforeAll(async () => {
  module = await initManifold({ wasmBinary: await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url)) });
}, 20_000);

const parameters = (rows = 2, columns = 3, dividerHeight = 25): OrganiserParameters => ({
  ...DEFAULT_ORGANISER, layout: { ...DEFAULT_ORGANISER.layout, rows, columns, dividerHeight },
});

function expectedVolume(p: OrganiserParameters) {
  const l = p.length - 2 * p.wallThickness, w = p.width - 2 * p.wallThickness;
  const { rows: r, columns: c, dividerThickness: t, dividerHeight: h } = p.layout;
  return p.length * p.width * p.height - l * w * (p.height - p.floorThickness)
    + ((c - 1) * t * w + (r - 1) * t * l - (c - 1) * (r - 1) * t * t) * h;
}

describe('equal organiser layout and independent wall coordinates', () => {
  it.each([[1, 1], [2, 2], [3, 4], [1, 4], [4, 1], [20, 20]])('resolves %i × %i into equal clear spaces including material', (rows, columns) => {
    const p = parameters(rows, columns);
    const m = gridMeasurements(p);
    expect(m.clearLength * columns + (columns - 1) * p.layout.dividerThickness + 2 * p.wallThickness).toBeCloseTo(p.length, 10);
    expect(m.clearWidth * rows + (rows - 1) * p.layout.dividerThickness + 2 * p.wallThickness).toBeCloseTo(p.width, 10);
    const walls = resolveGrid(p);
    expect(walls).toHaveLength(rows + columns - 2);
    expect(new Set(walls.map(({ id }) => id)).size).toBe(walls.length);
    const taller = resolveGrid({ ...p, layout: { ...p.layout, dividerHeight: 30 } });
    expect(taller.map(({ start, end }) => [start, end])).toEqual(walls.map(({ start, end }) => [start, end]));
    expect(taller.every((wall) => wall.heightAboveFloor === 30)).toBe(true);
  });

  it('returns independent nested defaults', () => {
    const a = storageOrganiserDescriptor.createDefaultParameters(), b = storageOrganiserDescriptor.createDefaultParameters();
    a.layout.rows = 8;
    expect(b.layout.rows).toBe(2);
  });

  it('ignores rim height of unused dividers in a 1 × 1 tray', () => {
    const p = { ...parameters(1, 1, 400), height: 5 };
    expect(validateOrganiser(p)).toEqual([]);
    expect(resolveGrid(p)).toEqual([]);
  });

  it.each([
    { length: 0 }, { width: Infinity }, { floorThickness: 35 }, { wallThickness: 60 },
    { layout: { ...DEFAULT_ORGANISER.layout, rows: 0 } },
    { layout: { ...DEFAULT_ORGANISER.layout, columns: 2.5 } },
    { layout: { ...DEFAULT_ORGANISER.layout, rows: 21 } },
    { layout: { ...DEFAULT_ORGANISER.layout, dividerThickness: 100 } },
    { layout: { ...DEFAULT_ORGANISER.layout, dividerHeight: 33 } },
    { layout: { ...DEFAULT_ORGANISER.layout, dividerHeight: NaN } },
  ])('rejects impossible layouts %j before construction', (overrides) => {
    const p = { ...parameters(), ...overrides };
    expect(validateOrganiser(p).length).toBeGreaterThan(0);
    expect(() => resolveGrid(p)).toThrow();
    expect(() => generateGeometry(module, 'storage-organiser', p)).toThrow();
  });
});

describe('real organiser CAD and serialized STL', () => {
  const cases = [parameters(1, 1), parameters(2, 2), parameters(3, 4), parameters(), parameters(1, 4), parameters(4, 1),
    parameters(3, 4, 0.6), parameters(3, 4, 12.3456789), parameters(3, 4, 32.6), parameters(20, 20),
    { ...parameters(3, 4, 13.7654321), length: 183.456789, width: 117.123456, height: 37.55555, wallThickness: 1.23456, floorThickness: 2.34567 },
    { ...parameters(2, 2, 0.6), length: 10, width: 10, height: 5, wallThickness: 0.6, floorThickness: 0.6, layout: { ...parameters(2, 2, 0.6).layout, dividerThickness: 0.6 } },
  ];
  it.each(cases)('exports connected watertight geometry for $layout.rows × $layout.columns, height $layout.dividerHeight', (p) => {
    const mesh = generateGeometry(module, 'storage-organiser', p);
    // CrossSection uses a finite-precision polygon grid before extrusion.
    // Require sub-millimetre-cubed agreement, far tighter than STL precision.
    expect(Math.abs(mesh.volume - expectedVolume(p))).toBeLessThan(0.001);
    const metrics = inspectStl(encodeBinaryStl(mesh));
    [p.length, p.width, p.height].forEach((size, axis) => expect(metrics.size[axis]).toBeCloseTo(size, 4));
    expect(Math.abs(metrics.volume - expectedVolume(p))).toBeLessThan(Math.max(0.05, mesh.volume * 1e-5));
    const solid = module.Manifold.ofMesh(new module.Mesh({ numProp: 3, vertProperties: mesh.positions, triVerts: mesh.indices }));
    try {
      expect(solid.status()).toBe('NoError');
      const parts = solid.decompose();
      try { expect(parts).toHaveLength(1); } finally { parts.forEach((part) => part.delete()); }
      const floor = solid.slice(p.floorThickness / 2);
      try { expect(Math.abs(floor.area() - p.length * p.width)).toBeLessThan(Math.max(0.005, p.length * p.width * 1e-5)); } finally { floor.delete(); }
      if (p.layout.dividerHeight < p.height - p.floorThickness - 0.1) {
        const aboveDividers = solid.slice(p.floorThickness + p.layout.dividerHeight + 0.05);
        try {
          // This solid was reconstructed from the serialized Float32 mesh.
          const ringArea = p.length * p.width - (p.length - 2 * p.wallThickness) * (p.width - 2 * p.wallThickness);
          expect(Math.abs(aboveDividers.area() - ringArea)).toBeLessThan(Math.max(0.005, ringArea * 1e-5));
        } finally { aboveDividers.delete(); }
      }
    } finally { solid.delete(); }
  });

  it('supports partial walls and distinct physical heights through the same internal builder', () => {
    const mesh = buildTrayWithWalls(module, parameters(), [
      { id: 'a', start: { x: 20, y: 20 }, end: { x: 60, y: 20 }, thickness: 2, heightAboveFloor: 10 },
      { id: 'b', start: { x: 60, y: 20 }, end: { x: 60, y: 65 }, thickness: 2, heightAboveFloor: 20 },
    ]);
    inspectStl(encodeBinaryStl(mesh));
    expect(mesh.volume).toBeGreaterThan(expectedVolume(parameters(1, 1)));
  });

  it.each([
    { start: { x: 1, y: 1 }, end: { x: 2, y: 2 } },
    { start: { x: -1, y: 20 }, end: { x: 20, y: 20 } },
    { start: { x: 20, y: 20 }, end: { x: 20, y: 20 } },
    { heightAboveFloor: 40 }, { heightAboveFloor: Infinity }, { thickness: 0.1 },
  ])('validates resolved wall input independently of grid %j', (overrides) => {
    expect(() => buildTrayWithWalls(module, parameters(), [{ id: 'a', start: { x: 0, y: 20 }, end: { x: 20, y: 20 }, thickness: 2, heightAboveFloor: 10, ...overrides }])).toThrow();
  });

  it.each(cases)('round-trips JSON with identical parameters and STL ($layout.rows × $layout.columns)', (p) => {
    const file = storageOrganiserFiles.encode({ name: 'Precision organiser', parameters: p });
    const decoded = storageOrganiserFiles.decode(file);
    expect(decoded.parameters).toEqual(p);
    expect(storageOrganiserFiles.encode(decoded)).toBe(file);
    expect(new Uint8Array(encodeBinaryStl(generateGeometry(module, 'storage-organiser', decoded.parameters))))
      .toEqual(new Uint8Array(encodeBinaryStl(generateGeometry(module, 'storage-organiser', p))));
  });

  it('exports sampled non-round dimensions and mixed grid counts without precision collapse', () => {
    let seed = 1987;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
    for (let i = 0; i < 80; i++) {
      const p = {
        ...parameters(1 + i % 8, 1 + Math.floor(i / 8)),
        length: 80 + random() * 400, width: 80 + random() * 400,
        wallThickness: 0.6 + random() * 3, floorThickness: 0.6 + random() * 4,
        height: 20 + random() * 70,
      };
      p.layout = { ...p.layout, dividerThickness: 0.6 + random() * 2, dividerHeight: 0.6 + (p.height - p.floorThickness - 0.6) * random() };
      const mesh = generateGeometry(module, 'storage-organiser', p);
      const exported = inspectStl(encodeBinaryStl(mesh));
      expect(Math.abs(exported.volume - expectedVolume(p))).toBeLessThan(Math.max(0.05, mesh.volume * 1e-5));
    }
  }, 20_000);
});

describe('direct divider arrangement and linked height', () => {
  it('moves walls independently in the floor plane without changing their physical height', () => {
    const p = parameters(3, 4);
    const moved = moveDivider(moveDivider(p, 'column', 0, 30.123456), 'row', 0, 25.654321);
    expect(resolveGrid(moved).find(({ id }) => id === 'column-1')!.start.x).toBe(30.123456);
    expect(resolveGrid(moved).find(({ id }) => id === 'row-1')!.start.y).toBe(25.654321);
    expect(resolveGrid(moved).every(({ heightAboveFloor }) => heightAboveFloor === 25)).toBe(true);
    expect(compartmentSpans(moved, 'column')[0].size).toBeCloseTo(29.223456, 6);
    expect(p.layout.columnPositions).toBeUndefined();
    const mesh = generateGeometry(module, 'storage-organiser', moved);
    inspectStl(encodeBinaryStl(mesh));
    expect(Math.abs(mesh.volume - expectedVolume(p))).toBeLessThan(.001);
    const json = storageOrganiserFiles.encode({ name: 'Arranged', parameters: moved });
    const decoded = storageOrganiserFiles.decode(json);
    expect(decoded.parameters).toEqual(moved);
    expect(new Uint8Array(encodeBinaryStl(generateGeometry(module, 'storage-organiser', decoded.parameters)))).toEqual(new Uint8Array(encodeBinaryStl(mesh)));
  });

  it('clamps walls at neighbours and tray edges and validates malformed arrangements', () => {
    const p = parameters(3, 4);
    for (const axis of ['column', 'row'] as const) {
      for (let i = 0; i < dividerPositions(p, axis).length; i++) {
        for (const position of [-1000, 1000]) {
          const moved = moveDivider(p, axis, i, position);
          const bounds = dividerBounds(p, axis, i);
          expect(dividerPositions(moved, axis)[i]).toBe(position < 0 ? bounds.min : bounds.max);
          expect(validateOrganiser(moved)).toEqual([]);
          inspectStl(encodeBinaryStl(generateGeometry(module, 'storage-organiser', moved)));
        }
      }
    }
    for (const positions of [[20], [20, 19, 80], [0, 50, 90], [20, NaN, 90]]) {
      const invalid = { ...p, layout: { ...p.layout, columnPositions: positions } };
      expect(() => generateGeometry(module, 'storage-organiser', invalid)).toThrow();
    }
  });

  it('rescales planar positions on footprint resize and resets just the changed count axis', () => {
    const p = moveDivider(moveDivider(parameters(), 'column', 0, 40), 'row', 0, 45);
    const resized = editOrganiserNumber(p, 'length', 355.2);
    expect(resized.layout.columnPositions![0]).toBeCloseTo(80, 8);
    expect(resized.layout.rowPositions).toEqual(p.layout.rowPositions);
    const moreRows = editOrganiserNumber(p, 'rows', 3);
    expect(moreRows.layout.rowPositions).toBeUndefined();
    expect(moreRows.layout.columnPositions).toEqual(p.layout.columnPositions);
    expect(equaliseCompartments(p)).toEqual(parameters());
  });

  it('matches the rim for new designs, retains old custom heights and round-trips both policies', () => {
    const fresh = storageOrganiserDescriptor.createDefaultParameters();
    expect(effectiveDividerHeight(fresh)).toBeCloseTo(32.6, 8);
    for (const height of [10, 50, 73.456789]) {
      const p = editOrganiserNumber(editOrganiserNumber(fresh, 'height', height), 'floorThickness', 1.23456);
      const decoded = storageOrganiserFiles.decode(storageOrganiserFiles.encode({ name: 'Follows rim', parameters: p })).parameters;
      expect(effectiveDividerHeight(decoded)).toBeCloseTo(height - 1.23456, 8);
      expect(resolveGrid(decoded).every(({ heightAboveFloor }) => heightAboveFloor === height - 1.23456)).toBe(true);
      inspectStl(encodeBinaryStl(generateGeometry(module, 'storage-organiser', decoded)));
    }
    const legacy = storageOrganiserFiles.decode(storageOrganiserFiles.encode({ name: 'Original', parameters: parameters() })).parameters;
    expect(legacy.layout.heightMode).toBeUndefined();
    expect(effectiveDividerHeight(editOrganiserNumber(legacy, 'height', 50))).toBe(25);
  });

  it('rejects accessor-based, sparse and extra position fields without invoking getters', () => {
    const getter = vi.fn(() => 20);
    const positions = [20, 60];
    Object.defineProperty(positions, '0', { get: getter });
    expect(() => parseOrganiserParameters({ ...parameters(), layout: { ...parameters().layout, columnPositions: positions } })).toThrow();
    expect(getter).not.toHaveBeenCalled();
    expect(() => parseOrganiserParameters({ ...parameters(), layout: { ...parameters().layout, columnPositions: Array(2) } })).toThrow();
  });
});

describe('strict organiser schema and isolated persistence', () => {
  afterEach(() => vi.unstubAllGlobals());
  it.each([
    {}, { ...parameters(), unexpected: 1 }, { ...parameters(), length: '180' },
    { ...parameters(), layout: { ...parameters().layout, kind: 'custom' } },
    { ...parameters(), layout: { ...parameters().layout, rows: 1.5 } },
    { ...parameters(), layout: { ...parameters().layout, walls: [] } },
  ])('rejects unsupported parameter schemas %j', (p) => {
    expect(() => parseOrganiserParameters(p)).toThrow();
    expect(parseStoredOrganiser(p)).toBeNull();
  });

  it('rejects accessors without calling them', () => {
    const getter = vi.fn(() => 20);
    const p = { ...parameters() };
    Object.defineProperty(p, 'length', { enumerable: true, get: getter });
    expect(() => parseOrganiserParameters(p)).toThrow();
    expect(getter).not.toHaveBeenCalled();
  });

  it('uses a distinct file format and rejects versions or units it cannot interpret', () => {
    const file = JSON.parse(storageOrganiserFiles.encode({ name: 'Tray', parameters: parameters() }));
    expect(file).toMatchObject({ format: 'formbox-organiser', version: 1, units: 'mm' });
    for (const override of [{ format: 'formbox-design' }, { version: 2 }, { units: 'in' }]) {
      expect(() => storageOrganiserFiles.decode(JSON.stringify({ ...file, ...override }))).toThrow();
    }
  });

  it('saves and loads nested grid data without touching legacy box keys', () => {
    const data = new Map([['formbox.designs.v1', 'legacy-library'], ['formbox.draft.v1', 'legacy-draft']]);
    vi.stubGlobal('localStorage', { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value) });
    const p = parameters(3, 4, 12.3456789);
    storageOrganiserStorage.saveDesign({ name: 'Parts', id: 'one', parameters: p, updatedAt: '2026-10-23T00:00:00Z' });
    storageOrganiserStorage.saveDraft({ name: 'Parts', id: 'one', parameters: p });
    expect(storageOrganiserStorage.loadDesigns()[0].parameters).toEqual(p);
    expect(storageOrganiserStorage.loadDraft()?.parameters).toEqual(p);
    expect(data.get('formbox.designs.v1')).toBe('legacy-library');
    expect(data.get('formbox.draft.v1')).toBe('legacy-draft');
  });
});

describe('displayed organiser measurements', () => {
  // 43.7 − 2.4 is 41.300000000000004 in binary floating point; 43.7 + 1.1 is
  // 44.800000000000004, as produced by a 0.1 mm-snapped 3D side-height drag.
  const matched: OrganiserParameters = { ...parameters(), height: 43.7, layout: { ...DEFAULT_ORGANISER.layout, heightMode: 'tray' } };
  const stepped: OrganiserParameters = { ...matched, height: 43.7 + 1.1, sideHeights: { front: 43.7 + 1.1, back: 43.7, left: 43.7, right: 43.7 } };
  const row = (p: OrganiserParameters, label: string) => storageOrganiserStudioModule.summaryRows(p).find((entry) => entry.label === label)!.value;

  it('formats the computed matched divider height as 41.3 mm while CAD keeps the exact value', () => {
    expect(effectiveDividerHeight(matched)).toBe(43.7 - 2.4);
    expect(effectiveDividerHeight(matched)).not.toBe(41.3);
    expect(row(matched, 'Dividers')).toBe('1.8 mm thick · 41.3 mm above floor · follows tray height');
    expect(resolveGrid(matched).every(({ heightAboveFloor }) => heightAboveFloor === 43.7 - 2.4)).toBe(true);
  });

  it('formats side heights, dimensions, 3D guidance and validation limits without changing stored values', () => {
    expect(row(stepped, 'Side heights')).toBe('front: 44.8 mm · back: 43.7 mm · left: 43.7 mm · right: 43.7 mm');
    expect(row(stepped, 'Outside length × width × height')).toBe('180 × 120 × 44.8 mm');
    expect(organiserSurfaces(stepped).find(({ id }) => id === 'side-front')!.actions!.find(({ id }) => id === 'equal-height')!.guidance).toBe("Set all four outer sides to this side's height (44.8 mm).");
    expect(validateTray({ ...stepped, floorThickness: 5.1, sideHeights: { ...stepped.sideHeights!, back: 5 } })).toContain('back side height must be between 5.7 and 500 mm.');
    const decoded = storageOrganiserFiles.decode(storageOrganiserFiles.encode({ name: 'Precise', parameters: stepped }));
    expect(decoded.parameters.sideHeights!.front).toBe(43.7 + 1.1);
    expect(decoded.parameters.height).toBe(43.7 + 1.1);
  });

  it('keeps exact user-entered precision available beyond the 0.001 mm display', () => {
    const precise: OrganiserParameters = { ...parameters(), length: 183.456789 };
    expect(row(precise, 'Outside length × width × height')).toBe('183.457 × 120 × 35 mm');
    expect(storageOrganiserFiles.decode(storageOrganiserFiles.encode({ name: 'Precise', parameters: precise })).parameters.length).toBe(183.456789);
  });
});
