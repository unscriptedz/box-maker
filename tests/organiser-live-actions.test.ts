import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { initManifold, type ManifoldModule } from '../src/geometry/manifold';
import { encodeBinaryStl } from '../src/geometry/stl';
import { generateGeometry } from '../src/generators';
import { storageOrganiserDescriptor, TRAY_SIDES, type OrganiserParameters } from '../src/generators/storage-organiser/parameters';
import { addDivider, compartmentSpans, dividerInsertion, dividerPositions, editablePositions, editOrganiserNumber, editSideHeight, effectiveDividerHeight, matchSideHeights, moveDivider, removeDivider, resizeTray, sideHeight, trayResizeBounds, validateOrganiser } from '../src/generators/storage-organiser/layout';
import { actOnOrganiserSurface, moveOrganiserSurface, organiserSurfaces } from '../src/generators/storage-organiser/viewport-editing';
import { parseOrganiserParameters } from '../src/generators/storage-organiser/schema';
import { storageOrganiserFiles } from '../src/generators/storage-organiser/persistence';
import { inspectStl } from './helpers/inspect-stl';

let module: ManifoldModule;
beforeAll(async () => { module = await initManifold({ wasmBinary: await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url)) }); });
const defaults = () => storageOrganiserDescriptor.createDefaultParameters();

describe('wall add/remove and independent outer side heights', () => {
  it.each(['column', 'row'] as const)('adds/removes a %s wall while preserving all existing coordinates and the other axis', (axis) => {
    const p = defaults(), other = axis === 'column' ? 'row' : 'column';
    // Edits store the exact equal-spacing centrelines (58.1, not the CAD formula's
    // 58.099999999999994); they are the same walls to well within 1e-9 mm.
    const original = editablePositions(p, axis), insertion = dividerInsertion(p, axis, 0)!;
    original.forEach((position, i) => expect(position).toBeCloseTo(dividerPositions(p, axis)[i], 9));
    const added = addDivider(p, axis, 0);
    const coordinates = [...dividerPositions(added, axis)]; coordinates.splice(insertion.index, 1);
    expect(coordinates).toEqual(original);
    expect(dividerPositions(added, other)).toEqual(dividerPositions(p, other));
    expect(compartmentSpans(added, axis).every(({ size }) => size >= .6)).toBe(true);
    const removed = removeDivider(added, axis, insertion.index);
    expect(dividerPositions(removed, axis)).toEqual(original);
    expect(encodeBinaryStl(generateGeometry(module, 'storage-organiser', removed))).toEqual(encodeBinaryStl(generateGeometry(module, 'storage-organiser', p)));
  });

  it('removes the exact selected divider and can add again from an open tray', () => {
    let p = defaults();
    const last = dividerPositions(p, 'column')[1];
    p = actOnOrganiserSurface(p, 'column-1', 'remove').parameters;
    expect(dividerPositions(p, 'column')).toEqual([last]);
    p = removeDivider(removeDivider(p, 'column', 0), 'row', 0);
    expect([p.layout.rows, p.layout.columns]).toEqual([1, 1]);
    expect(organiserSurfaces(p).filter((surface) => surface.pickable !== false)).toHaveLength(4);
    const result = actOnOrganiserSurface(p, 'side-front', 'add');
    expect(result.selectedId).toBe('row-1'); expect(result.parameters.layout.rows).toBe(2);
    inspectStl(encodeBinaryStl(generateGeometry(module, 'storage-organiser', result.parameters)));
  });

  it('prevents adding walls in tiny spaces, beyond 20 columns, or above the lowest rim', () => {
    const tiny = { ...defaults(), length: 10, wallThickness: 4.7, layout: { ...defaults().layout, rows: 1, columns: 1 } };
    expect(dividerInsertion(tiny, 'column')).toBeNull(); expect(addDivider(tiny, 'column')).toBe(tiny);
    const full = { ...defaults(), layout: { ...defaults().layout, columns: 20 } };
    expect(addDivider(full, 'column')).toBe(full);
    const tallUnused = { ...defaults(), layout: { ...defaults().layout, rows: 1, columns: 1, heightMode: 'custom' as const, dividerHeight: 400 } };
    expect(dividerInsertion(tallUnused, 'row')).toBeNull();
    expect(removeDivider(defaults(), 'row', -1).layout.rows).toBe(2);
  });

  it('keeps planar coordinates and the other three heights unchanged when raising one side', () => {
    const p = defaults(), next = moveOrganiserSurface(p, 'side-left', 73.123456789);
    expect(next.sideHeights).toEqual({ front: 35, back: 35, left: 73.123456789, right: 35 });
    expect(next.height).toBe(73.123456789); expect(next.layout).toEqual(p.layout);
    expect(effectiveDividerHeight(next)).toBe(32.6);
    const lowered = editSideHeight(next, 'front', 15);
    expect(effectiveDividerHeight(lowered)).toBe(12.6);
    expect(lowered.height).toBe(next.height);
    expect(editOrganiserNumber(lowered, 'height', 50).sideHeights).toBeUndefined();
  });

  it('stops a side at the floor and fixed divider limits', () => {
    const fixed = { ...defaults(), layout: { ...defaults().layout, heightMode: 'custom' as const, dividerHeight: 25 } };
    expect(editSideHeight(fixed, 'front', 0).sideHeights?.front).toBe(27.4);
    expect(editSideHeight(defaults(), 'front', 0).sideHeights?.front).toBe(5);
    expect(editSideHeight(defaults(), 'front', 1000).sideHeights?.front).toBe(500);
  });

  it('strictly validates the optional side schema without reading getters', () => {
    const p = editSideHeight(defaults(), 'back', 55);
    expect(parseOrganiserParameters(p)).toEqual(p);
    for (const sides of [{ front: 10 }, { ...p.sideHeights, roof: 50 }, { ...p.sideHeights, left: NaN }]) {
      expect(() => parseOrganiserParameters({ ...p, sideHeights: sides })).toThrow();
    }
    let reads = 0;
    const sides = { ...p.sideHeights }; Object.defineProperty(sides, 'front', { get: () => { reads++; return 10; } });
    expect(() => parseOrganiserParameters({ ...p, sideHeights: sides })).toThrow(); expect(reads).toBe(0);
    expect(validateOrganiser({ ...p, height: 35 }).length).toBeGreaterThan(0);
    expect(validateOrganiser({ ...p, sideHeights: { ...p.sideHeights!, left: 2.5 } }).length).toBeGreaterThan(0);
  });
});

