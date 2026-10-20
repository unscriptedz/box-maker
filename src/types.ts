// Compatibility exports for existing scripts, tests, and box design consumers.
// Shared services import their neutral types directly rather than this adapter.
import type { StoredDesign } from './designs/types';
import type { BoxParameters } from './generators/storage-box/parameters';

export { DEFAULT_PARAMETERS } from './generators/storage-box/parameters';
export type { BoxParameters, LabelMode, Outline } from './generators/storage-box/parameters';
export type { GeometryMesh as BoxMesh } from './geometry/types';
export type { GeometryRequest, GeometryResponse } from './geometry/protocol';
export type SavedDesign = StoredDesign<BoxParameters>;
