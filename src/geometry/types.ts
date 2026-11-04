export type Point2 = [number, number];

export type Colour = readonly [number, number, number];

/** A run of preview triangles drawn in one colour (for example a plate and its letters). */
export interface PreviewPiece {
  triangles: number;
  colour: Colour;
}

/** One separately printed piece of a multi-part design. */
export interface GeometryPart {
  id: string;
  /** Shown in the export button: "Export <label> STL". */
  label: string;
  /** Suffix of the exported file: `<design>-<filename>.stl`. */
  filename: string;
  /** The exportable mesh, already in its print orientation. */
  mesh: GeometryMesh;
  /** Triangles this part contributes to the preview mesh, in part order. */
  previewTriangles: number;
  /** Colours for the part's preview triangles, in order; absent parts use the default palette. */
  previewPieces?: readonly PreviewPiece[];
}

/** Coordinates and thicknesses use millimetres, area mm² and volume mm³. Z is up. */
export interface GeometryMesh {
  positions: Float32Array;
  indices: Uint32Array;
  volume: number;
  surfaceArea: number;
  triangleCount: number;
  bounds: { min: [number, number, number]; max: [number, number, number] };
  /** Present only for multi-part designs; the mesh itself is then the assembled preview. */
  parts?: readonly GeometryPart[];
}
