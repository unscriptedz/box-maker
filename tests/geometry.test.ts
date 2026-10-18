import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildBox, initManifold, validateParameters, type ManifoldModule } from '../src/geometry/box';
import { encodeBinaryStl } from '../src/geometry/stl';
import { outlinePoints } from '../src/geometry/outline';
import { textContours } from '../src/geometry/text';
import { DEFAULT_PARAMETERS, type BoxMesh, type BoxParameters } from '../src/types';
import fontData from 'three/examples/fonts/helvetiker_regular.typeface.json';

let module: ManifoldModule;
beforeAll(async () => {
  const wasmBinary = await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url));
  module = await initManifold({ wasmBinary });
}, 20_000);

function signedVolume(mesh: BoxMesh): number {
  let volume = 0;
  const { positions: p, indices } = mesh;
  for (let offset = 0; offset < indices.length; offset += 3) {
    const a = indices[offset] * 3;
    const b = indices[offset + 1] * 3;
    const c = indices[offset + 2] * 3;
    volume += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1])
      + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2])
      + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
  }
  return volume;
}

function assertWatertight(mesh: BoxMesh) {
  const edges = new Map<string, { count: number; direction: number }>();
  for (let offset = 0; offset < mesh.indices.length; offset += 3) {
    for (let side = 0; side < 3; side++) {
      const a = mesh.indices[offset + side];
      const b = mesh.indices[offset + (side + 1) % 3];
      expect(a).not.toBe(b);
      const key = `${Math.min(a, b)},${Math.max(a, b)}`;
      const edge = edges.get(key) ?? { count: 0, direction: 0 };
      edge.count++;
      edge.direction += a < b ? 1 : -1;
      edges.set(key, edge);
    }
  }
  expect([...edges.values()].every(({ count, direction }) => count === 2 && direction === 0)).toBe(true);
  expect(signedVolume(mesh)).toBeGreaterThan(0);
  expect(Math.abs(signedVolume(mesh) - mesh.volume)).toBeLessThan(Math.max(0.05, mesh.volume * 1e-5));
  const reconstructed = module.Manifold.ofMesh(new module.Mesh({ numProp: 3, vertProperties: mesh.positions, triVerts: mesh.indices }));
  try {
    expect(reconstructed.status()).toBe('NoError');
    const components = reconstructed.decompose();
    try {
      expect(components.length).toBe(1);
    } finally {
      components.forEach((component) => component.delete());
    }
  } finally {
    reconstructed.delete();
  }
}

/** Independently parse STL records and weld only exactly equal Float32 points. */
function decodeStl(buffer: ArrayBuffer): { positions: Float32Array; indices: Uint32Array } {
  const view = new DataView(buffer);
  const count = view.getUint32(80, true);
  if (buffer.byteLength !== 84 + count * 50) throw new Error('Incorrect STL record length.');
  const positions: number[] = [];
  const indices = new Uint32Array(count * 3);
  const vertices = new Map<string, number>();
  const edges = new Map<string, { count: number; direction: number }>();
  for (let triangle = 0; triangle < count; triangle++) {
    const offset = 84 + triangle * 50;
    const points: number[][] = [];
    for (let vertex = 0; vertex < 3; vertex++) {
      const point = [0, 1, 2].map((axis) => view.getFloat32(offset + 12 + vertex * 12 + axis * 4, true));
      if (!point.every(Number.isFinite)) throw new Error('Non-finite STL coordinate.');
      points.push(point);
      const key = point.join(',');
      let index = vertices.get(key);
      if (index === undefined) {
        index = vertices.size;
        vertices.set(key, index);
        positions.push(...point);
      }
      indices[triangle * 3 + vertex] = index;
    }
    const [a, b, c] = points;
    const u = b.map((value, axis) => value - a[axis]);
    const v = c.map((value, axis) => value - a[axis]);
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const area2 = Math.hypot(...cross);
    if (!Number.isFinite(area2) || area2 <= 0) throw new Error('Degenerate exported STL triangle.');
    const normal = [0, 1, 2].map((axis) => view.getFloat32(offset + axis * 4, true));
    if (Math.abs(Math.hypot(...normal) - 1) > 1e-5 || cross.some((component, axis) => Math.abs(component / area2 - normal[axis]) > 1e-5)) {
      throw new Error('STL normal disagrees with actual Float32 vertices.');
    }
    for (let side = 0; side < 3; side++) {
      const from = indices[triangle * 3 + side];
      const to = indices[triangle * 3 + (side + 1) % 3];
      const key = `${Math.min(from, to)},${Math.max(from, to)}`;
      const edge = edges.get(key) ?? { count: 0, direction: 0 };
      edge.count++;
      edge.direction += from < to ? 1 : -1;
      edges.set(key, edge);
    }
  }
  if ([...edges.values()].some(({ count, direction }) => count !== 2 || direction !== 0)) {
    throw new Error('STL has an open, unoriented or non-manifold edge after exact-coordinate welding.');
  }
  return { positions: new Float32Array(positions), indices };
}

