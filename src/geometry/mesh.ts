import type { Manifold, Mesh } from 'manifold-3d';
import type { Colour, GeometryMesh, GeometryPart, PreviewPiece } from './types';

export interface PartInput extends Omit<GeometryPart, 'previewTriangles' | 'previewPieces'> {
  /** The part as it sits in the assembled design, for the viewport, optionally
   * as several coloured pieces (a plate and its letters print as one part). */
  preview: GeometryMesh | readonly { mesh: GeometryMesh; colour: Colour }[];
  /** Preview colour for a single-mesh preview; omitted parts use the default palette. */
  colour?: Colour;
}

function previewMeshes(part: PartInput): { mesh: GeometryMesh; colour?: Colour }[] {
  return Array.isArray(part.preview) ? [...part.preview] : [{ mesh: part.preview as GeometryMesh, colour: part.colour }];
}

/** Combine separately printed parts into one preview mesh that still carries each part's export mesh. */
export function composeParts(parts: readonly PartInput[]): GeometryMesh {
  const pieces = parts.map(previewMeshes);
  const meshes = pieces.flat().map(({ mesh }) => mesh);
  const positions = new Float32Array(meshes.reduce((total, mesh) => total + mesh.positions.length, 0));
  const indices = new Uint32Array(meshes.reduce((total, mesh) => total + mesh.indices.length, 0));
  const bounds = { min: [Infinity, Infinity, Infinity] as [number, number, number], max: [-Infinity, -Infinity, -Infinity] as [number, number, number] };
  let vertexOffset = 0, indexOffset = 0;
  for (const preview of meshes) {
    positions.set(preview.positions, vertexOffset * 3);
    for (let index = 0; index < preview.indices.length; index++) indices[indexOffset + index] = preview.indices[index] + vertexOffset;
    for (let axis = 0; axis < 3; axis++) {
      bounds.min[axis] = Math.min(bounds.min[axis], preview.bounds.min[axis]);
      bounds.max[axis] = Math.max(bounds.max[axis], preview.bounds.max[axis]);
    }
    vertexOffset += preview.positions.length / 3;
    indexOffset += preview.indices.length;
  }
  return {
    positions, indices, bounds,
    volume: meshes.reduce((total, mesh) => total + mesh.volume, 0),
    surfaceArea: meshes.reduce((total, mesh) => total + mesh.surfaceArea, 0),
    triangleCount: meshes.reduce((total, mesh) => total + mesh.triangleCount, 0),
    parts: parts.map(({ id, label, filename, mesh }, index) => {
      const own = pieces[index];
      const previewTriangles = own.reduce((total, piece) => total + piece.mesh.triangleCount, 0);
      const coloured = own.every((piece) => piece.colour);
      const previewPieces: PreviewPiece[] | undefined = coloured ? own.map((piece) => ({ triangles: piece.mesh.triangleCount, colour: piece.colour! })) : undefined;
      return { id, label, filename, mesh, previewTriangles, ...(previewPieces ? { previewPieces } : {}) };
    }),
  };
}

/** Honor Manifold's topological merge map without welding by spatial proximity. */
function indexedPositions(source: Mesh): Pick<GeometryMesh, 'positions' | 'indices'> {
  const count = source.vertProperties.length / source.numProp;
  const parents = Uint32Array.from({ length: count }, (_, index) => index);
  function root(index: number): number {
    while (parents[index] !== index) {
      parents[index] = parents[parents[index]];
      index = parents[index];
    }
    return index;
  }
  for (let index = 0; index < source.mergeFromVert.length; index++) {
    parents[root(source.mergeFromVert[index])] = root(source.mergeToVert[index]);
  }
  const coordinates: number[] = [];
  const remap = new Map<number, number>();
  const indices = new Uint32Array(source.triVerts.length);
  for (let index = 0; index < source.triVerts.length; index++) {
    const vertex = root(source.triVerts[index]);
    let output = remap.get(vertex);
    if (output === undefined) {
      output = coordinates.length / 3;
      coordinates.push(...source.vertProperties.subarray(vertex * source.numProp, vertex * source.numProp + 3));
      remap.set(vertex, output);
    }
    indices[index] = output;
  }
  return { positions: new Float32Array(coordinates), indices };
}

// Manifold evaluates in double precision, while the renderer and binary STL
// both use Float32. Refuse features that collapse during that conversion rather
// than displaying a successful model that cannot be exported intact.
function assertFloat32Geometry({ positions, indices }: Pick<GeometryMesh, 'positions' | 'indices'>): void {
  const vertices = new Set<string>();
  for (let offset = 0; offset < positions.length; offset += 3) {
    const x = positions[offset];
    const y = positions[offset + 1];
    const z = positions[offset + 2];
    const key = `${x},${y},${z}`;
    if (!Number.isFinite(x + y + z) || vertices.has(key)) {
      throw new Error('A feature collapses at STL coordinate precision. Increase its size or simplify the design.');
    }
    vertices.add(key);
  }
  for (let offset = 0; offset < indices.length; offset += 3) {
    const a = indices[offset] * 3;
    const b = indices[offset + 1] * 3;
    const c = indices[offset + 2] * 3;
    const ux = positions[b] - positions[a];
    const uy = positions[b + 1] - positions[a + 1];
    const uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a];
    const vy = positions[c + 1] - positions[a + 1];
    const vz = positions[c + 2] - positions[a + 2];
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) === 0) {
      throw new Error('A triangle collapses at STL coordinate precision. Increase the smallest feature size.');
    }
  }
}

/** Extract a mesh without disposing the caller-owned solid. */
export function extractMesh(solid: Manifold): GeometryMesh {
  const status = solid.status();
  if (status !== 'NoError' || solid.isEmpty() || solid.volume() <= 0) {
    throw new Error(`Geometry generation failed: ${status}.`);
  }
  const source = solid.getMesh();
  const geometry = indexedPositions(source);
  assertFloat32Geometry(geometry);
  const box = solid.boundingBox();
  return {
    ...geometry,
    triangleCount: source.triVerts.length / 3,
    volume: solid.volume(),
    surfaceArea: solid.surfaceArea(),
    bounds: { min: [...box.min], max: [...box.max] },
  };
}
