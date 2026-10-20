export type Point2 = [number, number];

/** Coordinates and thicknesses use millimetres, area mm² and volume mm³. Z is up. */
export interface GeometryMesh {
  positions: Float32Array;
  indices: Uint32Array;
  volume: number;
  surfaceArea: number;
  triangleCount: number;
  bounds: { min: [number, number, number]; max: [number, number, number] };
}