describe('rectangular hollow solid', () => {
  it('matches analytical hollow-box volume, floor, bounds and closed edge incidence', () => {
    const p = DEFAULT_PARAMETERS;
    const mesh = buildBox(module, p);
    const expected = p.width * p.depth * p.height
      - (p.width - 2 * p.wallThickness) * (p.depth - 2 * p.wallThickness) * (p.height - p.floorThickness);
    expect(mesh.volume).toBeCloseTo(expected, 4);
    expect(mesh.bounds.min).toEqual([-p.width / 2, -p.depth / 2, 0]);
    expect(mesh.bounds.max).toEqual([p.width / 2, p.depth / 2, p.height]);
    expect([...mesh.positions].some((value, index) => index % 3 === 2 && Math.abs(value - p.floorThickness) < 1e-5)).toBe(true);
    assertWatertight(mesh);
  });

  it('writes a parseable binary STL with mm coordinates, outward normals and matching volume', () => {
    const mesh = buildBox(module, DEFAULT_PARAMETERS);
    const buffer = encodeBinaryStl(mesh);
    const view = new DataView(buffer);
    expect(buffer.byteLength).toBe(84 + mesh.triangleCount * 50);
    expect(view.getUint32(80, true)).toBe(mesh.triangleCount);
    expect(new TextDecoder().decode(new Uint8Array(buffer, 0, 80))).toContain('millimetres');
    const positions = new Float32Array(mesh.triangleCount * 9);
    const indices = Uint32Array.from({ length: mesh.triangleCount * 3 }, (_, index) => index);
    for (let triangle = 0; triangle < mesh.triangleCount; triangle++) {
      const offset = 84 + triangle * 50;
      const normal = [0, 1, 2].map((component) => view.getFloat32(offset + component * 4, true));
      expect(Math.hypot(...normal)).toBeCloseTo(1, 5);
      for (let component = 0; component < 9; component++) {
        positions[triangle * 9 + component] = view.getFloat32(offset + 12 + component * 4, true);
      }
      const a = triangle * 9;
      const u = [positions[a + 3] - positions[a], positions[a + 4] - positions[a + 1], positions[a + 5] - positions[a + 2]];
      const v = [positions[a + 6] - positions[a], positions[a + 7] - positions[a + 1], positions[a + 8] - positions[a + 2]];
      const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      expect(cross.reduce((sum, value, component) => sum + value * normal[component], 0)).toBeGreaterThan(0);
      expect(view.getUint16(offset + 48, true)).toBe(0);
    }
    expect(Math.max(...positions.filter((_, index) => index % 3 === 0))).toBe(DEFAULT_PARAMETERS.width / 2);
    expect(signedVolume({ ...mesh, positions, indices })).toBeCloseTo(mesh.volume, 1);
  });

  it.each([
    { width: Number.NaN }, { width: -1 }, { depth: Number.POSITIVE_INFINITY },
    { wallThickness: 0 }, { floorThickness: 0.59 }, { floorThickness: 50 }, { wallThickness: 45 },
  ])('rejects invalid parameters %j before CSG', (invalid) => {
    const parameters = { ...DEFAULT_PARAMETERS, ...invalid };
    expect(validateParameters(parameters).length).toBeGreaterThan(0);
    expect(() => buildBox(module, parameters)).toThrow();
  });
});

