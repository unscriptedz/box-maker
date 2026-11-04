import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { initManifold, type ManifoldModule } from '../src/geometry/manifold';
import { encodeBinaryStl } from '../src/geometry/stl';
import { extractMesh } from '../src/geometry/mesh';
import { DEFAULT_NAME_ORGANISER, type NameOrganiserParameters } from '../src/generators/name-organiser/parameters';
import { boxSolid, stadium } from '../src/generators/name-organiser/box';
import { plateHeight, plateWidth, toTray, trayHeight, trayLength, validateNameOrganiser } from '../src/generators/name-organiser/layout';
import { plateOutline } from '../src/generators/name-organiser/plate-outline';
import { buildTrayWithWalls } from '../src/generators/storage-organiser/generate';
import { resolveGrid } from '../src/generators/storage-organiser/layout';
import { inspectStl } from './helpers/inspect-stl';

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
// These tests exercise rounded and square boxes; the cloud box has its own tests.
const plaque = (overrides: Partial<NameOrganiserParameters> = {}): NameOrganiserParameters => ({ ...DEFAULT_NAME_ORGANISER, boxShape: 'rounded', rimCloud: { back: false, left: false, right: false }, ...overrides });

describe('plaque box size', () => {
  it('fits the box to the plate and matches its height to the plate top', () => withOwn((own) => {
    for (const plateOutlineMode of ['follow', 'cloud', 'rounded'] as const) {
      const p = plaque({ plateOutline: plateOutlineMode });
      const real = plateOutline(module, p, own);
      // The formula is the plate's largest possible size: the box always covers it.
      expect(plateWidth(p), plateOutlineMode).toBeGreaterThanOrEqual(real.width - 1e-6);
      expect(plateWidth(p) - real.width, plateOutlineMode).toBeLessThan(p.bumpSize + 1);
      expect(plateHeight(p), plateOutlineMode).toBeGreaterThanOrEqual(real.height - 1e-6);
      expect(plateHeight(p) - real.height, plateOutlineMode).toBeLessThan(p.bumpSize + 1);
      expect(trayLength(p)).toBeCloseTo(plateWidth(p), 9);
      expect(trayLength({ ...p, endMargin: 4 })).toBeCloseTo(plateWidth(p) + 8, 9);
      expect(trayHeight(p)).toBeCloseTo(p.letterLift + plateHeight(p), 9);
      expect(trayHeight({ ...p, trayHeightMode: 'custom' })).toBe(p.trayHeight);
      expect(toTray(p).height).toBeCloseTo(trayHeight(p), 9);
    }
    expect(plateWidth(plaque({ plateOutline: 'rounded' }))).toBeCloseTo(plateOutline(module, plaque({ plateOutline: 'rounded' }), own).width, 4);
  }));

  it('validates plaque boxes and plates', () => {
    expect(validateNameOrganiser(plaque())).toEqual([]);
    expect(validateNameOrganiser(plaque({ lengthMode: 'custom', trayLength: 70 }))).toContain('A rounded box must be at least as long as it is deep. Lengthen the box or reduce its depth.');
    expect(validateNameOrganiser(plaque({ lengthMode: 'custom', trayLength: 100 }))[0]).toContain('The plate is wider than the box.');
    expect(validateNameOrganiser(plaque({ plateBorder: 2, plateEdgeRadius: 1.5 }))).toContain('Plate border must be at least 2.5 mm so the rounded edge leaves 1 mm around the letters.');
    expect(validateNameOrganiser(plaque({ plateThickness: 1.6, plateEdgeRadius: 1 }))).toContain('Plate thickness must be at least 2 mm so the chamfer and rounded edge leave a solid plate.');
    expect(validateNameOrganiser(plaque({ trayHeightMode: 'custom', trayHeight: 6 }))).toContain('The plate has nothing to glue to. Make the box taller or longer.');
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
    const stadium = (length: number, radius: number) => (length - 2 * radius) * 2 * radius + Math.PI * radius * radius;
    const expected = stadium(L, D / 2) * H - stadium(L - 2 * w, D / 2 - w) * (H - f);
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

  it('builds a round box when length equals depth, but a plate cannot glue to it', () => withOwn((own) => {
    const p = plaque({ lengthMode: 'custom', trayLength: 80, name: 'AB', letterHeight: 20, layout: { ...DEFAULT_NAME_ORGANISER.layout, columns: 1 } });
    // A circle has no flat front for the plate.
    expect(validateNameOrganiser(p)).toEqual(['The plate has nothing to glue to. Make the box taller or longer.']);
    expect(inspectStl(encodeBinaryStl(extractMesh(boxSolid(module, p, own)))).size[0]).toBeCloseTo(80, 3);
  }));
});

describe('cloud rims', () => {
  const r = 5;
  const sides = (back: boolean, left: boolean, right: boolean) => ({ back, left, right });
  const slice = (box: { slice(z: number): { bounds(): { min: number[]; max: number[] }; area(): number } }, z: number) => box.slice(z);

  it('adds nothing when no side is chosen', () => withOwn((own) => {
    for (const boxShape of ['rounded', 'square'] as const) {
      const plain = boxSolid(module, plaque({ boxShape }), own);
      const p = plaque({ boxShape, rimCloud: sides(false, false, false) });
      expect(new Uint8Array(encodeBinaryStl(extractMesh(boxSolid(module, p, own))))).toEqual(new Uint8Array(encodeBinaryStl(extractMesh(plain))));
    }
  }));

  it.each(['rounded', 'square'] as const)('raises only the chosen sides by three quarters of a bump (%s box)', (boxShape) => withOwn((own) => {
    const L = trayLength(plaque({ boxShape })), D = DEFAULT_NAME_ORGANISER.trayDepth, w = DEFAULT_NAME_ORGANISER.wallThickness;
    const H = trayHeight(plaque({ boxShape }));
    const reach = boxShape === 'rounded' ? L / 2 - D / 2 : L / 2;
    for (const [rimCloud, check] of [
      [sides(true, false, false), (b: { min: number[]; max: number[] }) => { expect(b.min[1]).toBeGreaterThan(D / 2 - w - 0.15); expect(b.min[0] + b.max[0]).toBeCloseTo(0, 3); }],
      [sides(false, true, false), (b: { min: number[]; max: number[] }) => { expect(b.max[0]).toBeLessThan(-reach + r + 1e-6); expect(b.min[1] + b.max[1]).toBeCloseTo(0, 3); }],
      [sides(false, false, true), (b: { min: number[]; max: number[] }) => { expect(b.min[0]).toBeGreaterThan(reach - r - 1e-6); }],
    ] as const) {
      const p = plaque({ boxShape, rimCloud, rimBumpSize: r });
      const box = boxSolid(module, p, own);
      expect(box.boundingBox().max[2], JSON.stringify(rimCloud)).toBeCloseTo(H + 0.75 * r, 3);
      const section = own(slice(box, H + 0.4 * r) as never) as unknown as { bounds(): { min: number[]; max: number[] } };
      check(section.bounds());
      const stl = inspectStl(encodeBinaryStl(extractMesh(box)));
      expect(stl.volume).toBeGreaterThan(0);
    }
  }));

  it('keeps bumps inside the wall thickness, never over the compartments or the front', () => withOwn((own) => {
    for (const boxShape of ['rounded', 'square'] as const) {
      const p = plaque({ boxShape, rimCloud: sides(true, true, true), rimBumpSize: r });
      const box = boxSolid(module, p, own);
      const H = trayHeight(p), L = trayLength(p), D = p.trayDepth, w = p.wallThickness;
      const section = own(box.slice(H + 0.05));
      // Nothing above the rim sits more than a wall thickness inside the outline.
      const outer = boxShape === 'rounded' ? stadium(module, L, D, own) : own(new module.CrossSection([[[-L / 2, -D / 2], [L / 2, -D / 2], [L / 2, D / 2], [-L / 2, D / 2]]], 'Positive'));
      const inside = own(outer.offset(-(w + 0.01), 'Round', 2, 96));
      expect(own(section.intersect(inside)).area(), boxShape).toBeLessThan(1e-6);
      // The front wall stays plain between the corners.
      const front = own(new module.CrossSection([[[-L / 2 + D / 2 + r, -D / 2], [L / 2 - D / 2 - r, -D / 2], [L / 2 - D / 2 - r, -D / 2 + w], [-L / 2 + D / 2 + r, -D / 2 + w]]], 'Positive'));
      expect(own(section.intersect(front)).area(), boxShape).toBeLessThan(1e-6);
    }
  }));

  it('rejects rim bumps taller than the walls', () => {
    expect(validateNameOrganiser(plaque({ rimCloud: sides(true, false, false), rimBumpSize: 20, trayHeightMode: 'custom', trayHeight: 18 }))).toContain('Rim bumps must be at most 15 mm for this box height.');
  });
});

describe('cloud rim regressions', () => {
  // Found by a random sweep: rounded boxes whose dividers end where the rim bumps are trimmed.
  it.each([
    { trayDepth: 80, trayHeight: 39.7, wallThickness: 4.2, floorThickness: 3, columns: 5, trayLength: 163.05, rimBumpSize: 10.2, rimCloud: { back: false, left: false, right: true }, trayHeightMode: 'plate' as const },
    { trayDepth: 95.5, trayHeight: 75.9, wallThickness: 3, floorThickness: 2, columns: 4, trayLength: 183.96, rimBumpSize: 8.9, rimCloud: { back: true, left: true, right: false }, trayHeightMode: 'custom' as const },
    { trayDepth: 120, trayHeight: 37, wallThickness: 3, floorThickness: 2, columns: 4, trayLength: 203.67, rimBumpSize: 4.6, rimCloud: { back: true, left: true, right: true }, trayHeightMode: 'custom' as const },
    { trayDepth: 95.5, trayHeight: 46.1, wallThickness: 1.6, floorThickness: 2, columns: 5, trayLength: 172.18, rimBumpSize: 8.1, rimCloud: { back: false, left: true, right: true }, trayHeightMode: 'custom' as const },
  ])('builds a clean rounded box with dividers and rims %#', ({ columns, ...rest }) => withOwn((own) => {
    const p = plaque({ ...rest, name: 'AVA', letterHeight: 20, lengthMode: 'custom', boxShape: 'rounded', layout: { ...DEFAULT_NAME_ORGANISER.layout, rows: 1, columns } });
    expect(validateNameOrganiser(p)).toEqual([]);
    expect(inspectStl(encodeBinaryStl(extractMesh(boxSolid(module, p, own)))).volume).toBeGreaterThan(0);
  }));
});

describe('rim bump limits', () => {
  it('rejects rim bumps smaller than 3 mm', () => {
    expect(validateNameOrganiser(plaque({ rimCloud: { back: false, left: true, right: true }, rimBumpSize: 2.1 }))).toContain('Rim bump size must be between 3 and 20 mm.');
  });
});
