import { enumChoice, finiteNumber, plainRecord } from '../../designs/validation';
import { TRAY_SIDES, type GridLayout, type OrganiserParameters, type TraySide } from './parameters';

export function parseOrganiserParameters(value: unknown): OrganiserParameters {
  const hasSides = value && typeof value === 'object' && Object.hasOwn(value, 'sideHeights');
  const p = plainRecord(value, 'design.parameters', ['length', 'width', 'height', 'wallThickness', 'floorThickness', 'layout', ...(hasSides ? ['sideHeights'] : [])]);
  return {
    length: finiteNumber(p.length, 'Length'), width: finiteNumber(p.width, 'Width'), height: finiteNumber(p.height, 'Height'),
    wallThickness: finiteNumber(p.wallThickness, 'Wall thickness'), floorThickness: finiteNumber(p.floorThickness, 'Floor thickness'),
    ...(hasSides ? { sideHeights: parseSideHeights(p.sideHeights) } : {}),
    layout: parseGridLayout(p.layout),
  };
}

/** Strict grid layout parser shared by every tray-based design type. */
export function parseGridLayout(value: unknown): GridLayout {
  const optional = ['heightMode', 'columnPositions', 'rowPositions'].filter((key) => value && typeof value === 'object' && Object.hasOwn(value, key));
  const layout = plainRecord(value, 'design.parameters.layout', ['kind', 'rows', 'columns', 'dividerThickness', 'dividerHeight', ...optional]);
  const rows = finiteNumber(layout.rows, 'Rows');
  const columns = finiteNumber(layout.columns, 'Columns');
  if (!Number.isInteger(rows) || !Number.isInteger(columns)) throw new Error('Rows and columns must be whole numbers.');
  return {
    kind: enumChoice(layout.kind, 'Layout', ['grid']), rows, columns,
    dividerThickness: finiteNumber(layout.dividerThickness, 'Divider thickness'), dividerHeight: finiteNumber(layout.dividerHeight, 'Divider height'),
    ...(Object.hasOwn(layout, 'heightMode') ? { heightMode: enumChoice(layout.heightMode, 'Divider height mode', ['tray', 'custom']) } : {}),
    ...(Object.hasOwn(layout, 'columnPositions') ? { columnPositions: parsePositions(layout.columnPositions, columns - 1) } : {}),
    ...(Object.hasOwn(layout, 'rowPositions') ? { rowPositions: parsePositions(layout.rowPositions, rows - 1) } : {}),
  };
}

function parseSideHeights(value: unknown): Record<TraySide, number> {
  const sides = plainRecord(value, 'Side heights', TRAY_SIDES);
  return Object.fromEntries(TRAY_SIDES.map((side) => [side, finiteNumber(sides[side], `${side} side height`)])) as Record<TraySide, number>;
}

function parsePositions(value: unknown, count: number): number[] {
  if (!Array.isArray(value) || value.length !== count || value.length > 19 || Object.getPrototypeOf(value) !== Array.prototype) throw new Error('Divider positions must match the layout.');
  for (const key of Reflect.ownKeys(value)) {
    if (key !== 'length' && (typeof key !== 'string' || !/^(0|[1-9]\d*)$/.test(key) || Number(key) >= count)) throw new Error('Unsupported divider position field.');
    if (!Object.hasOwn(Object.getOwnPropertyDescriptor(value, key)!, 'value')) throw new Error('Divider positions must be data values.');
  }
  return Array.from({ length: count }, (_, i) => {
    if (!Object.hasOwn(value, i)) throw new Error('Divider positions cannot contain empty entries.');
    return finiteNumber(value[i], 'Divider position');
  });
}

export function parseStoredOrganiser(value: unknown): OrganiserParameters | null {
  try { return parseOrganiserParameters(value); } catch { return null; }
}
