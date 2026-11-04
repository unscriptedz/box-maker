import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { initManifold, type ManifoldModule } from '../src/geometry/manifold';
import { composeParts, extractMesh } from '../src/geometry/mesh';
import { encodeBinaryStl } from '../src/geometry/stl';
import type { GeometryMesh } from '../src/geometry/types';

let module: ManifoldModule;
beforeAll(async () => {
  const wasmBinary = await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url));
  module = await initManifold({ wasmBinary });
}, 20_000);

function assertClosedEdges(mesh: GeometryMesh) {
  const edges = new Map<string, { count: number; direction: number }>();
  for (let offset = 0; offset < mesh.indices.length; offset += 3) {
    for (let side = 0; side < 3; side++) {
      const from = mesh.indices[offset + side];
      const to = mesh.indices[offset + (side + 1) % 3];
      const key = `${Math.min(from, to)},${Math.max(from, to)}`;
      const edge = edges.get(key) ?? { count: 0, direction: 0 };
      edge.count++;
      edge.direction += from < to ? 1 : -1;
      edges.set(key, edge);
    }
  }
  expect([...edges.values()].every(({ count, direction }) => count === 2 && direction === 0)).toBe(true);
}

describe('shared Manifold mesh extraction', () => {
  it('extracts a non-box-generator solid and leaves its ownership with the caller', () => {
    const solid = module.Manifold.cube([2, 3, 4], true);
    let mesh: GeometryMesh;
    let bytes: Uint8Array;
    try {
      mesh = extractMesh(solid);
      expect(mesh.volume).toBe(24);
      expect(mesh.surfaceArea).toBe(52);
      expect(mesh.triangleCount).toBe(12);
      expect(mesh.bounds).toEqual({ min: [-1, -1.5, -2], max: [1, 1.5, 2] });
      expect(mesh.positions).toBeInstanceOf(Float32Array);
      expect(mesh.indices).toBeInstanceOf(Uint32Array);
      assertClosedEdges(mesh);
      bytes = new Uint8Array(encodeBinaryStl(mesh));
      expect(solid.status()).toBe('NoError');
      expect(solid.volume()).toBe(24);
    } finally { solid.delete(); }
    // Export remains independent of WASM storage after the caller frees it.
    expect(new Uint8Array(encodeBinaryStl(mesh!))).toEqual(bytes!);
  });

  it('honors topological merge vectors when property seams duplicate vertices', () => {
    const original = module.Manifold.cube([2, 3, 4], true);
    const solid = original.calculateNormals(0, 30);
    try {
      const source = solid.getMesh();
      expect(source.numProp).toBeGreaterThan(3);
      expect(source.mergeFromVert.length).toBeGreaterThan(0);
      const mesh = extractMesh(solid);
      expect(mesh.positions.length / 3).toBe(8);
      expect(mesh.triangleCount).toBe(12);
      assertClosedEdges(mesh);
      const reconstructed = module.Manifold.ofMesh(new module.Mesh({ numProp: 3, vertProperties: mesh.positions, triVerts: mesh.indices }));
      try {
        expect(reconstructed.status()).toBe('NoError');
        expect(reconstructed.volume()).toBe(24);
      } finally { reconstructed.delete(); }
    } finally { solid.delete(); original.delete(); }
  });

  it('rejects an empty solid without disposing it', () => {
    const empty = module.Manifold.cube([0, 0, 0]);
    try {
      expect(() => extractMesh(empty)).toThrow(/Geometry generation failed/);
      expect(empty.isEmpty()).toBe(true);
    } finally { empty.delete(); }
  });

  it('rejects a real valid Manifold when translated features collapse in Float32 coordinates', () => {
    const original = module.Manifold.cube([1, 0.000001, 1]);
    const shifted = original.translate([0, 100, 0]);
    try {
      expect(shifted.status()).toBe('NoError');
      expect(shifted.volume()).toBeGreaterThan(0);
      expect(() => extractMesh(shifted)).toThrow(/STL coordinate precision/);
      expect(shifted.status()).toBe('NoError');
    } finally { shifted.delete(); original.delete(); }
  });
});

describe('composeParts', () => {
  const tetra = (offset: number): GeometryMesh => ({
    positions: new Float32Array([offset, 0, 0, 1 + offset, 0, 0, offset, 1, 0, offset, 0, 1]),
    indices: new Uint32Array([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]),
    volume: 1 / 6, surfaceArea: 2, triangleCount: 4, bounds: { min: [offset, 0, 0], max: [1 + offset, 1, 1] },
  });
  it('concatenates previews, keeps part meshes and records preview ranges', () => {
    const composed = composeParts([
      { id: 'a', label: 'A', filename: 'a', preview: tetra(0), mesh: tetra(10) },
      { id: 'b', label: 'B', filename: 'b', preview: tetra(5), mesh: tetra(20) },
    ]);
    expect(composed.triangleCount).toBe(8);
    expect(composed.positions).toHaveLength(24);
    expect(Array.from(composed.indices.slice(12))).toEqual([4, 6, 5, 4, 5, 7, 4, 7, 6, 5, 6, 7]);
    expect(composed.volume).toBeCloseTo(1 / 3, 12);
    expect(composed.surfaceArea).toBeCloseTo(4, 12);
    expect(composed.bounds).toEqual({ min: [0, 0, 0], max: [6, 1, 1] });
    expect(composed.parts!.map((part) => [part.id, part.label, part.filename, part.previewTriangles, part.mesh.bounds.min[0]])).toEqual([['a', 'A', 'a', 4, 10], ['b', 'B', 'b', 4, 20]]);
  });
});

describe('multi-colour preview pieces', () => {
  const tetra = (offset: number): GeometryMesh => ({
    positions: new Float32Array([offset, 0, 0, 1 + offset, 0, 0, offset, 1, 0, offset, 0, 1]),
    indices: new Uint32Array([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]),
    volume: 1 / 6, surfaceArea: 2, triangleCount: 4, bounds: { min: [offset, 0, 0], max: [1 + offset, 1, 1] },
  });
  it('records each preview piece of a part with its colour', () => {
    const composed = composeParts([
      { id: 'box', label: 'box', filename: 'box', preview: tetra(0), mesh: tetra(0), colour: [0.6, 0.7, 0.6] },
      { id: 'plate', label: 'plate', filename: 'plate', preview: [{ mesh: tetra(5), colour: [1, 1, 1] }, { mesh: tetra(10), colour: [1, 0.5, 0.6] }], mesh: tetra(20) },
    ]);
    expect(composed.triangleCount).toBe(12);
    expect(composed.parts!.map((part) => part.previewTriangles)).toEqual([4, 8]);
    expect(composed.parts!.map((part) => part.previewPieces)).toEqual([[{ triangles: 4, colour: [0.6, 0.7, 0.6] }], [{ triangles: 4, colour: [1, 1, 1] }, { triangles: 4, colour: [1, 0.5, 0.6] }]]);
  });
});