describe('matching outer walls to the selected side', () => {
  const cases = TRAY_SIDES.flatMap((side) => (['tray', 'custom'] as const).flatMap((heightMode) => (['side', 'resize'] as const).map((handle) => ({ side, heightMode, handle }))));
  it.each(cases)('copies $side height from its $handle handle with $heightMode dividers, preserving exact measurements and STL material', ({ side, heightMode, handle }) => {
    let p = moveDivider(defaults(), 'column', 0, 31.234567891);
    p = { ...p, layout: { ...p.layout, heightMode, dividerHeight: 10.111111111 } };
    for (const [i, key] of TRAY_SIDES.entries()) p = editSideHeight(p, key, [15.123456789, 60.234567891, 40.345678912, 25.456789123][i]);
    const height = sideHeight(p, side), id = `${handle}-${side}`;
    const result = actOnOrganiserSurface(p, id, 'equal-height'), next = result.parameters;
    expect(next).toEqual(matchSideHeights(p, side));
    expect(result.selectedId).toBe(id);
    expect(next.height).toBe(height);
    expect(next.sideHeights).toBeUndefined();
    expect(TRAY_SIDES.map((key) => sideHeight(next, key))).toEqual(TRAY_SIDES.map(() => height));
    expect(next.layout).toEqual(p.layout);
    expect([next.length, next.width, next.wallThickness, next.floorThickness]).toEqual([p.length, p.width, p.wallThickness, p.floorThickness]);
    expect(effectiveDividerHeight(next)).toBe(heightMode === 'tray' ? height - p.floorThickness : p.layout.dividerHeight);
    expect(validateOrganiser(next)).toEqual([]);
    const mesh = generateGeometry(module, 'storage-organiser', next), bytes = encodeBinaryStl(mesh);
    const metrics = inspectStl(bytes);
    expect(metrics.size[2]).toBeCloseTo(height, 4);
    const innerLength = next.length - 2 * next.wallThickness, innerWidth = next.width - 2 * next.wallThickness;
    const { rows, columns, dividerThickness: thickness } = next.layout;
    const shell = next.length * next.width * height - innerLength * innerWidth * (height - next.floorThickness);
    const dividerArea = (columns - 1) * thickness * innerWidth + (rows - 1) * thickness * innerLength - (columns - 1) * (rows - 1) * thickness ** 2;
    expect(mesh.volume).toBeCloseTo(shell + dividerArea * effectiveDividerHeight(next), 2);
    const restored = storageOrganiserFiles.decode(storageOrganiserFiles.encode({ name: 'Matched selected side', parameters: next })).parameters;
    expect(restored).toEqual(next);
    expect(encodeBinaryStl(generateGeometry(module, 'storage-organiser', restored))).toEqual(bytes);
  });

  it('disables matching on a uniform tray and ignores requests on an internal divider', () => {
    const p = defaults();
    for (const id of ['side-front', 'resize-front']) {
      expect(organiserSurfaces(p).find((surface) => surface.id === id)!.actions!.find((action) => action.id === 'equal-height')!.disabled).toBe(true);
      expect(actOnOrganiserSurface(p, id, 'equal-height').parameters).toBe(p);
    }
    const stepped = editSideHeight(p, 'front', 15);
    expect(actOnOrganiserSurface(stepped, 'column-1', 'equal-height').parameters).toBe(stepped);
  });
});

