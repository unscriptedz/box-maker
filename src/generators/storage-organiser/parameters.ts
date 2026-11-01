/** Exterior dimensions. X follows length, Y follows width, Z points up. */
export interface TrayDimensions {
  length: number;
  width: number;
  height: number;
  wallThickness: number;
  floorThickness: number;
  /** Exterior top Z for each side; omitted on legacy uniform trays. */
  sideHeights?: Record<TraySide, number>;
}

export type TraySide = 'front' | 'back' | 'left' | 'right';
export const TRAY_SIDES: readonly TraySide[] = ['front', 'back', 'left', 'right'];

export interface GridLayout {
  kind: 'grid';
  rows: number;
  columns: number;
  dividerThickness: number;
  /** Physical height measured from the inside floor, never a planar position. */
  dividerHeight: number;
  /** Missing on earlier files: retain their independently entered height. */
  heightMode?: 'tray' | 'custom';
  /** Optional wall centreline positions in interior X/Y millimetres. */
  columnPositions?: number[];
  rowPositions?: number[];
}

export interface OrganiserParameters extends TrayDimensions {
  layout: GridLayout;
}

/** CAD input shared by grid resolution and a future custom-wall layout.
 * Endpoints are centreline coordinates in mm from the inner front-left corner.
 * The floor supports every wall, including future partial/free-ended walls.
 */
export interface DividerWall {
  id: string;
  start: { x: number; y: number };
  end: { x: number; y: number };
  thickness: number;
  heightAboveFloor: number;
}

export const DEFAULT_ORGANISER: OrganiserParameters = {
  length: 180, width: 120, height: 35, wallThickness: 2.4, floorThickness: 2.4,
  layout: { kind: 'grid', rows: 2, columns: 3, dividerThickness: 1.8, dividerHeight: 25 },
};

export const storageOrganiserDescriptor = {
  id: 'storage-organiser',
  createDefaultParameters: (): OrganiserParameters => ({ ...DEFAULT_ORGANISER, layout: { ...DEFAULT_ORGANISER.layout, heightMode: 'tray' } }),
};
