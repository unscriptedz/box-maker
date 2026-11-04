import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { initManifold, type ManifoldModule } from '../src/geometry/manifold';
import { DEFAULT_NAME_ORGANISER, type NameOrganiserParameters, type PlateOutline } from '../src/generators/name-organiser/parameters';
import { plateOutline } from '../src/generators/name-organiser/plate-outline';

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
  const modes: PlateOutline[] = ['follow', 'cloud', 'rounded'];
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

  it('cloud adds at least eight evenly spaced bumps beyond the follow outline', () => withOwn((own) => {
    const follow = plateOutline(module, plaque({ plateOutline: 'follow' }), own);
    const cloud = plateOutline(module, plaque({ plateOutline: 'cloud' }), own);
    expect(cloud.bumps.length).toBeGreaterThanOrEqual(8);
    expect(cloud.outline.area()).toBeGreaterThan(follow.outline.area());
    const gaps = cloud.bumps.map((a, i) => Math.hypot(a[0] - cloud.bumps[(i + 1) % cloud.bumps.length][0], a[1] - cloud.bumps[(i + 1) % cloud.bumps.length][1]));
    expect(Math.min(...gaps)).toBeGreaterThan(0.75 * 1.5 * 14 * 0.9);
    expect(follow.bumps).toEqual([]);
  }));

  it('rounded rectangle matches its exact area', () => withOwn((own) => {
    const p = plaque({ plateOutline: 'rounded' });
    const { outline, letters } = plateOutline(module, p, own);
    const box = letters.bounds(), b = p.plateBorder;
    const w = box.max[0] - box.min[0] + 2 * b, h = box.max[1] - box.min[1] + 2 * b;
    expect(outline.area()).toBeCloseTo(w * h - (4 - Math.PI) * b * b, -1);
    expect(Math.abs(outline.area() / (w * h - (4 - Math.PI) * b * b) - 1)).toBeLessThan(0.01);
  }));

  it('fills the gap between widely spaced letters', () => withOwn((own) => {
    const { outline } = plateOutline(module, plaque({ name: 'I    I', letterSpacing: 30 }), own);
    expect(outline.decompose().map((piece) => own(piece))).toHaveLength(1);
  }));
});
