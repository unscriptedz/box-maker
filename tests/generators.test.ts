import { nameOrganiserGenerator } from '../src/generators/name-organiser/definition';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { generators, generateGeometry, getGenerator } from '../src/generators';
import { storageBoxGenerator } from '../src/generators/storage-box/definition';
import { storageOrganiserGenerator } from '../src/generators/storage-organiser/definition';
import { boxGenerator } from '../src/generators/box/definition';
import { initManifold, type ManifoldModule } from '../src/geometry/manifold';
import { encodeBinaryStl } from '../src/geometry/stl';
import fixtures from '../validation/stl/manifest.json';
import nameFixtures from '../validation/name-organiser-stl/manifest.json';

describe('headless generator dispatch and preserved printable geometry', () => {
  let module: ManifoldModule;
  beforeAll(async () => {
    module = await initManifold({ wasmBinary: await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url)) });
  }, 20_000);

  it('registers the implemented box, organiser, name organiser and one box maker and creates independent defaults', () => {
    expect(generators.map(({ id }) => id)).toEqual(['storage-box', 'storage-organiser', 'name-organiser', 'box']);
    expect(getGenerator('box')).toBe(boxGenerator);
    expect(getGenerator('name-organiser')).toBe(nameOrganiserGenerator);
    expect(getGenerator('storage-organiser')).toBe(storageOrganiserGenerator);
    expect(getGenerator('storage-box')).toBe(storageBoxGenerator);
    const first = storageBoxGenerator.createDefaultParameters();
    const second = storageBoxGenerator.createDefaultParameters();
    expect(first).not.toBe(second);
    first.width = 200;
    expect(second.width).toBe(120);
    expect(storageBoxGenerator.createDefaultParameters().width).toBe(120);
  });

  it.each([undefined, null, '', 'sign', 'constructor', '__proto__', 1, {}, ['storage-box']])('rejects unsupported generator IDs without falling back to a box: %j', (id) => {
    expect(() => getGenerator(id)).toThrow(/unsupported design generator/i);
    expect(() => generateGeometry(module, id, storageBoxGenerator.createDefaultParameters())).toThrow(/unsupported design generator/i);
  });

  it('validates the selected module schema and geometry before returning a mesh', () => {
    expect(() => generateGeometry(module, 'storage-box', { radius: 10 })).toThrow(/required|unsupported/);
    expect(() => generateGeometry(module, 'storage-box', { ...storageBoxGenerator.createDefaultParameters(), wallThickness: 100 })).toThrow(/wall thickness|interior/i);
  });

  // These files and hashes predate this refactor. Do not regenerate expectations
  // here: equal bytes prove that the new dispatch preserves the old CAD result.
  // Two files per name organiser case: the pocketed tray and the face-down letters.
  it.each(nameFixtures)('regenerates name organiser fixture $file byte-identically', async (fixture) => {
    const mesh = generateGeometry(module, 'name-organiser', fixture.parameters);
    const part = mesh.parts!.find(({ id }) => id === fixture.part)!;
    const actual = new Uint8Array(encodeBinaryStl(part.mesh));
    expect(actual).toEqual(new Uint8Array(await readFile(new URL(`../validation/name-organiser-stl/${fixture.file}`, import.meta.url))));
    expect(createHash('sha256').update(actual).digest('hex')).toBe(fixture.sha256);
    expect(part.mesh.triangleCount).toBe(fixture.triangles);
  });

  it.each(fixtures)('exports byte-identical millimetre STL for existing fixture $file', async (fixture) => {
    const mesh = generateGeometry(module, 'storage-box', fixture.parameters);
    const actual = new Uint8Array(encodeBinaryStl(mesh));
    const expected = await readFile(new URL(`../validation/stl/${fixture.file}`, import.meta.url));
    expect(actual).toEqual(new Uint8Array(expected));
    expect(createHash('sha256').update(actual).digest('hex')).toBe(fixture.sha256);
    expect(actual.byteLength).toBe(fixture.bytes);
    expect(mesh.triangleCount).toBe(fixture.triangles);
    expect(mesh.volume).toBe(fixture.volumeMm3);
    expect(mesh.bounds.max.map((value, axis) => value - mesh.bounds.min[axis])).toEqual(fixture.sizeMm);
  });
});
