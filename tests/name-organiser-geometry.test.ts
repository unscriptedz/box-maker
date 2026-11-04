import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { initManifold, type ManifoldModule } from '../src/geometry/manifold';
import { encodeBinaryStl } from '../src/geometry/stl';
import { generateGeometry } from '../src/generators';
import { renderName } from '../src/geometry/name-text';
import { FONT_IDS } from '../src/fonts';
import { DEFAULT_NAME_ORGANISER, type NameOrganiserParameters } from '../src/generators/name-organiser/parameters';
import { toTray, trayLength } from '../src/generators/name-organiser/layout';
import { buildNameOrganiserSolids } from '../src/generators/name-organiser/generate';
import { inspectStl } from './helpers/inspect-stl';

let module: ManifoldModule;
beforeAll(async () => {
  module = await initManifold({ wasmBinary: await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url)) });
}, 20_000);

const build = (overrides: Partial<NameOrganiserParameters> = {}) => generateGeometry(module, 'name-organiser', { ...DEFAULT_NAME_ORGANISER, ...overrides });

describe('name organiser CAD', () => {
  it('builds a tray with pockets and face-down letters as two closed parts', () => {
    const mesh = build();
    expect(mesh.parts!.map((part) => [part.id, part.label, part.filename])).toEqual([['tray', 'tray', 'tray'], ['letters', 'letters', 'letters']]);
    const [tray, letters] = mesh.parts!;
    expect(inspectStl(encodeBinaryStl(tray.mesh)).volume).toBeCloseTo(tray.mesh.volume, 1);
    const flat = inspectStl(encodeBinaryStl(letters.mesh), { components: 5 });
    expect(flat.volume).toBeCloseTo(letters.mesh.volume, 1);
    expect(letters.mesh.bounds.min[2]).toBeCloseTo(0, 5);
    expect(letters.mesh.bounds.max[2]).toBeCloseTo(20, 5);
    expect(letters.mesh.bounds.max[1] - letters.mesh.bounds.min[1]).toBeCloseTo(60, 4);
    expect(letters.mesh.bounds.max[1] + letters.mesh.bounds.min[1]).toBeCloseTo(0, 4);
    const plain = generateGeometry(module, 'storage-organiser', toTray(DEFAULT_NAME_ORGANISER));
    expect(tray.mesh.volume).toBeLessThan(plain.volume);
    expect(plain.volume - tray.mesh.volume).toBeLessThan(renderName('Chloe', 'archivo-black', 60, 2)!.width * 60 * 1 * 1.2);
    expect(tray.mesh.bounds).toEqual(plain.bounds);
    expect(mesh.triangleCount).toBe(tray.previewTriangles + letters.previewTriangles);
    expect(mesh.bounds.min[1]).toBeCloseTo(-40 - 19, 5);
    expect(mesh.bounds.max[1]).toBeCloseTo(40, 5);
    expect(mesh.bounds.min[2]).toBeCloseTo(0, 5);
    expect(mesh.volume).toBeCloseTo(tray.mesh.volume + letters.mesh.volume, 6);
  });

  it('keeps letters clear of the tray by the pocket clearance', () => {
    const allocated: { delete(): void }[] = [];
    const own = <T extends { delete(): void }>(value: T): T => { allocated.push(value); return value; };
    try {
      const { tray, letters } = buildNameOrganiserSolids(module, DEFAULT_NAME_ORGANISER, own);
      expect(own(tray.intersect(letters)).volume()).toBeCloseTo(0, 6);
      const tight = buildNameOrganiserSolids(module, { ...DEFAULT_NAME_ORGANISER, pocketClearance: 0 }, own).tray;
      expect(tight.volume()).toBeGreaterThan(tray.volume());
      expect(own(tight.intersect(letters)).volume()).toBeCloseTo(0, 6);
      // Letters reach pocketDepth into the tray's front face.
      expect(letters.boundingBox().max[1]).toBeCloseTo(-40 + 1, 6);
    } finally { for (const value of allocated.reverse()) value.delete(); }
  });

  it('island count follows the name and merged letters', () => {
    expect(inspectStl(encodeBinaryStl(build({ name: 'io', font: 'sniglet' }).parts![1].mesh), { components: 3 }).components).toBe(3);
    expect(inspectStl(encodeBinaryStl(build({ name: 'HH', letterSpacing: -15 }).parts![1].mesh), { components: 1 }).components).toBe(1);
  });

  it.each(FONT_IDS)('builds every font with lowercase, dots and descenders (%s)', (font) => {
    const mesh = build({ font, name: 'Jiggly pj', letterHeight: 50, trayHeight: 50 });
    expect(mesh.parts).toHaveLength(2);
    expect(inspectStl(encodeBinaryStl(mesh.parts![0].mesh)).volume).toBeGreaterThan(0);
  });

  // Regression: pockets grazing the tray's underside, rim or fitted ends left
  // slivers that collapsed at Float32 STL precision.
  it.each(FONT_IDS)('builds closed trays when letters touch the tray faces (%s)', (font) => {
    for (const name of ['Jiggly pj', 'Chloe', 'Melanie', 'Noah', 'Olivia', 'Wyatt'])
      for (const [letterHeight, trayHeight] of [[40, 40], [60, 60], [83.7, 83.7], [60, 67]])
        for (const pocketClearance of [0, 0.15])
          for (const endMargin of [0, 1]) {
            const label = `${name} ${letterHeight}/${trayHeight} clearance ${pocketClearance} margin ${endMargin}`;
            let mesh;
            try { mesh = build({ font, name, letterHeight, trayHeight, pocketClearance, endMargin }); }
            catch (error) { throw new Error(`${label}: ${(error as Error).message}`); }
            expect(inspectStl(encodeBinaryStl(mesh.parts![0].mesh)).volume, label).toBeGreaterThan(0);
          }
  }, 120_000);

  it('rejects floating marks and unsupported characters through the worker contract', () => {
    expect(() => build({ name: 'i', trayHeight: 20 })).toThrow(/above the tray/);
    expect(() => build({ name: '★' })).toThrow(/does not contain/);
    expect(() => build({ name: '  ' })).toThrow(/at least one letter/);
    expect(() => build({ lengthMode: 'custom', trayLength: 60 })).toThrow(/beyond the tray ends/);
  });

  it('builds without pockets and with custom lengths', () => {
    const noPockets = build({ pocketDepth: 0 });
    expect(noPockets.parts![0].mesh.volume).toBeCloseTo(generateGeometry(module, 'storage-organiser', toTray({ ...DEFAULT_NAME_ORGANISER, pocketDepth: 0 })).volume, 6);
    expect(noPockets.bounds.min[1]).toBeCloseTo(-60, 5);
    expect(build({ lengthMode: 'custom', trayLength: 300 }).parts![0].mesh.bounds.max[0]).toBeCloseTo(150, 5);
    expect(build({ lengthMode: 'custom', trayLength: trayLength(DEFAULT_NAME_ORGANISER) - 10 }).parts).toHaveLength(2);
  });
});
