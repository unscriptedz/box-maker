import type { BoxParameters } from '../storage-box/parameters';
import { DEFAULT_ORGANISER, type OrganiserParameters } from '../storage-organiser/parameters';
import { DORMANT_LABEL, DORMANT_SHAPE, type ContainerParameters, type ContainerSide, type GridCompartments, type LegacyBuilderId } from './parameters';

const LEGACY_NAMES: Record<LegacyBuilderId, string> = { 'storage-box': 'Storage Box', 'storage-organiser': 'Storage Organiser' };

/** Thrown instead of dropping data: lists every container field the target cannot keep. */
export class ContainerConversionError extends Error {
  constructor(readonly target: LegacyBuilderId, readonly fields: readonly string[]) {
    super(`This design cannot be represented as a ${LEGACY_NAMES[target]} without losing: ${fields.join(', ')}.`);
    this.name = 'ContainerConversionError';
  }
}

export interface ConversionOptions {
  /** Ignore settings that cannot change the solid (corner radius on a rectangle,
   * label style without visible text, divider settings of a 1 × 1 layout).
   * Use only to pick a CAD builder, never to write a design file. */
  geometryOnly?: boolean;
}

const sides = (value: Record<ContainerSide, number>) => ({ front: value.front, back: value.back, left: value.left, right: value.right });

export function fromBox(p: BoxParameters): ContainerParameters {
  return {
    origin: 'storage-box',
    shape: { outline: p.outline, cornerRadius: p.cornerRadius, polygonSides: p.polygonSides },
    width: p.width, depth: p.depth, height: p.height,
    wallThickness: p.wallThickness, floorThickness: p.floorThickness,
    label: { text: p.label, mode: p.labelMode, size: p.labelSize, depth: p.labelDepth },
  };
}

/** Organiser length (X) becomes width; organiser width (Y) becomes depth. */
export function fromOrganiser(p: OrganiserParameters): ContainerParameters {
  const { layout } = p;
  return {
    origin: 'storage-organiser',
    shape: { ...DORMANT_SHAPE },
    width: p.length, depth: p.width, height: p.height,
    wallThickness: p.wallThickness, floorThickness: p.floorThickness,
    ...(p.sideHeights ? { sideHeights: sides(p.sideHeights) } : {}),
    compartments: {
      kind: layout.kind, rows: layout.rows, columns: layout.columns,
      dividerThickness: layout.dividerThickness, dividerHeight: layout.dividerHeight,
      ...(layout.heightMode !== undefined ? { heightMode: layout.heightMode } : {}),
      ...(layout.columnPositions ? { columnPositions: [...layout.columnPositions] } : {}),
      ...(layout.rowPositions ? { rowPositions: [...layout.rowPositions] } : {}),
    },
    label: { ...DORMANT_LABEL },
  };
}

export function toBox(c: ContainerParameters, options: ConversionOptions = {}): BoxParameters {
  const box: BoxParameters = {
    outline: c.shape.outline, width: c.width, depth: c.depth, height: c.height,
    wallThickness: c.wallThickness, floorThickness: c.floorThickness,
    cornerRadius: c.shape.cornerRadius, polygonSides: c.shape.polygonSides,
    label: c.label.text, labelMode: c.label.mode, labelSize: c.label.size, labelDepth: c.label.depth,
  };
  assertLossless('storage-box', c, fromBox(box), options);
  return box;
}

export function toOrganiser(c: ContainerParameters, options: ConversionOptions = {}): OrganiserParameters {
  // An empty open tray needs some retained divider settings; they build nothing.
  const compartments: GridCompartments | undefined = c.compartments
    ?? (options.geometryOnly ? { ...DEFAULT_ORGANISER.layout, rows: 1, columns: 1, heightMode: 'tray' } : undefined);
  if (!compartments) throw new ContainerConversionError('storage-organiser', ['compartments']);
  const organiser: OrganiserParameters = {
    length: c.width, width: c.depth, height: c.height,
    wallThickness: c.wallThickness, floorThickness: c.floorThickness,
    ...(c.sideHeights ? { sideHeights: sides(c.sideHeights) } : {}),
    layout: {
      kind: compartments.kind, rows: compartments.rows, columns: compartments.columns,
      dividerThickness: compartments.dividerThickness, dividerHeight: compartments.dividerHeight,
      ...(compartments.heightMode !== undefined ? { heightMode: compartments.heightMode } : {}),
      ...(compartments.columnPositions ? { columnPositions: [...compartments.columnPositions] } : {}),
      ...(compartments.rowPositions ? { rowPositions: [...compartments.rowPositions] } : {}),
    },
  };
  assertLossless('storage-organiser', c, fromOrganiser(organiser), options);
  return organiser;
}

/** Settings that cannot affect the solid are replaced with fixed values. */
function geometric(c: ContainerParameters): ContainerParameters {
  const { outline } = c.shape;
  const grid = c.compartments && (c.compartments.rows !== 1 || c.compartments.columns !== 1) ? c.compartments : undefined;
  return {
    ...c,
    shape: {
      outline,
      cornerRadius: outline === 'rounded' ? c.shape.cornerRadius : DORMANT_SHAPE.cornerRadius,
      polygonSides: outline === 'polygon' ? c.shape.polygonSides : DORMANT_SHAPE.polygonSides,
    },
    compartments: grid,
    // Storage Box builds no label for whitespace-only text.
    label: c.label.text.trim() ? c.label : { ...DORMANT_LABEL },
  };
}

function assertLossless(target: LegacyBuilderId, original: ContainerParameters, roundTrip: ContainerParameters, { geometryOnly = false }: ConversionOptions) {
  const expected = geometryOnly ? geometric(original) : original;
  const actual = geometryOnly ? geometric(roundTrip) : roundTrip;
  // The origin records history, not content; it may differ from the target.
  const fields = differences({ ...expected, origin: null }, { ...actual, origin: null }, '');
  if (fields.length) throw new ContainerConversionError(target, fields);
}

/** Paths whose values or presence differ; numbers compare exactly (no tolerance). */
function differences(a: unknown, b: unknown, path: string): string[] {
  if (Object.is(a, b)) return [];
  if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
    if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) return [path];
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].flatMap((key) => {
      const inA = Object.hasOwn(a, key) && (a as Record<string, unknown>)[key] !== undefined;
      const inB = Object.hasOwn(b, key) && (b as Record<string, unknown>)[key] !== undefined;
      const child = path ? `${path}.${key}` : key;
      if (inA !== inB) return [child];
      return inA ? differences((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], child) : [];
    });
  }
  return [path];
}