// Independent volume/slice formula: union four overlapping rectangular sides.
function materialArea(p: OrganiserParameters, z: number) {
  if (z < p.floorThickness) return p.length * p.width;
  const alive = (side: typeof TRAY_SIDES[number]) => sideHeight(p, side) > z ? 1 : 0;
  const f = alive('front'), b = alive('back'), l = alive('left'), r = alive('right'), t = p.wallThickness;
  const outer = (f + b) * p.length * t + (l + r) * p.width * t - (f + b) * (l + r) * t * t;
  const { rows, columns, dividerThickness: d } = p.layout;
  const dividers = (columns - 1) * d * (p.width - 2 * t) + (rows - 1) * d * (p.length - 2 * t) - (columns - 1) * (rows - 1) * d * d;
  return outer + (z < p.floorThickness + effectiveDividerHeight(p) ? dividers : 0);
}

describe('stepped side CAD, STL and backwards compatibility', () => {
  it.each(TRAY_SIDES.flatMap((side) => [15, 25, 34].map((height) => ({ side, height }))))('exports a matched grid with $side lowered to $height without collapsed STL triangles', ({ side, height }) => {
    const p = editSideHeight(defaults(), side, height);
    const mesh = generateGeometry(module, 'storage-organiser', p);
    inspectStl(encodeBinaryStl(mesh));
    expect(effectiveDividerHeight(p)).toBeCloseTo(height - p.floorThickness, 10);
    // Below the shortest rim the complete shell/grid is present; above it,
    // only the remaining higher sides contribute material.
    const volume = p.floorThickness * materialArea(p, p.floorThickness / 2)
      + (height - p.floorThickness) * materialArea(p, (height + p.floorThickness) / 2)
      + (p.height - height) * materialArea(p, (p.height + height) / 2);
    expect(mesh.volume).toBeCloseTo(volume, 2);
  });
  it.each([[1, 1], [2, 2], [3, 4], [20, 20]])('exports %i × %i with independent heights and correct cross sections', (rows, columns) => {
    let p: OrganiserParameters = { ...defaults(), layout: { ...defaults().layout, rows, columns } };
    for (const [i, side] of TRAY_SIDES.entries()) p = editSideHeight(p, side, [15.123456, 60.234567, 40.345678, 25.456789][i]);
    p = addDivider(p, 'row', 0); // also exercises add at the 20-row limit
    const mesh = generateGeometry(module, 'storage-organiser', p), bytes = encodeBinaryStl(mesh);
    const metrics = inspectStl(bytes); expect(metrics.size[2]).toBeCloseTo(p.height, 4);
    const levels = [...new Set([0, p.floorThickness, p.floorThickness + effectiveDividerHeight(p), ...TRAY_SIDES.map((side) => sideHeight(p, side))])].sort((a, b) => a - b);
    let volume = 0;
    const solid = module.Manifold.ofMesh(new module.Mesh({ numProp: 3, vertProperties: mesh.positions, triVerts: mesh.indices }));
    try {
      for (let i = 1; i < levels.length; i++) {
        const z = (levels[i - 1] + levels[i]) / 2, expected = materialArea(p, z);
        volume += expected * (levels[i] - levels[i - 1]);
        const section = solid.slice(z);
        try { expect(section.area()).toBeCloseTo(expected, 2); } finally { section.delete(); }
      }
    } finally { solid.delete(); }
    expect(mesh.volume).toBeCloseTo(volume, 2); expect(metrics.volume).toBeCloseTo(volume, 1);
    const decoded = storageOrganiserFiles.decode(storageOrganiserFiles.encode({ name: 'Stepped sides', parameters: p }));
    expect(decoded.parameters).toEqual(p);
    expect(encodeBinaryStl(generateGeometry(module, 'storage-organiser', decoded.parameters))).toEqual(bytes);
  });

  it('retains byte-identical geometry for every existing organiser STL fixture', async () => {
    const manifest = JSON.parse(await readFile(new URL('../validation/organiser-stl/manifest.json', import.meta.url), 'utf8')) as { file: string; parameters: OrganiserParameters }[];
    for (const entry of manifest) {
      const bytes = new Uint8Array(encodeBinaryStl(generateGeometry(module, 'storage-organiser', entry.parameters)));
      expect(bytes).toEqual(new Uint8Array(await readFile(new URL(`../validation/organiser-stl/${entry.file}`, import.meta.url))));
    }
  });
});

