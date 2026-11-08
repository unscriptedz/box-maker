import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { initManifold, type ManifoldModule } from '../src/geometry/manifold';
import { DEFAULT_NAME_ORGANISER, type NameOrganiserParameters, type PlateOutline } from '../src/generators/name-organiser/parameters';
import { plateOutline } from '../src/generators/name-organiser/plate-outline';
import { plateHeight, trayHeight, trayLength } from '../src/generators/name-organiser/layout';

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
const signedArea = (polygon: readonly (readonly number[])[]) => polygon.reduce((sum, [x, y], i) => { const [nx, ny] = polygon[(i + 1) % polygon.length]; return sum + x * ny - nx * y; }, 0) / 2;
const plaque = (overrides: Partial<NameOrganiserParameters>): NameOrganiserParameters => ({ ...DEFAULT_NAME_ORGANISER, ...overrides });

describe('plate outline', () => {
  const modes: PlateOutline[] = ['follow', 'rounded'];
  for (const plateOutlineMode of modes) {
    it.each(['archivo-black', 'sniglet', 'titan-one'] as const)(`${plateOutlineMode}: one solid piece with a straight bottom around every letter (%s)`, (font) => {
      for (const name of ['CHLOE', 'I I', 'MIA', 'ÉVA', 'JO']) withOwn((own) => {
        const p = plaque({ font, name, plateOutline: plateOutlineMode });
        const { outline, letters, width, height } = plateOutline(module, p, own);
        expect(outline.decompose().map((piece) => { own(piece); return piece; }), name).toHaveLength(1);
        expect(outline.toPolygons().every((polygon) => signedArea(polygon) > 0), `${name}: no holes`).toBe(true);
        expect(outline.bounds().min[1], name).toBeCloseTo(0, 6);
        expect(width, name).toBeCloseTo(outline.bounds().max[0] - outline.bounds().min[0], 6);
        expect(height, name).toBeCloseTo(outline.bounds().max[1], 6);
        expect(outline.bounds().min[0] + outline.bounds().max[0], `${name}: centred`).toBeCloseTo(0, 3);
        // Every letter keeps (almost) the full border inside the plate edge.
        const inset = own(outline.offset(-(p.plateBorder - 0.5), 'Round', 2, 48));
        expect(own(letters.subtract(inset)).area(), name).toBeLessThan(1e-6);
        // The lowest point of any letter sits exactly one border above the plate bottom.
        // Within 0.1 µm: the 0.01 mm pinch closing nudges curve points imperceptibly.
        expect(letters.bounds().min[1], name).toBeCloseTo(p.plateBorder, 4);
      });
    }, 60_000);
  }

  // Owner decision 2026-11-08: by default the plate is exactly the box front.
  it.each(modes)('%s: matching the plate gives exactly the box-front rectangle', (plateOutlineMode) => withOwn((own) => {
    for (const overrides of [{}, { name: 'MELANIE', font: 'titan-one' as const }, { name: 'JO', font: 'titan-one' as const, letterLift: 3 }, { endMargin: 6 }]) {
      const p = plaque({ ...overrides, plateOutline: plateOutlineMode });
      const label = JSON.stringify(overrides);
      const { outline, letters, height } = plateOutline(module, p, own);
      const W = trayLength(p), rim = trayHeight(p) - p.letterLift;
      expect(height, label).toBeCloseTo(rim, 6);
      expect(outline.area(), label).toBeCloseTo(W * rim, 3);
      const front = own(new module.CrossSection([[[-W / 2, 0], [W / 2, 0], [W / 2, rim], [-W / 2, rim]]], 'Positive'));
      expect(own(front.subtract(outline)).area(), label).toBeLessThan(1e-6);
      expect(own(outline.subtract(front)).area(), label).toBeLessThan(1e-6);
      // A full border above the letters' real top.
      expect(rim - letters.bounds().max[1], label).toBeGreaterThanOrEqual(p.plateBorder - 1e-3);
    }
  }));

  it('rounded rectangle on a short custom box is the full box width with rounded top corners above the rim', () => withOwn((own) => {
    const p = plaque({ plateOutline: 'rounded', trayHeightMode: 'custom', trayHeight: 25 });
    const { outline, letters } = plateOutline(module, p, own);
    const b = p.plateBorder, w = trayLength(p), h = letters.bounds().max[1] + b;
    expect(outline.bounds().max[1]).toBeCloseTo(h, 6);
    expect(Math.abs(outline.area() / (w * h - (4 - Math.PI) / 2 * b * b) - 1)).toBeLessThan(0.002);
  }));

  it('makes the plate exactly as wide as the box, bottom on the desk', () => {
    const p = DEFAULT_NAME_ORGANISER;
    const r = withOwn((own) => {
      const { outline, width } = plateOutline(module, p, own);
      return { width, min: outline.bounds().min, max: outline.bounds().max, polygons: outline.toPolygons().length };
    });
    expect(r.width).toBeCloseTo(trayLength(p), 3);
    expect(r.min[0]).toBeCloseTo(-trayLength(p) / 2, 3);
    expect(r.max[0]).toBeCloseTo(trayLength(p) / 2, 3);
    expect(r.min[1]).toBeCloseTo(0, 6);
    expect(r.polygons).toBe(1);
  });

  it('rises above a short custom rim only over the letters', () => {
    const p = plaque({ trayHeightMode: 'custom', trayHeight: 30 });
    const r = withOwn((own) => ({ h: plateOutline(module, p, own).height }));
    expect(r.h).toBeGreaterThan(trayHeight(p) - p.letterLift);
    expect(r.h).toBeCloseTo(plateHeight(p), 2);
  });

  // Review Important 1: the plate's sides reach the rim with square corners, so
  // no strip of the box front shows beside the plate's top corners.
  it.each(['follow', 'rounded'] as const)('%s: covers the whole box front up to a custom rim, square to the corners', (plateOutlineMode) => withOwn((own) => {
    for (const name of ['A', 'JO', 'MELANIE'])
      for (const endMargin of [0, 5])
        for (const trayHeight of [12, 30]) {
          const p = plaque({ name, plateOutline: plateOutlineMode, letterLift: 3, endMargin, trayHeightMode: 'custom', trayHeight });
          const label = `${name} margin ${endMargin} height ${trayHeight}`;
          const { outline } = plateOutline(module, p, own);
          const W = trayLength(p), rim = trayHeight - p.letterLift;
          const front = own(new module.CrossSection([[[-W / 2, 0], [W / 2, 0], [W / 2, rim], [-W / 2, rim]]], 'Positive'));
          expect(own(front.subtract(outline)).area(), label).toBeLessThan(1e-6);
          expect(outline.bounds().max[1], label).toBeGreaterThan(rim);
          expect(outline.toPolygons(), label).toHaveLength(1);
        }
  }));

  it('is just the rectangle up to the rim when the rim is above the letters', () => withOwn((own) => {
    const p = plaque({ trayHeightMode: 'custom', trayHeight: 80 });
    const { outline, height, width } = plateOutline(module, p, own);
    const b = p.plateBorder;
    expect(height).toBeCloseTo(80, 6);
    expect(width).toBeCloseTo(trayLength(p), 6);
    // Square top corners: exactly the box front.
    expect(outline.area()).toBeCloseTo(width * 80, 3);
    expect(b).toBeGreaterThan(0);
  }));

  it('fills the gap between widely spaced letters', () => withOwn((own) => {
    const { outline } = plateOutline(module, plaque({ name: 'I    I', letterSpacing: 30 }), own);
    expect(outline.decompose().map((piece) => own(piece))).toHaveLength(1);
  }));
});
