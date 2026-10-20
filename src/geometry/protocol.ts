import type { GeometryMesh } from './types';

export type GeometryRequest = { id: number; generator: string; parameters: unknown };
export type GeometryResponse =
  | { id: number; mesh: GeometryMesh; error?: never }
  | { id: number; error: string; mesh?: never };
