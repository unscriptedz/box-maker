import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { initManifold, type ManifoldModule } from '../src/geometry/manifold';
import { encodeBinaryStl } from '../src/geometry/stl';
import { extractMesh } from '../src/geometry/mesh';
import { DEFAULT_NAME_ORGANISER, type NameOrganiserParameters } from '../src/generators/name-organiser/parameters';
import { boxSolid, roundedBackFootprint } from '../src/generators/name-organiser/box';
import { effectiveCornerRadius, plateHeight, plateWidth, toTray, trayHeight, trayLength, validateNameOrganiser } from '../src/generators/name-organiser/layout';
import { plateOutline } from '../src/generators/name-organiser/plate-outline';
import { buildTrayWithWalls } from '../src/generators/storage-organiser/generate';
import { formatMm, resolveGrid } from '../src/generators/storage-organiser/layout';
import { inspectStl } from './helpers/inspect-stl';
import { FLAT_PLAQUE } from './helpers/name-organiser';

let module: ManifoldModule;
beforeAll(async () => {
  module = await initManifold({ wasmBinary: await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url)) });
}, 20_000);

type Own = <T extends { delete(): void }>(value: T) => T;
function withOwn<T>(run: (own: Own) => T): T {
  const allocated: { delete(): void }[] = [];
  const own: Own = (value) => { allocated.push(value); return value; };
  try { return run(own); } finally { for (const value of allocated.reverse()) value.delete(); }
}
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const plaque = (overrides: Partial<NameOrganiserParameters> = {}): NameOrganiserParameters => ({ ...FLAT_PLAQUE, boxShape: 'rounded', ...overrides });

describe('plaque box size', () => {
  it('makes the plate exactly the box front by default, rising above a lower custom rim over the letters', () => withOwn((own) => {
    for (const plateOutlineMode of ['follow', 'rounded'] as const) {
      const p = plaque({ plateOutline: plateOutlineMode });
      const real = plateOutline(module, p, own);
      expect(plateWidth(p), plateOutlineMode).toBe(trayLength(p));
      expect(real.width, plateOutlineMode).toBeCloseTo(trayLength(p), 3);
      // By default the plate top is the rim.
      expect(plateHeight(p), plateOutlineMode).toBeCloseTo(real.height, 6);
      expect(plateHeight(p), plateOutlineMode).toBeCloseTo(trayHeight(p) - p.letterLift, 9);
      // A lower custom rim: the plate height is exact, the letters' top plus one border.
      const low = { ...p, trayHeightMode: 'custom' as const, trayHeight: 30 };
      expect(plateHeight(low), plateOutlineMode).toBeCloseTo(plateOutline(module, low, own).height, 2);
      expect(plateHeight(low), plateOutlineMode).toBeGreaterThan(trayHeight(low) - low.letterLift);
      expect(trayHeight({ ...p, trayHeightMode: 'custom' })).toBe(p.trayHeight);
      expect(toTray(p).height).toBeCloseTo(trayHeight(p), 9);
    }
  }));

  it('validates plaque boxes and plates', () => {
    expect(validateNameOrganiser(plaque())).toEqual([]);
    const short = plaque({ lengthMode: 'custom', trayLength: 100 });
    expect(validateNameOrganiser(short)[0]).toBe(`The box must be at least ${formatMm(plateWidth(plaque()))} mm long to fit the name and border.`);
    expect(validateNameOrganiser(plaque({ lengthMode: 'custom', trayLength: plateWidth(plaque()) }))).toEqual([]);
    expect(validateNameOrganiser(plaque({ plateBorder: 2, plateEdgeRadius: 1.5 }))).toContain('Plate border must be at least 2.5 mm so the rounded edge leaves 1 mm around the letters.');
    expect(validateNameOrganiser(plaque({ plateThickness: 1.6, plateEdgeRadius: 1 }))).toContain('Plate thickness must be at least 2 mm so the chamfer and rounded edge leave a solid plate.');
    // The plate stands on the letter lift; a custom rim must stand above its bottom border.
    expect(validateNameOrganiser(plaque({ trayHeightMode: 'custom', trayHeight: 6, letterLift: 1 }))).toContain("The box must be at least 7 mm tall so the plate's bottom border glues to the box front.");
    expect(validateNameOrganiser(plaque({ trayHeightMode: 'custom', trayHeight: 6 }))).toEqual([]);
    // Block-only rules do not apply to plaques.
    expect(validateNameOrganiser(plaque({ letterDepth: 2, pocketDepth: 5, wallThickness: 3 }))).toEqual([]);
  });
});

