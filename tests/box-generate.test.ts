import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { initManifold, type ManifoldModule } from '../src/geometry/manifold';
import { encodeBinaryStl } from '../src/geometry/stl';
import type { GeometryMesh } from '../src/geometry/types';
import { generateGeometry } from '../src/generators';
import boxFixtures from '../validation/stl/manifest.json';
import organiserFixtures from '../validation/organiser-stl/manifest.json';
import nameFixtures from '../validation/name-organiser-stl/manifest.json';
import { nameOrganiserGenerator } from '../src/generators/name-organiser/definition';
import { parseNameOrganiserParameters } from '../src/generators/name-organiser/schema';
import { DEFAULT_PARAMETERS, type BoxParameters } from '../src/generators/storage-box/parameters';
import type { OrganiserParameters } from '../src/generators/storage-organiser/parameters';
import { boxGenerator } from '../src/generators/box/definition';
import { boxBuilder, validateBox } from '../src/generators/box/generate';
import { fromNameOrganiser, fromOrganiser, fromStorageBox } from '../src/generators/box/convert';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { gridToSpaces, LEAF, splitSpace } from '../src/generators/box/spaces';
import { inspectStl } from './helpers/inspect-stl';
import { randomBox, randomOrganiser } from './helpers/legacy-random';

let module: ManifoldModule;
beforeAll(async () => { module = await initManifold({ wasmBinary: await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url)) }); }, 20_000);
const sha = (mesh: GeometryMesh) => createHash('sha256').update(Buffer.from(encodeBinaryStl(mesh))).digest('hex');
const nameCases = [...new Map(nameFixtures.map(({ parameters }) => [JSON.stringify(parameters), parameters])).values()];
const rounded = { ...DEFAULT_BOX, shape: { ...DEFAULT_BOX.shape, outline: 'rounded' as const, cornerRadius: 20 } };
const named = fromNameOrganiser(parseNameOrganiserParameters(nameCases[0]));
const stepped = (height: number) => ({ front: 20, back: height, left: height, right: height });

