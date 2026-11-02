/** Unified container model shared by future designer milestones (U1: headless only).
 * Coordinates: Width = X (left to right), Depth = Y (front to back), Height = Z
 * (bottom to top), all exterior millimetres with the footprint centred on X/Y.
 * Values are carried exactly; nothing here rounds or validates CAD limits.
 */
import { DEFAULT_PARAMETERS } from '../storage-box/parameters';

export type ContainerOutline = 'rectangle' | 'rounded' | 'polygon';
export type ContainerSide = 'front' | 'back' | 'left' | 'right';
export type LabelMode = 'raised' | 'engraved';

/** The proven CAD builder a design came from. Ambiguous designs (for example an
 * empty rectangular tray) keep this builder so their STL bytes never change. */
export type LegacyBuilderId = 'storage-box' | 'storage-organiser';

export interface ContainerShape {
  outline: ContainerOutline;
  /** Retained even when unused, as the Storage Box editor does. */
  cornerRadius: number;
  polygonSides: number;
}

/** Full-length grid walls. Future layouts (partial walls, per-wall heights)
 * add another `kind` rather than changing this one. */
export interface GridCompartments {
  kind: 'grid';
  rows: number;
  columns: number;
  dividerThickness: number;
  /** Measured from the inside floor. */
  dividerHeight: number;
  /** Absent on early organiser designs, which keep their fixed height. */
  heightMode?: 'tray' | 'custom';
  /** Wall centrelines from the inside left edge (X) / inside front edge (Y). */
  columnPositions?: number[];
  rowPositions?: number[];
}

/** One floor label. Text on further faces will be a list of placements later. */
export interface ContainerLabel {
  text: string;
  mode: LabelMode;
  size: number;
  depth: number;
}

export interface ContainerParameters {
  origin: LegacyBuilderId;
  shape: ContainerShape;
  width: number;
  depth: number;
  height: number;
  wallThickness: number;
  floorThickness: number;
  /** Exterior top Z per side; absent means every side uses `height`. */
  sideHeights?: Record<ContainerSide, number>;
  /** Absent for plain boxes. Organiser designs always carry it, even 1 × 1,
   * because their divider settings are retained. */
  compartments?: GridCompartments;
  label: ContainerLabel;
}

/** Values the Storage Box editor uses for settings that have no effect yet
 * (corner radius on a rectangle, label style without text). Designs from
 * builders without those settings start with them. */
export const DORMANT_SHAPE: ContainerShape = { outline: 'rectangle', cornerRadius: DEFAULT_PARAMETERS.cornerRadius, polygonSides: DEFAULT_PARAMETERS.polygonSides };
export const DORMANT_LABEL: ContainerLabel = { text: '', mode: DEFAULT_PARAMETERS.labelMode, size: DEFAULT_PARAMETERS.labelSize, depth: DEFAULT_PARAMETERS.labelDepth };