describe('live footprint resizing', () => {
  it.each(['length', 'width'] as const)('keeps arranged %s compartments above the minimum clearance and scales positions reversibly', (dimension) => {
    const axis = dimension === 'length' ? 'column' : 'row';
    const p = moveDivider(defaults(), axis, 0, 20);
    const bounds = trayResizeBounds(p, dimension);
    const shrunk = resizeTray(p, dimension, 0);
    expect(shrunk[dimension]).toBeCloseTo(bounds.min, 9);
    const spans = compartmentSpans(shrunk, axis);
    expect(Math.min(...spans.map(({ size }) => size))).toBeCloseTo(.6, 8);
    expect(validateOrganiser(shrunk)).toEqual([]);
    inspectStl(encodeBinaryStl(generateGeometry(module, 'storage-organiser', shrunk)));
    const large = resizeTray(p, dimension, 400);
    const ratio = (400 - 2 * p.wallThickness) / (p[dimension] - 2 * p.wallThickness);
    dividerPositions(large, axis).forEach((position, i) => expect(position).toBeCloseTo(dividerPositions(p, axis)[i] * ratio, 9));
    const restored = resizeTray(large, dimension, p[dimension]);
    expect(encodeBinaryStl(generateGeometry(module, 'storage-organiser', restored))).toEqual(encodeBinaryStl(generateGeometry(module, 'storage-organiser', p)));
  });

  it.each(TRAY_SIDES)('resizes from the %s handle without changing wall heights or thickness', (side) => {
    const p = editSideHeight(defaults(), 'front', 25);
    const target = organiserSurfaces(p).find(({ id }) => id === `resize-${side}`)!;
    expect(target.pickable).toBe(false);
    expect(target.movementScale).toBe(side === 'left' || side === 'front' ? -2 : 2);
    const resized = moveOrganiserSurface(p, target.id, 211.123456789);
    const dimension = side === 'left' || side === 'right' ? 'length' : 'width';
    expect(resized[dimension]).toBe(211.123456789);
    expect(resized.sideHeights).toEqual(p.sideHeights);
    expect(resized.height).toBe(p.height); expect(resized.wallThickness).toBe(p.wallThickness);
    expect(resized.layout.heightMode).toBe(p.layout.heightMode);
    const encoded = storageOrganiserFiles.encode({ name: 'Resized', parameters: resized });
    const decoded = storageOrganiserFiles.decode(encoded);
    expect(decoded.parameters).toEqual(resized);
    inspectStl(encodeBinaryStl(generateGeometry(module, 'storage-organiser', decoded.parameters)));
  });

  it('clamps empty trays to supported dimensions and ignores non-finite input', () => {
    const p = { ...defaults(), layout: { ...defaults().layout, rows: 1, columns: 1 } };
    expect(resizeTray(p, 'length', 1).length).toBe(10);
    expect(resizeTray(p, 'width', 900).width).toBe(500);
    expect(resizeTray(p, 'length', NaN)).toBe(p);
  });
});