describe('outline and text CAD operations', () => {
  it.each([3, 4, 5, 6, 8, 12])('builds a hollow, connected %i-sided outline with exact exterior dimensions', (polygonSides) => {
    const parameters: BoxParameters = { ...DEFAULT_PARAMETERS, outline: 'polygon', polygonSides };
    const mesh = buildBox(module, parameters);
    expect(mesh.bounds.max[0] - mesh.bounds.min[0]).toBeCloseTo(parameters.width, 4);
    expect(mesh.bounds.max[1] - mesh.bounds.min[1]).toBeCloseTo(parameters.depth, 4);
    assertWatertight(mesh);
  });

  it.each([0, 1, 12, 45])('builds a rounded outline of radius %i with a real open cavity', (cornerRadius) => {
    const parameters: BoxParameters = { ...DEFAULT_PARAMETERS, outline: 'rounded', cornerRadius };
    const mesh = buildBox(module, parameters);
    assertWatertight(mesh);
    const reconstructed = module.Manifold.ofMesh(new module.Mesh({ numProp: 3, vertProperties: mesh.positions, triVerts: mesh.indices }));
    const lower = reconstructed.slice(parameters.floorThickness / 2);
    const upper = reconstructed.slice(parameters.floorThickness + 1);
    try {
      expect(lower.numContour()).toBe(1);
      expect(upper.numContour()).toBe(2);
      expect(lower.area()).toBeGreaterThan(upper.area());
    } finally {
      lower.delete();
      upper.delete();
      reconstructed.delete();
    }
  });

  it.each(['raised', 'engraved'] as const)('booleans %s text into the actual floor and preserves glyph counters', (labelMode) => {
    const parameters = { ...DEFAULT_PARAMETERS, label: 'B8O', labelSize: 15, labelMode };
    const base = buildBox(module, DEFAULT_PARAMETERS);
    const labeled = buildBox(module, parameters);
    const contours = textContours(parameters.label, parameters.labelSize);
    const section = new module.CrossSection(contours, 'Positive');
    const outline = new module.CrossSection([outlinePoints(parameters)], 'Positive');
    const inner = outline.offset(-parameters.wallThickness, 'Miter', 10);
    const walls = outline.subtract(inner);
    const reconstructed = module.Manifold.ofMesh(new module.Mesh({ numProp: 3, vertProperties: labeled.positions, triVerts: labeled.indices }));
    const sliceHeight = parameters.floorThickness + (labelMode === 'raised' ? 1 : -1) * parameters.labelDepth / 2;
    const slice = reconstructed.slice(sliceHeight);
    try {
      expect(contours.length).toBe(8); // B and 8 each have two holes; O has one.
      expect(section.numContour()).toBe(8);
      const netArea = contours.reduce((sum, polygon) => sum + polygon.reduce((area, point, index) => {
        const next = polygon[(index + 1) % polygon.length];
        return area + (point[0] * next[1] - next[0] * point[1]) / 2;
      }, 0), 0);
      expect(section.area()).toBeCloseTo(netArea, 4);
      expect(labeled.volume - base.volume).toBeCloseTo((labelMode === 'raised' ? 1 : -1) * section.area() * parameters.labelDepth, 3);
      const sliceArea = labelMode === 'raised' ? walls.area() + section.area() : outline.area() - section.area();
      expect(slice.area()).toBeCloseTo(sliceArea, 2);
      assertWatertight(labeled);
    } finally {
      section.delete(); outline.delete(); inner.delete(); walls.delete(); slice.delete(); reconstructed.delete();
    }
  });

  it.each(['rounded', 'polygon'] as const)('fuses floor text into a %s box', (outline) => {
    assertWatertight(buildBox(module, { ...DEFAULT_PARAMETERS, outline, label: 'TOOLS', labelMode: 'engraved' }));
  });

  it('rejects text that would clip against polygon walls, even if its rectangular bounds fit', () => {
    const parameters = { ...DEFAULT_PARAMETERS, width: 60, depth: 60, label: 'MMMM', labelSize: 11 };
    expect(validateParameters(parameters)).toEqual([]);
    expect(validateParameters({ ...parameters, outline: 'polygon', polygonSides: 3 }).join(' ')).toMatch(/does not fit/);
  });

  it.each([
    { label: 'A'.repeat(65) },
    { label: 'HELLO\nWORLD' },
    { label: '😀' },
    { label: 'TOO WIDE', labelSize: 60 },
    { label: 'A', labelMode: 'engraved' as const, labelDepth: 2 },
    { label: 'A', labelMode: 'raised' as const, height: 5, floorThickness: 4, labelDepth: 1 },
    { outline: 'rounded' as const, cornerRadius: 46 },
    { outline: 'polygon' as const, polygonSides: 2 },
    { outline: 'polygon' as const, polygonSides: 3.5 },
    { outline: 'polygon' as const, polygonSides: 3, width: 10, depth: 10, wallThickness: 3 },
  ])('rejects unsafe, clipped or unsupported geometry %j', (invalid) => {
    const parameters = { ...DEFAULT_PARAMETERS, ...invalid };
    expect(validateParameters(parameters).length).toBeGreaterThan(0);
    expect(() => buildBox(module, parameters)).toThrow();
  });

  it.each([
    { width: 10, depth: 10, height: 5, wallThickness: 0.6, floorThickness: 0.6 },
    { width: 500, depth: 500, height: 500, wallThickness: 0.6, floorThickness: 0.6 },
    { outline: 'rounded' as const, width: 40, depth: 40, cornerRadius: 20, wallThickness: 15 },
    { floorThickness: 1.4, label: 'A', labelMode: 'engraved' as const, labelDepth: 0.8 },
  ])('handles accepted dimensional limits %j', (parameters) => {
    assertWatertight(buildBox(module, { ...DEFAULT_PARAMETERS, ...parameters }));
  });
});

