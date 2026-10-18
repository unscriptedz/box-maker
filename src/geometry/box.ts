import createManifold from 'manifold-3d';
import type { Mesh } from 'manifold-3d';
import type { BoxMesh, BoxParameters } from '../types';
import { insetPoints, insideInset, outlinePoints } from './outline';
import { textContours, unsupportedCharacters } from './text';

export type ManifoldModule = Awaited<ReturnType<typeof createManifold>>;

export async function initManifold(options?: {
  wasmBinary?: Uint8Array;
  locateFile?: (path: string) => string;
}): Promise<ManifoldModule> {
  // Upstream declarations only expose locateFile; Emscripten also supports
  // wasmBinary, which allows deterministic file-based initialization in tests.
  const module = await createManifold({
    ...options,
    locateFile: () => options?.locateFile?.('manifold.wasm') ?? 'manifold.wasm',
  });
  module.setup();
  return module;
}

export function validateParameters(parameters: BoxParameters): string[] {
  const errors: string[] = [];
  for (const [key, value, minimum, maximum] of [
    ['Width', parameters.width, 10, 500],
    ['Depth', parameters.depth, 10, 500],
    ['Height', parameters.height, 5, 500],
    ['Wall thickness', parameters.wallThickness, 0.6, 100],
    ['Floor thickness', parameters.floorThickness, 0.6, 100],
    ['Corner radius', parameters.cornerRadius, 0, 250],
    ['Text size', parameters.labelSize, 2, 60],
    ['Text depth', parameters.labelDepth, 0.2, 10],
  ] as const) {
    if (!Number.isFinite(value) || value < minimum || value > maximum) {
      errors.push(`${key} must be between ${minimum} and ${maximum} mm.`);
    }
  }
  if (!['rectangle', 'rounded', 'polygon'].includes(parameters.outline)) errors.push('Choose a valid outline.');
  if (!['raised', 'engraved'].includes(parameters.labelMode)) errors.push('Choose a valid text mode.');
  if (!Number.isInteger(parameters.polygonSides) || parameters.polygonSides < 3 || parameters.polygonSides > 12) {
    errors.push('Polygon sides must be an integer between 3 and 12.');
  }
  if (parameters.outline === 'rounded' && parameters.cornerRadius > Math.min(parameters.width, parameters.depth) / 2) {
    errors.push('Corner radius cannot exceed half the smaller exterior dimension.');
  }
  if (parameters.outline === 'rounded' && parameters.cornerRadius > 0 && parameters.cornerRadius < 0.1) {
    errors.push('Corner radius must be zero or at least 0.1 mm.');
  }
  if (typeof parameters.label !== 'string' || parameters.label.length > 64 || /[\r\n\t]/.test(parameters.label)) {
    errors.push('Text must be a single line of at most 64 characters.');
  }
  if (parameters.wallThickness * 2 + 0.6 > Math.min(parameters.width, parameters.depth)) {
    errors.push('Wall thickness must leave at least 0.6 mm of interior space.');
  }
  if (parameters.floorThickness + 0.6 > parameters.height) {
    errors.push('Floor thickness must leave at least 0.6 mm of interior height.');
  }
  if (errors.length) return errors;
  const outline = outlinePoints(parameters);
  if (insetPoints(outline, parameters.wallThickness + 0.3).length < 3) {
    errors.push('Wall thickness leaves no usable cavity for this outline.');
  }
  if (parameters.label.trim()) {
    const unsupported = unsupportedCharacters(parameters.label);
    if (unsupported.length) {
      errors.push(`The bundled font does not contain: ${unsupported.join(' ')}.`);
    } else {
      const contours = textContours(parameters.label, parameters.labelSize);
      if (!contours.length) errors.push('Text does not contain any printable outlines.');
      if (contours.flat().some((point) => !insideInset(point, outline, parameters.wallThickness + 0.6))) {
        errors.push('Text does not fit inside the floor with 0.6 mm clearance. Reduce the text size or shorten the label.');
      }
    }
    if (parameters.labelMode === 'engraved' && parameters.floorThickness - parameters.labelDepth < 0.6 - 1e-8) {
      errors.push('Engraving must leave at least 0.6 mm of floor beneath the text.');
    }
    if (parameters.labelMode === 'raised' && parameters.floorThickness + parameters.labelDepth > parameters.height - 0.6) {
      errors.push('Raised text must stay at least 0.6 mm below the rim.');
    }
  }
  return errors;
}

/** Honor Manifold's topological merge map without welding by spatial proximity. */
function indexedPositions(source: Mesh): Pick<BoxMesh, 'positions' | 'indices'> {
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
function assertFloat32Geometry({ positions, indices }: Pick<BoxMesh, 'positions' | 'indices'>): void {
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

/** One solid is the source of both the viewport mesh and the STL export. */
export function buildBox(module: ManifoldModule, parameters: BoxParameters): BoxMesh {
  const errors = validateParameters(parameters);
  if (errors.length) throw new Error(errors.join(' '));
  const allocated: { delete(): void }[] = [];
  function own<T extends { delete(): void }>(value: T): T {
    allocated.push(value);
    return value;
  }
  try {
    const { height, wallThickness, floorThickness } = parameters;
    const section = own(new module.CrossSection([outlinePoints(parameters)], 'Positive'));
    const cavity = own(section.offset(-wallThickness, 'Miter', 10));
    if (cavity.isEmpty() || cavity.area() <= 0) throw new Error('The wall thickness leaves no interior cavity.');
    const outer = own(section.extrude(height));
    const voidAtOrigin = own(cavity.extrude(height));
    const inner = own(voidAtOrigin.translate([0, 0, floorThickness]));
    let solid = own(outer.subtract(inner));
    if (parameters.label.trim()) {
      const labelSection = own(new module.CrossSection(textContours(parameters.label, parameters.labelSize), 'Positive'));
      const clearance = own(cavity.offset(-0.6, 'Miter', 10));
      const outside = own(labelSection.subtract(clearance));
      if (outside.area() > 1e-6) throw new Error('Text falls outside the usable interior floor.');
      const overlap = 0.05;
      const textAtOrigin = own(labelSection.extrude(parameters.labelDepth + overlap));
      const base = parameters.labelMode === 'raised' ? floorThickness - overlap : floorThickness - parameters.labelDepth;
      const textSolid = own(textAtOrigin.translate([0, 0, base]));
      solid = own(parameters.labelMode === 'raised' ? solid.add(textSolid) : solid.subtract(textSolid));
    }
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
  } finally {
    for (let index = allocated.length - 1; index >= 0; index--) allocated[index].delete();
  }
}
