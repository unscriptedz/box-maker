import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { initManifold, type ManifoldModule } from '../src/geometry/manifold';
import { encodeBinaryStl } from '../src/geometry/stl';
import { extractMesh } from '../src/geometry/mesh';
import { DEFAULT_NAME_ORGANISER, type NameOrganiserParameters } from '../src/generators/name-organiser/parameters';
import { plateOutline } from '../src/generators/name-organiser/plate-outline';
import { plateSolids } from '../src/generators/name-organiser/plate';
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
const plaque = (overrides: Partial<NameOrganiserParameters> = {}): NameOrganiserParameters => ({ ...DEFAULT_NAME_ORGANISER, ...overrides });

describe('one-piece plate with raised letters', () => {
  it('stacks a 2.4 mm plate and 1.2 mm letters that print flat as one closed piece', () => withOwn((own) => {
    const p = plaque();
    const { slab, letters } = plateSolids(module, p, own);
    expect(slab.boundingBox().min[2]).toBe(0);
    expect(slab.boundingBox().max[2]).toBeCloseTo(2.4, 9);
    expect(letters.boundingBox().max[2]).toBeCloseTo(3.6, 9);
    expect(letters.boundingBox().min[2]).toBeLessThanOrEqual(2.4);
    const piece = own(slab.add(letters));
    const stl = inspectStl(encodeBinaryStl(extractMesh(piece)));
    expect(stl.components).toBe(1);
    expect(stl.size[2]).toBeCloseTo(3.6, 4);
  }));

  it('chamfers the bottom edge by 0.4 mm and rounds the top edge', () => withOwn((own) => {
    const p = plaque();
    const { outline } = plateOutline(module, p, own);
    const { slab } = plateSolids(module, p, own);
    const area = (section: { area(): number }) => section.area();
    // The first layer is inset by the full chamfer, so it cannot flare.
    expect(area(own(slab.slice(0.05)))).toBeCloseTo(area(own(outline.offset(-0.4, 'Round', 2, 48))), 0);
    // Between the chamfer and the rounding the plate is the full outline.
    expect(area(own(slab.slice(1)))).toBeCloseTo(area(outline), 0);
    // The last layer is inset by the full edge radius.
    expect(area(own(slab.slice(2.35)))).toBeCloseTo(area(own(outline.offset(-p.plateEdgeRadius, 'Round', 2, 48))), 0);
    expect(area(own(slab.slice(2.35)))).toBeLessThan(area(own(slab.slice(1.5))));
  }));

  it('bevels the letter tops when the relief allows it', () => withOwn((own) => {
    const p = plaque();
    const { letters: outlines } = plateOutline(module, p, own);
    const top = (overrides: Partial<NameOrganiserParameters>) => {
      const { letters } = plateSolids(module, plaque(overrides), own);
      return own(letters.slice(letters.boundingBox().max[2] - 0.05)).area();
    };
    expect(top({ letterRelief: 1.2 })).toBeCloseTo(own(outlines.offset(-0.4, 'Round', 2, 48)).area(), 0);
    expect(top({ letterRelief: 0.6 })).toBeCloseTo(outlines.area(), 0);
  }));

  it('builds without edge rounding and with thick plates', () => withOwn((own) => {
    for (const overrides of [{ plateEdgeRadius: 0 }, { plateThickness: 6, plateEdgeRadius: 3 }, { plateOutline: 'cloud' as const }, { plateOutline: 'rounded' as const }]) {
      const { slab, letters } = plateSolids(module, plaque(overrides), own);
      const stl = inspectStl(encodeBinaryStl(extractMesh(own(slab.add(letters)))));
      expect(stl.components, JSON.stringify(overrides)).toBe(1);
    }
  }));
});
