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
import { countSpaces, gridToSpaces, LEAF, splitSpace, spaceLeaves, type Space } from '../src/generators/box/spaces';
import type { Box } from '../src/generators/box/model';
import { inspectStl } from './helpers/inspect-stl';
import { random, randomBox, randomOrganiser } from './helpers/legacy-random';

let module: ManifoldModule;
beforeAll(async () => { module = await initManifold({ wasmBinary: await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url)) }); }, 20_000);
const sha = (mesh: GeometryMesh) => createHash('sha256').update(Buffer.from(encodeBinaryStl(mesh))).digest('hex');
const nameCases = [...new Map(nameFixtures.map(({ parameters }) => [JSON.stringify(parameters), parameters])).values()];
const rounded = { ...DEFAULT_BOX, shape: { ...DEFAULT_BOX.shape, outline: 'rounded' as const, cornerRadius: 20 } };
const named = fromNameOrganiser(parseNameOrganiserParameters(nameCases[0]));
/** Valid random rounded boxes built per run; 10 000 were checked once by hand (ROUNDED_SWEEP=10000). */
const SWEEP_COUNT = Number(process.env.ROUNDED_SWEEP ?? 150);
const stepped = (height: number) => ({ front: 20, back: height, left: height, right: height });

/** A random valid-looking rounded box with walls: any radius up to the largest allowed,
 * walls equal, moved, partial, or ending at or near where the inside corner arcs start. */
function randomRoundedBox(seed: number): Box {
  const r = random(seed);
  const width = r.decimal(30, 300), depth = r.decimal(30, 300), height = r.decimal(10, 150);
  const wall = r.decimal(0.8, 6), floor = r.decimal(0.8, 5), thickness = r.decimal(0.6, 4);
  const max = Math.min(width, depth) / 2;
  const cornerRadius = r.pick([max, r.decimal(0.1, 2), r.decimal(0.1, max), Math.max(0.1, Math.floor(max * 1000 - 1) / 1000)]);
  const inner = { width: width - 2 * wall, depth: depth - 2 * wall };
  // The inside arc starts this far from each inside edge.
  const arc = Math.max(0, cornerRadius - wall);
  const line = (size: number, count: number) => {
    const positions = Array.from({ length: count }, (_, i) => r.pick([
      (size * (i + 1)) / (count + 1),
      r.decimal(0, size),
      r.pick([arc, size - arc]) + r.pick([0, 1e-6, -1e-6, thickness / 2, -thickness / 2, r.decimal(-1, 1)]),
    ]));
    return positions.filter((p) => p > 0 && p < size).sort((a, b) => a - b);
  };
  let spaces: Space = gridToSpaces(line(inner.width, Math.floor(r.next() * 5)), line(inner.depth, Math.floor(r.next() * 5)));
  for (let extra = Math.floor(r.next() * 3); extra > 0; extra--) {
    const leaves = spaceLeaves(spaces, inner, thickness);
    spaces = splitSpace(spaces, inner, thickness, r.pick(leaves).path, r.pick(['x', 'y'] as const)) ?? spaces;
  }
  if (countSpaces(spaces) === 1) spaces = gridToSpaces([inner.width / 2], []);
  const custom = r.next() < 0.5;
  return {
    ...DEFAULT_BOX, shape: { ...DEFAULT_BOX.shape, outline: 'rounded', cornerRadius },
    width, depth, height, wallThickness: wall, floorThickness: floor, spaces,
    dividers: custom ? { thickness, height: r.decimal(0.6, height - floor), heightMode: 'custom' } : { thickness, height: 25, heightMode: 'tray' },
  };
}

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
  it('builds seeded random rounded boxes with walls as one closed, printable piece', () => {
    let built = 0;
    for (let seed = 1; built < SWEEP_COUNT; seed++) {
      const box = randomRoundedBox(seed);
      if (validateBox(box).length) continue;
      expect(boxBuilder(box), `seed ${seed}`).toBe('rounded-tray');
      try { inspectStl(encodeBinaryStl(boxGenerator.generate(module, box))); }
      catch (error) { throw new Error(`seed ${seed}: ${String(error)}`); }
      built++;
    }
  }, 120_000);
  // Seeds of randomRoundedBox (keep it unchanged) whose meshes once had zero-area slivers:
  // walls meeting near the curved inside, and a corner radius equal to the wall (1538).
  it.each([70, 1538, 2143, 2353, 2780, 2882, 3611, 4988, 5240, 5539, 7161, 7444])('builds rounded boxes the sweep once failed on: seed %i', (seed) => {
    const box = randomRoundedBox(seed);
    expect(validateBox(box)).toEqual([]);
    inspectStl(encodeBinaryStl(boxGenerator.generate(module, box)));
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