describe('Box generator', () => {
  it('builds every Storage Box fixture byte-identically through the Box model', () => {
    for (const f of boxFixtures) expect(sha(boxGenerator.generate(module, fromStorageBox(f.parameters as BoxParameters))), f.file).toBe(f.sha256);
  });
  it('builds every Storage Organiser fixture byte-identically through the Box model', () => {
    for (const f of organiserFixtures) expect(sha(boxGenerator.generate(module, fromOrganiser(f.parameters as OrganiserParameters))), f.file).toBe(f.sha256);
  });
  it('builds name organiser parts byte-identically to the name organiser generator', () => {
    for (const p of nameCases) {
      const direct = nameOrganiserGenerator.generate(module, p);
      const viaBox = boxGenerator.generate(module, fromNameOrganiser(parseNameOrganiserParameters(p)));
      expect(viaBox.parts!.map((part) => sha(part.mesh))).toEqual(direct.parts!.map((part) => sha(part.mesh)));
    }
  }, 120_000);
  it('builds seeded random Storage Box and Organiser designs byte-identically, including their errors', () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (const [id, p, box] of [['storage-box', randomBox(seed), fromStorageBox(randomBox(seed))], ['storage-organiser', randomOrganiser(seed), fromOrganiser(randomOrganiser(seed))]] as const) {
        let expected: string, actual: string;
        try { expected = sha(generateGeometry(module, id, p)); } catch (error) { expected = String(error); }
        try { actual = sha(boxGenerator.generate(module, box)); } catch (error) { actual = String(error); }
        expect(actual.startsWith('Error') ? 'error' : actual, `${id} ${seed}`).toBe(expected.startsWith('Error') ? 'error' : expected);
      }
    }
  }, 180_000);
  it('builds the default box as one printable piece', () => {
    inspectStl(encodeBinaryStl(boxGenerator.generate(module, DEFAULT_BOX)));
  });
  it('builds a rounded box with compartments as one closed piece, walls clipped at the corners', () => {
    expect(boxBuilder(rounded)).toBe('rounded-tray');
    const mesh = boxGenerator.generate(module, rounded);
    inspectStl(encodeBinaryStl(mesh));
    expect(mesh.bounds.max[0] - mesh.bounds.min[0]).toBeCloseTo(180, 4);
    expect(mesh.volume).toBeLessThan(boxGenerator.generate(module, DEFAULT_BOX).volume);
  });
  it('builds a rounded one-space box exactly like the Storage Box', () => {
    const box = { ...rounded, spaces: LEAF };
    const legacy: BoxParameters = { outline: 'rounded', width: 180, depth: 120, height: 35, wallThickness: 2.4, floorThickness: 2.4, cornerRadius: 20, polygonSides: box.shape.polygonSides, label: '', labelMode: box.label.mode, labelSize: box.label.size, labelDepth: box.label.depth };
    expect(sha(boxGenerator.generate(module, box))).toBe(sha(generateGeometry(module, 'storage-box', legacy)));
  });
  it('picks the builder that keeps old designs exact', () => {
    expect(boxBuilder(named)).toBe('name-organiser');
    expect(boxBuilder(fromStorageBox(DEFAULT_PARAMETERS))).toBe('storage-box');
    expect(boxBuilder({ ...DEFAULT_BOX, spaces: LEAF })).toBe('tray');
    expect(boxBuilder({ ...DEFAULT_BOX, spaces: LEAF, label: { ...DEFAULT_BOX.label, text: 'PENS' } })).toBe('storage-box');
    expect(boxBuilder(DEFAULT_BOX)).toBe('tray');
  });
  it.each([
    ['label with walls', { ...DEFAULT_BOX, label: { ...DEFAULT_BOX.label, text: 'PENS' } }, 'A floor label needs a box with one space. Remove the walls or clear the label.'],
    ['label with a name front', { ...named, label: { ...named.label, text: 'PENS' } }, 'A floor label cannot be combined with a name front.'],
    ['label with different wall heights', { ...DEFAULT_BOX, spaces: LEAF, label: { ...DEFAULT_BOX.label, text: 'PENS' }, sideHeights: stepped(35) }, 'A floor label cannot be combined with different wall heights.'],
    ['side heights on a rounded box', { ...rounded, spaces: LEAF, sideHeights: { front: 20, back: 35, left: 35, right: 35 } }, 'Different wall heights need square corners.'],
    ['side heights with a name front', { ...named, sideHeights: stepped(named.height) }, 'Different wall heights cannot be combined with a name front.'],
    ['polygon with walls', { ...DEFAULT_BOX, shape: { ...DEFAULT_BOX.shape, outline: 'polygon' as const } }, 'Polygon boxes have one space.'],
    ['polygon with a name front', { ...named, shape: { ...named.shape, outline: 'polygon' as const } }, 'Polygon boxes have no name front.'],
    ['block letters on a rounded box', { ...fromNameOrganiser({ ...parseNameOrganiserParameters(nameCases[0]), frontStyle: 'block' }), shape: rounded.shape }, 'Block letters need square corners.'],
    ['dividers too thin', { ...DEFAULT_BOX, dividers: { ...DEFAULT_BOX.dividers, thickness: 0.5 } }, 'Divider thickness must be between 0.6 and 100 mm.'],
    ['dividers too thick on a rounded box', { ...rounded, dividers: { ...rounded.dividers, thickness: 101 } }, 'Divider thickness must be between 0.6 and 100 mm.'],
    ['dividers too low', { ...DEFAULT_BOX, dividers: { ...DEFAULT_BOX.dividers, height: 0.5 } }, 'Divider height must be between 0.6 and 500 mm.'],
    ['dividers too tall on a rounded box', { ...rounded, dividers: { ...rounded.dividers, height: 501 } }, 'Divider height must be between 0.6 and 500 mm.'],
    ['rounded box dividers above the rim', { ...rounded, dividers: { thickness: 1.8, height: 40, heightMode: 'custom' as const } }, 'Divider height is measured above the inside floor. Use 32.6 mm or less so dividers stay below the tray rim.'],
  ])('explains combinations it cannot build: %s', (_case, box, message) => {
    expect(validateBox(box)).toContainEqual(message);
    expect(() => boxGenerator.generate(module, box)).toThrow(message);
  });
  it('asks for full-length walls behind a name front', () => {
    const short = { ...named, spaces: splitSpace(gridToSpaces([60], []), { width: named.width - 2 * named.wallThickness, depth: named.depth - 2 * named.wallThickness }, named.dividers.thickness, ['first'], 'y')! };
    expect(validateBox(short)).toContainEqual('A name front needs walls that run the whole width or depth of the box.');
    expect(() => boxGenerator.generate(module, short)).toThrow('A name front needs walls that run the whole width or depth of the box.');
  });
});
