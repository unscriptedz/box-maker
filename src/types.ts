export type Outline = 'rectangle' | 'rounded' | 'polygon';
export type LabelMode = 'raised' | 'engraved';

export interface BoxParameters {
  outline: Outline;
  width: number;
  depth: number;
  height: number;
  wallThickness: number;
  floorThickness: number;
  cornerRadius: number;
  polygonSides: number;
  label: string;
  labelMode: LabelMode;
  labelSize: number;
  labelDepth: number;
}

export const DEFAULT_PARAMETERS: BoxParameters = {
  outline: 'rectangle',
  width: 120,
  depth: 90,
  height: 50,
  wallThickness: 2.4,
  floorThickness: 2.4,
  cornerRadius: 12,
  polygonSides: 6,
  label: '',
  labelMode: 'raised',
  labelSize: 10,
  labelDepth: 0.8,
};

/** All coordinates, areas, volumes and thicknesses use millimetres. Z is up. */
export interface BoxMesh {
  positions: Float32Array;
  indices: Uint32Array;
  volume: number;
  surfaceArea: number;
  triangleCount: number;
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

export interface SavedDesign {
  id: string;
  name: string;
  parameters: BoxParameters;
  updatedAt: string;
}

export type GeometryRequest = { id: number; parameters: BoxParameters };
export type GeometryResponse =
  | { id: number; mesh: BoxMesh; error?: never }
  | { id: number; error: string; mesh?: never };
