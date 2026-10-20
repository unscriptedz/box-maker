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

/** Shared identity/defaults; safe for the UI without importing geometry or WASM. */
export const storageBoxDescriptor = {
  id: 'storage-box',
  createDefaultParameters: (): BoxParameters => ({ ...DEFAULT_PARAMETERS }),
};