describe('Float32 export and parameter audit regressions', () => {
  it('accepts exactly 64 supported characters and rejects unsupported combining characters without font substitution', () => {
    const parameters = { ...DEFAULT_PARAMETERS, width: 500, depth: 500, labelSize: 2, label: 'W'.repeat(64) };
    expect(validateParameters(parameters)).toEqual([]);
    const mesh = buildBox(module, parameters);
    decodeStl(encodeBinaryStl(mesh));
    expect(validateParameters({ ...parameters, label: 'W'.repeat(65) }).join(' ')).toContain('at most 64');
    expect(validateParameters({ ...parameters, label: 'e\u0301' }).join(' ')).toContain('does not contain');
    expect(validateParameters({ ...parameters, label: '\uE000' }).join(' ')).toContain('does not contain');
  });

  it.each([0.000001, 0.0001, 0.001, 0.01, 0.099999])('rejects a nonzero radius too small for reliable STL output: %f', (cornerRadius) => {
    const parameters: BoxParameters = { ...DEFAULT_PARAMETERS, outline: 'rounded', cornerRadius };
    expect(validateParameters(parameters).join(' ')).toContain('zero or at least 0.1');
    expect(() => buildBox(module, parameters)).toThrow(/zero or at least 0.1/);
  });

  it.each([
    { outline: 'rectangle' as const },
    { outline: 'rounded' as const, cornerRadius: 0.1 },
    { outline: 'rounded' as const, cornerRadius: 45, label: 'B8O', labelMode: 'engraved' as const },
    { outline: 'polygon' as const, polygonSides: 3, label: 'A', labelSize: 10 },
    { outline: 'polygon' as const, polygonSides: 12, label: 'B8O', labelMode: 'raised' as const },
    { width: 500, depth: 500, height: 500, wallThickness: 0.6, floorThickness: 0.6 },
  ])('reimports the actual STL with matching Float32 coordinates and open top: %j', (overrides) => {
    const parameters = { ...DEFAULT_PARAMETERS, ...overrides };
    const mesh = buildBox(module, parameters);
    const decoded = decodeStl(encodeBinaryStl(mesh));
    for (let index = 0; index < mesh.indices.length; index++) {
      const source = mesh.indices[index] * 3;
      const exported = decoded.indices[index] * 3;
      expect(decoded.positions.subarray(exported, exported + 3)).toEqual(mesh.positions.subarray(source, source + 3));
    }
    assertWatertight({ ...mesh, ...decoded });
    const reconstructed = module.Manifold.ofMesh(new module.Mesh({ numProp: 3, vertProperties: decoded.positions, triVerts: decoded.indices }));
    const upper = reconstructed.slice(parameters.height - 0.1);
    const bottom = reconstructed.slice(0.3);
    try {
      expect(upper.numContour()).toBe(2);
      expect(bottom.numContour()).toBe(1);
      const bounds = reconstructed.boundingBox();
      expect(bounds.max[0] - bounds.min[0]).toBeCloseTo(parameters.width, 4);
      expect(bounds.max[1] - bounds.min[1]).toBeCloseTo(parameters.depth, 4);
      expect(bounds.min[2]).toBe(0);
      expect(bounds.max[2]).toBe(parameters.height);
    } finally { upper.delete(); bottom.delete(); reconstructed.delete(); }
  });

  it('retains the real 0.278 mm stroke of a 2 mm I, without implying nozzle compatibility', () => {
    const parameters = { ...DEFAULT_PARAMETERS, label: 'I', labelSize: 2, labelDepth: 0.2 };
    const mesh = buildBox(module, parameters);
    const decoded = decodeStl(encodeBinaryStl(mesh));
    const solid = module.Manifold.ofMesh(new module.Mesh({ numProp: 3, vertProperties: decoded.positions, triVerts: decoded.indices }));
    const section = solid.slice(parameters.floorThickness + parameters.labelDepth / 2);
    const parts = section.decompose();
    try {
      const glyph = parts.reduce((smallest, part) => part.area() < smallest.area() ? part : smallest);
      const bounds = glyph.bounds();
      expect(bounds.max[0] - bounds.min[0]).toBeCloseTo(0.278, 6);
      expect(glyph.area()).toBeGreaterThan(0);
      expect(parts.length).toBe(2); // The wall ring and the connected-to-floor I.
    } finally { parts.forEach((part) => part.delete()); section.delete(); solid.delete(); }
  });

  it('audits bundled glyphs at size limits and outline extremes through independent STL parsing', () => {
    let checked = 0;
    const failures: { parameters: Partial<BoxParameters>; error: string }[] = [];
    const check = (overrides: Partial<BoxParameters>) => {
      const parameters = { ...DEFAULT_PARAMETERS, ...overrides };
      if (validateParameters(parameters).length) return;
      checked++;
      try {
        const mesh = buildBox(module, parameters);
        const decoded = decodeStl(encodeBinaryStl(mesh));
        const volume = signedVolume({ ...mesh, ...decoded });
        if (!(volume > 0) || Math.abs(volume - mesh.volume) > Math.max(0.05, mesh.volume * 1e-5)) throw new Error('STL volume differs from source.');
        const reconstructed = module.Manifold.ofMesh(new module.Mesh({ numProp: 3, vertProperties: decoded.positions, triVerts: decoded.indices }));
        try {
          if (reconstructed.status() !== 'NoError' || reconstructed.isEmpty()) throw new Error(`STL reimport status ${reconstructed.status()}`);
          const slice = reconstructed.slice(parameters.height - 0.2);
          try { if (slice.numContour() !== 2) throw new Error('Cavity is absent near the open top.'); }
          finally { slice.delete(); }
        } finally { reconstructed.delete(); }
      } catch (error) { failures.push({ parameters: overrides, error: String(error) }); }
    };
    for (const label of Object.keys(fontData.glyphs).filter((character) => character.trim())) {
      for (const labelSize of [2, 10, 60]) for (const labelMode of ['raised', 'engraved'] as const) {
        check({ label, labelSize, labelMode, width: 500, depth: 500, height: 500 });
      }
    }
    for (const width of [10, 10.1, 60, 500]) for (const depth of [10, 60, 500]) {
      for (const wallThickness of [0.6, Math.min(width, depth) / 4, Math.min(width, depth) / 2 - 0.3]) {
        for (const cornerRadius of [0, 0.000001, 0.1, Math.min(width, depth) / 2]) check({ outline: 'rounded', width, depth, wallThickness, cornerRadius });
        for (let polygonSides = 3; polygonSides <= 12; polygonSides++) check({ outline: 'polygon', width, depth, wallThickness, polygonSides });
      }
    }
    expect(checked).toBeGreaterThan(1500);
    expect(failures).toEqual([]);
  }, 30_000);
});