describe('box solid', () => {
  it('keeps the square plaque box identical to the organiser tray', () => withOwn((own) => {
    const p = plaque({ boxShape: 'square' });
    const bytes = encodeBinaryStl(extractMesh(boxSolid(module, p, own)));
    expect(new Uint8Array(bytes)).toEqual(new Uint8Array(encodeBinaryStl(buildTrayWithWalls(module, toTray(p), resolveGrid(toTray(p))))));
  }));

  it('builds a closed rounded box with the right size and volume', () => withOwn((own) => {
    const p = plaque({ layout: { ...DEFAULT_NAME_ORGANISER.layout, rows: 1, columns: 1 } });
    const box = boxSolid(module, p, own);
    const L = trayLength(p), D = p.trayDepth, H = trayHeight(p), w = p.wallThickness, f = p.floorThickness;
    const stl = inspectStl(encodeBinaryStl(extractMesh(box)));
    expect(stl.size[0]).toBeCloseTo(L, 3);
    expect(stl.size[1]).toBeCloseTo(D, 3);
    expect(stl.size[2]).toBeCloseTo(H, 3);
    // Square front corners, two rounded back corners.
    const area = (length: number, depth: number, radius: number) => length * depth - 2 * (1 - Math.PI / 4) * radius * radius;
    const r = p.cornerRadius;
    const expected = area(L, D, r) * H - area(L - 2 * w, D - 2 * w, Math.max(0.5, r - w)) * (H - f);
    expect(Math.abs(box.volume() / expected - 1)).toBeLessThan(0.005);
  }));

  it('clips dividers to the rounded inside without poking through the walls', () => withOwn((own) => {
    for (const layout of [{ rows: 1, columns: 3 }, { rows: 2, columns: 4 }]) {
      const p = plaque({ layout: { ...DEFAULT_NAME_ORGANISER.layout, ...layout } });
      const open = boxSolid(module, plaque({ layout: { ...DEFAULT_NAME_ORGANISER.layout, rows: 1, columns: 1 } }), own);
      const box = boxSolid(module, p, own);
      expect(box.volume()).toBeGreaterThan(open.volume());
      const stl = inspectStl(encodeBinaryStl(extractMesh(box)));
      expect(stl.size[0], JSON.stringify(layout)).toBeCloseTo(trayLength(p), 3);
      expect(stl.size[1], JSON.stringify(layout)).toBeCloseTo(p.trayDepth, 3);
    }
  }));

  it('has square front corners and rounded back corners', () => {
    const fp = withOwn((own) => roundedBackFootprint(module, 200, 80, 15, own).toPolygons()[0]);
    expect(fp.some(([x, y]) => near(x, -100) && near(y, -40))).toBe(true); // front-left corner present
    expect(fp.some(([x, y]) => near(x, 100) && near(y, -40))).toBe(true); // front-right corner present
    expect(fp.some(([x, y]) => near(x, -100) && near(y, 40))).toBe(false); // back-left corner cut
    expect(fp.some(([x, y]) => near(x, 100) && near(y, 40))).toBe(false); // back-right corner cut
    expect(fp.some(([x, y]) => near(x, -85) && near(y, 40))).toBe(true); // back arc meets the back edge at the radius
  });

  it.each([[1, 3], [2, 4], [1, 6]])('builds a single-piece box with %i×%i spaces', (rows, columns) => {
    const p = { ...DEFAULT_NAME_ORGANISER, layout: { ...DEFAULT_NAME_ORGANISER.layout, rows, columns } };
    inspectStl(encodeBinaryStl(withOwn((own) => extractMesh(boxSolid(module, p, own)))));
  });

  it('fuses many dividers into the back corner arcs as one piece', () => withOwn((own) => {
    // Review focus 5: walls that meet the rounded back corners.
    for (const cornerRadius of [1, 3.5, 15, 37]) {
      const p = plaque({ cornerRadius, layout: { ...DEFAULT_NAME_ORGANISER.layout, rows: 4, columns: 10, dividerThickness: 1.2 } });
      const stl = inspectStl(encodeBinaryStl(extractMesh(boxSolid(module, p, own))));
      expect(stl.size[0], String(cornerRadius)).toBeCloseTo(trayLength(p), 3);
      expect(stl.size[1], String(cornerRadius)).toBeCloseTo(p.trayDepth, 3);
    }
  }));

  it('treats the corner radius as a maximum, shrunk to fit the box', () => {
    // min(80, length) / 2 - 3 = 37 mm for the default box.
    expect(effectiveCornerRadius(plaque())).toBe(15);
    expect(effectiveCornerRadius(plaque({ cornerRadius: 60 }))).toBe(37);
    expect(validateNameOrganiser(plaque({ cornerRadius: 60 }))).toEqual([]);
    const short = plaque({ name: 'I', lengthMode: 'custom', trayLength: 30 });
    expect(effectiveCornerRadius(short)).toBe(12);
    // Too tight to round: square corners.
    expect(effectiveCornerRadius(plaque({ trayDepth: 10, wallThickness: 4.6 }))).toBe(0);
    // Square boxes and block letters have no rounded corners.
    expect(effectiveCornerRadius(plaque({ boxShape: 'square' }))).toBe(0);
    expect(effectiveCornerRadius(plaque({ frontStyle: 'block' }))).toBe(0);
    expect(validateNameOrganiser(plaque({ cornerRadius: 61 }))).toContain('Corner radius must be between 1 and 60 mm.');
  });

  it('builds the square box when the corners shrink below the smallest arc', () => withOwn((own) => {
    const p = plaque({ trayDepth: 10, wallThickness: 4.6, layout: { ...DEFAULT_NAME_ORGANISER.layout, columns: 1 } });
    const bytes = encodeBinaryStl(extractMesh(boxSolid(module, p, own)));
    expect(new Uint8Array(bytes)).toEqual(new Uint8Array(encodeBinaryStl(buildTrayWithWalls(module, toTray(p), resolveGrid(toTray(p))))));
  }));

  it('accepts a rounded box shorter than it is deep', () => {
    const p = plaque({ name: 'A', lengthMode: 'custom', trayLength: 70 });
    expect(trayLength(p)).toBeLessThan(p.trayDepth);
    expect(validateNameOrganiser(p)).toEqual([]);
  });
});
