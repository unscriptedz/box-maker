import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { initManifold, type ManifoldModule } from '../src/geometry/manifold';
import { encodeBinaryStl } from '../src/geometry/stl';
import { extractMesh } from '../src/geometry/mesh';
import { DEFAULT_NAME_ORGANISER, type NameOrganiserParameters } from '../src/generators/name-organiser/parameters';
import { boxSolid } from '../src/generators/name-organiser/box';
import { plateHeight, plateWidth, trayHeight, trayLength, validateNameOrganiser } from '../src/generators/name-organiser/layout';
import { plateOutline } from '../src/generators/name-organiser/plate-outline';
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
const cloud = (overrides: Partial<NameOrganiserParameters> = {}): NameOrganiserParameters => ({ ...DEFAULT_NAME_ORGANISER, ...overrides });

describe('cloud box', () => {
  it('is the default plaque box and always fits the plate', () => {
    expect(DEFAULT_NAME_ORGANISER.boxShape).toBe('cloud');
    const p = cloud();
    expect(trayLength(p)).toBeCloseTo(plateWidth(p), 9);
    // Custom length and end margin do not apply: the box follows the plate.
    expect(trayLength(cloud({ lengthMode: 'custom', trayLength: 400, endMargin: 9 }))).toBeCloseTo(plateWidth(p), 9);
    expect(trayHeight(cloud({ trayHeightMode: 'custom', trayHeight: 90 }))).toBeCloseTo(p.letterLift + plateHeight(p), 9);
    expect(validateNameOrganiser(p)).toEqual([]);
  });

  it('never makes the cloud plate wider than the formula', () => withOwn((own) => {
    for (const font of ['archivo-black', 'titan-one', 'sniglet'] as const) for (const name of ['CHLOE', 'MIA', 'ÉVA']) {
      const p = cloud({ font, name, plateOutline: 'cloud' });
      const width = plateOutline(module, p, own).width;
      expect(width, `${font} ${name}`).toBeLessThanOrEqual(plateWidth(p) + 1e-6);
      // A slanted end letter (A) can leave the widest point near the bottom, below the bumps.
      expect(plateWidth(p) - width, `${font} ${name}`).toBeLessThan(2 * p.bumpSize);
    }
  }));

  it('follows the plate silhouette from the front and stays within its footprint', () => withOwn((own) => {
    for (const plateOutlineMode of ['follow', 'cloud', 'rounded'] as const) {
      const p = cloud({ plateOutline: plateOutlineMode });
      const box = boxSolid(module, p, own);
      const plate = plateOutline(module, p, own);
      const stl = inspectStl(encodeBinaryStl(extractMesh(box)));
      // The box is 0.5 mm shorter than the plate at each end, so their edges never graze.
      // End bumps stop 0.3 mm short of the stadium tips.
      expect(stl.size[0], plateOutlineMode).toBeLessThanOrEqual(plate.width - 1 + 1e-3);
      expect(stl.size[0], plateOutlineMode).toBeGreaterThan(plate.width - 1 - 0.7);
      // The straight front reaches the full depth; back bumps stop 0.3 mm short of it.
      expect(stl.size[1], plateOutlineMode).toBeGreaterThan(p.trayDepth - 0.31);
      expect(stl.size[1], plateOutlineMode).toBeLessThanOrEqual(p.trayDepth + 1e-3);
      expect(stl.size[2], plateOutlineMode).toBeCloseTo(p.letterLift + plate.height, 3);
      // Seen from the front, nothing of the box shows outside the plate (above the lift).
      const front = own(box.project());
      expect(front).toBeDefined();
      const sideView = own(own(box.rotate([-90, 0, 0])).project());
      const plateAtLift = own(plate.outline.translate([0, p.letterLift]));
      const above = own(new module.CrossSection([[[-500, p.letterLift + 0.01], [500, p.letterLift + 0.01], [500, 500], [-500, 500]]], 'Positive'));
      expect(own(own(sideView.intersect(above)).subtract(own(plateAtLift.offset(0.01, 'Round', 2, 48)))).area(), plateOutlineMode).toBeLessThan(0.5);
    }
  }));

  it('puts cloud bumps only on the chosen sides of the footprint, keeping a straight front', () => withOwn((own) => {
    const plain = boxSolid(module, cloud({ rimCloud: { back: false, left: false, right: false } }), own);
    const bumpy = boxSolid(module, cloud(), own);
    // Bumps are carved inside the stadium, so the footprint shrinks.
    expect(own(bumpy.slice(0.5)).area()).toBeLessThan(own(plain.slice(0.5)).area());
    const footprint = own(bumpy.slice(1));
    const D = DEFAULT_NAME_ORGANISER.trayDepth;
    // The straight front: a band just behind the front face is solid across the middle.
    const band = own(new module.CrossSection([[[-40, -D / 2 + 0.1], [40, -D / 2 + 0.1], [40, -D / 2 + 0.5], [-40, -D / 2 + 0.5]]], 'Positive'));
    expect(own(footprint.intersect(band)).area()).toBeCloseTo(band.area(), 3);
  }));

  it('builds a closed box with dividers clipped to the cloud', () => withOwn((own) => {
    for (const layout of [{ rows: 1, columns: 3 }, { rows: 2, columns: 4 }]) {
      const p = cloud({ layout: { ...DEFAULT_NAME_ORGANISER.layout, ...layout } });
      expect(inspectStl(encodeBinaryStl(extractMesh(boxSolid(module, p, own)))).volume, JSON.stringify(layout)).toBeGreaterThan(0);
    }
  }));

  it('rejects rim bumps larger than a quarter of the depth', () => {
    expect(validateNameOrganiser(cloud({ trayDepth: 60, rimBumpSize: 16 }))).toContain('Cloud side bumps must be at most 15 mm for a box 60 mm deep.');
  });
});
