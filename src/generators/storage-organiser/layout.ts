import { exact, exactToNumber, minus, over, plus, sumDecimal, times } from '../../components/ui/precision';
import { TRAY_SIDES, type DividerWall, type OrganiserParameters, type TrayDimensions, type TraySide } from './parameters';

export const MIN_CLEARANCE = 0.6;
export const MAX_GRID_COUNT = 20;
export const formatMm = (value: number) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 }).format(value);

export function effectiveDividerHeight(p: OrganiserParameters) {
  return p.layout.heightMode === 'tray' ? lowestSideHeight(p) - p.floorThickness : p.layout.dividerHeight;
}

export function sideHeight(p: TrayDimensions, side: TraySide) { return p.sideHeights?.[side] ?? p.height; }
export function lowestSideHeight(p: TrayDimensions) { return Math.min(...TRAY_SIDES.map((side) => sideHeight(p, side))); }

/** Minimum footprint preserving clearances when arranged centrelines scale. */
export function trayResizeBounds(p: OrganiserParameters, dimension: 'length' | 'width') {
  const axis = dimension === 'length' ? 'column' : 'row';
  const inside = p[dimension] - 2 * p.wallThickness;
  const positions = dividerPositions(p, axis), t = p.layout.dividerThickness;
  const distances = [0, ...positions, inside];
  const minimumInside = Math.max(...distances.slice(1).map((end, i) => {
    const material = (i > 0 ? t / 2 : 0) + (i < positions.length ? t / 2 : 0);
    return inside * (MIN_CLEARANCE + material) / (end - distances[i]);
  }));
  // A computed ratio, not a typed value: round the limit up to 0.001 mm so a
  // clamped resize stores a short, still-valid measurement.
  return { min: Math.max(10, Math.ceil((2 * p.wallThickness + minimumInside) * 1000 - 1e-6) / 1000), max: 500 };
}

export function resizeTray(p: OrganiserParameters, dimension: 'length' | 'width', value: number): OrganiserParameters {
  if (!Number.isFinite(value) || validateOrganiser(p).length) return p;
  const bounds = trayResizeBounds(p, dimension);
  const next = editOrganiserNumber(p, dimension, Math.min(bounds.max, Math.max(bounds.min, value)));
  return validateOrganiser(next).length ? p : next;
}

export function editSideHeight(p: OrganiserParameters, side: TraySide, height: number): OrganiserParameters {
  if (!Number.isFinite(height) || validateOrganiser(p).length) return p;
  const hasDividers = p.layout.rows + p.layout.columns > 2;
  const min = Math.max(5, sumDecimal(p.floorThickness, hasDividers && p.layout.heightMode !== 'tray' ? p.layout.dividerHeight : MIN_CLEARANCE));
  const sideHeights = Object.fromEntries(TRAY_SIDES.map((key) => [key, sideHeight(p, key)])) as Record<TraySide, number>;
  sideHeights[side] = Math.min(500, Math.max(min, height));
  return { ...p, height: Math.max(...Object.values(sideHeights)), sideHeights };
}

/** Use the selected outer side as the reference, preserving divider positions. */
export function matchSideHeights(p: OrganiserParameters, side: TraySide): OrganiserParameters {
  return editOrganiserNumber(p, 'height', sideHeight(p, side));
}

export type DividerAxis = 'column' | 'row';

export function dividerPositions(p: OrganiserParameters, axis: DividerAxis): number[] {
  const count = axis === 'column' ? p.layout.columns : p.layout.rows;
  const stored = axis === 'column' ? p.layout.columnPositions : p.layout.rowPositions;
  if (stored) return stored;
  const inside = (axis === 'column' ? p.length : p.width) - 2 * p.wallThickness;
  const thickness = p.layout.dividerThickness;
  const clear = (inside - (count - 1) * thickness) / count;
  return Array.from({ length: count - 1 }, (_, i) => (i + 1) * clear + (i + 0.5) * thickness);
}

const insideExact = (p: OrganiserParameters, axis: DividerAxis) => minus(exact(axis === 'column' ? p.length : p.width), times(exact(2), exact(p.wallThickness)));

/** Wall positions as an edit stores them: arranged values unchanged, or the
 * equal-spacing centrelines as exact fractions. dividerPositions() keeps the
 * original float formula for CAD, so unchanged designs stay byte-identical;
 * its binary noise (58.099999999999994 for 58.1) must not be committed. */
export function editablePositions(p: OrganiserParameters, axis: DividerAxis): number[] {
  const count = axis === 'column' ? p.layout.columns : p.layout.rows;
  const stored = axis === 'column' ? p.layout.columnPositions : p.layout.rowPositions;
  if (stored) return stored;
  const t = exact(p.layout.dividerThickness), c = exact(count);
  const clear = over(minus(insideExact(p, axis), times(exact(count - 1), t)), c);
  return Array.from({ length: count - 1 }, (_, i) => exactToNumber(plus(times(exact(i + 1), clear), times(exact(i + 0.5), t))));
}

export function compartmentSpans(p: OrganiserParameters, axis: DividerAxis) {
  const size = (axis === 'column' ? p.length : p.width) - 2 * p.wallThickness;
  const positions = dividerPositions(p, axis);
  const t = p.layout.dividerThickness;
  return Array.from({ length: positions.length + 1 }, (_, i) => {
    const start = i === 0 ? 0 : positions[i - 1] + t / 2;
    const end = i === positions.length ? size : positions[i] - t / 2;
    return { start, size: end - start };
  });
}

export function dividerBounds(p: OrganiserParameters, axis: DividerAxis, index: number) {
  const positions = editablePositions(p, axis);
  const size = axis === 'column' ? p.length : p.width;
  const t = p.layout.dividerThickness;
  // Exact decimal sums keep a wall dragged to its limit free of binary noise.
  return {
    min: index === 0 ? sumDecimal(MIN_CLEARANCE, t / 2) : sumDecimal(positions[index - 1], t, MIN_CLEARANCE),
    max: index === positions.length - 1 ? sumDecimal(size, -2 * p.wallThickness, -MIN_CLEARANCE, -t / 2) : sumDecimal(positions[index + 1], -t, -MIN_CLEARANCE),
  };
}

export function moveDivider(p: OrganiserParameters, axis: DividerAxis, index: number, position: number): OrganiserParameters {
  if (!Number.isFinite(position) || validateOrganiser(p).length) return p;
  const current = editablePositions(p, axis), positions = [...current];
  if (!Number.isInteger(index) || index < 0 || index >= positions.length) return p;
  const { min, max } = dividerBounds(p, axis, index);
  positions[index] = Math.min(max, Math.max(min, position));
  if (positions[index] === current[index]) return p;
  return { ...p, layout: { ...p.layout, [axis === 'column' ? 'columnPositions' : 'rowPositions']: positions } };
}

/** Split an adjacent clear space without moving any existing walls. */
export function dividerInsertion(p: OrganiserParameters, axis: DividerAxis, index?: number) {
  if (validateOrganiser(p).length || (axis === 'column' ? p.layout.columns : p.layout.rows) >= MAX_GRID_COUNT) return null;
  if (effectiveDividerHeight(p) > lowestSideHeight(p) - p.floorThickness + 1e-9) return null;
  const spaces = compartmentSpans(p, axis);
  const candidates = spaces.map((space, i) => ({ ...space, index: i }))
    .filter((space) => (index === undefined || space.index === index || space.index === index + 1)
      && space.size >= 2 * MIN_CLEARANCE + p.layout.dividerThickness - 1e-9)
    .sort((a, b) => b.size - a.size || a.index - b.index);
  const space = candidates[0];
  if (!space) return null;
  // Centre of the chosen space between its wall faces, as an exact fraction.
  const positions = editablePositions(p, axis), halfT = over(exact(p.layout.dividerThickness), exact(2));
  const start = space.index === 0 ? exact(0) : plus(exact(positions[space.index - 1]), halfT);
  const end = space.index === positions.length ? insideExact(p, axis) : minus(exact(positions[space.index]), halfT);
  return { index: space.index, position: exactToNumber(over(plus(start, end), exact(2))) };
}

export function addDivider(p: OrganiserParameters, axis: DividerAxis, index?: number): OrganiserParameters {
  const insertion = dividerInsertion(p, axis, index);
  if (!insertion) return p;
  const positions = [...editablePositions(p, axis)];
  positions.splice(insertion.index, 0, insertion.position);
  const next = { ...p, layout: { ...p.layout,
    [axis === 'column' ? 'columns' : 'rows']: positions.length + 1,
    [axis === 'column' ? 'columnPositions' : 'rowPositions']: positions,
  } };
  return validateOrganiser(next).length ? p : next;
}

export function removeDivider(p: OrganiserParameters, axis: DividerAxis, index: number): OrganiserParameters {
  if (validateOrganiser(p).length) return p;
  const positions = [...editablePositions(p, axis)];
  if (!Number.isInteger(index) || index < 0 || index >= positions.length) return p;
  positions.splice(index, 1);
  return { ...p, layout: { ...p.layout,
    [axis === 'column' ? 'columns' : 'rows']: positions.length + 1,
    [axis === 'column' ? 'columnPositions' : 'rowPositions']: positions,
  } };
}

export function equaliseCompartments(p: OrganiserParameters): OrganiserParameters {
  const layout = { ...p.layout };
  delete layout.columnPositions;
  delete layout.rowPositions;
  return { ...p, layout };
}

/** Keep a hand-arranged layout proportional when its exterior footprint changes. */
export function editOrganiserNumber(p: OrganiserParameters, key: 'length' | 'width' | 'height' | 'wallThickness' | 'floorThickness' | 'rows' | 'columns' | 'dividerThickness' | 'dividerHeight', value: number): OrganiserParameters {
  const inLayout = key === 'rows' || key === 'columns' || key === 'dividerThickness' || key === 'dividerHeight';
  const next = inLayout ? { ...p, layout: { ...p.layout, [key]: value } } : { ...p, [key]: value, layout: { ...p.layout } };
  if (key === 'height') delete next.sideHeights;
  if (key === 'rows') delete next.layout.rowPositions;
  if (key === 'columns') delete next.layout.columnPositions;
  for (const [sizeKey, positionsKey] of [['length', 'columnPositions'], ['width', 'rowPositions']] as const) {
    if ((key === sizeKey || key === 'wallThickness') && p.layout[positionsKey]) {
      // Exact proportional scaling: terminating results stay clean decimals;
      // repeating ones keep their correctly rounded value.
      const axis = sizeKey === 'length' ? 'column' : 'row';
      const before = insideExact(p, axis), after = insideExact(next, axis);
      next.layout[positionsKey] = p.layout[positionsKey].map((position) => exactToNumber(over(times(exact(position), after), before)));
    }
  }
  return next;
}

export function gridMeasurements(p: OrganiserParameters) {
  const innerLength = p.length - 2 * p.wallThickness;
  const innerWidth = p.width - 2 * p.wallThickness;
  const insideHeight = lowestSideHeight(p) - p.floorThickness;
  const { rows, columns, dividerThickness } = p.layout;
  const dividerHeight = effectiveDividerHeight(p);
  return {
    innerLength, innerWidth, insideHeight,
    clearLength: (innerLength - (columns - 1) * dividerThickness) / columns,
    clearWidth: (innerWidth - (rows - 1) * dividerThickness) / rows,
    compartmentCount: rows * columns,
    wallCount: rows + columns - 2,
    rimClearance: insideHeight - dividerHeight,
    dividerHeight,
  };
}

export function clearSpaceSummary(p: OrganiserParameters) {
  const range = (axis: DividerAxis) => {
    const sizes = compartmentSpans(p, axis).map(({ size }) => size);
    const min = Math.min(...sizes), max = Math.max(...sizes);
    return Math.abs(max - min) < 1e-7 ? formatMm(min) : `${formatMm(min)}–${formatMm(max)}`;
  };
  return `${range('column')} × ${range('row')} mm`;
}

export function validateTray(p: TrayDimensions): string[] {
  const errors: string[] = [];
  for (const [label, value, min, max] of [
    ['Length', p.length, 10, 500], ['Width', p.width, 10, 500], ['Height', p.height, 5, 500],
    ['Wall thickness', p.wallThickness, 0.6, 100], ['Floor thickness', p.floorThickness, 0.6, 100],
  ] as const) {
    if (!Number.isFinite(value) || value < min || value > max) errors.push(`${label} must be between ${min} and ${max} mm.`);
  }
  if (errors.length) return errors;
  if (p.sideHeights) {
    for (const side of TRAY_SIDES) {
      const height = p.sideHeights[side];
      if (!Number.isFinite(height) || height < 5 || height > 500 || height - p.floorThickness < MIN_CLEARANCE - 1e-9) errors.push(`${side} side height must be between ${formatMm(Math.max(5, p.floorThickness + MIN_CLEARANCE))} and 500 mm.`);
    }
    if (Math.abs(Math.max(...TRAY_SIDES.map((side) => p.sideHeights![side])) - p.height) > 1e-9) errors.push('Overall height must match the tallest side.');
  }
  if (Math.min(p.length, p.width) - 2 * p.wallThickness < MIN_CLEARANCE - 1e-9) errors.push('Reduce the wall thickness or increase the tray size to leave at least 0.6 mm inside.');
  if (p.height - p.floorThickness < MIN_CLEARANCE - 1e-9) errors.push('Reduce the floor thickness or increase the height to leave at least 0.6 mm inside.');
  return errors;
}

export function validateOrganiser(p: OrganiserParameters): string[] {
  const errors = validateTray(p);
  const { rows, columns, dividerThickness, dividerHeight } = p.layout;
  for (const [name, value] of [['Rows', rows], ['Columns', columns]] as const) {
    if (!Number.isInteger(value) || value < 1 || value > MAX_GRID_COUNT) errors.push(`${name} must be a whole number from 1 to ${MAX_GRID_COUNT}.`);
  }
  for (const [name, value, max] of [['Divider thickness', dividerThickness, 100], ['Divider height', dividerHeight, 500]] as const) {
    if (!Number.isFinite(value) || value < 0.6 || value > max) errors.push(`${name} must be between 0.6 and ${max} mm.`);
  }
  if (errors.length) return errors;
  const m = gridMeasurements(p);
  for (const axis of ['column', 'row'] as const) {
    const positions = axis === 'column' ? p.layout.columnPositions : p.layout.rowPositions;
    const count = axis === 'column' ? columns : rows;
    if (positions && (positions.length !== count - 1 || !positions.every(Number.isFinite))) errors.push('Divider positions must match the number of rows and columns.');
    else if (compartmentSpans(p, axis).some(({ size }) => size < MIN_CLEARANCE - 1e-9)) errors.push('Dividers must leave at least 0.6 mm of clear space and cannot cross each other.');
  }
  if (m.clearLength < MIN_CLEARANCE - 1e-9) errors.push('The columns do not fit. Use fewer columns, thinner dividers or a longer tray; each space needs at least 0.6 mm of clear length.');
  if (m.clearWidth < MIN_CLEARANCE - 1e-9) errors.push('The rows do not fit. Use fewer rows, thinner dividers or a wider tray; each space needs at least 0.6 mm of clear width.');
  if (m.wallCount && m.dividerHeight > m.insideHeight + 1e-9) errors.push(`Divider height is measured above the inside floor. Use ${formatMm(m.insideHeight)} mm or less so dividers stay below the tray rim.`);
  return errors;
}

/** A grid is a parametric layout recipe; CAD only receives resolved walls. */
export function resolveGrid(p: OrganiserParameters): DividerWall[] {
  const errors = validateOrganiser(p);
  if (errors.length) throw new Error(errors.join(' '));
  const m = gridMeasurements(p);
  const { rows, columns, dividerThickness: thickness } = p.layout;
  const heightAboveFloor = m.dividerHeight;
  const walls: DividerWall[] = [];
  for (let i = 1; i < columns; i++) {
    const x = dividerPositions(p, 'column')[i - 1];
    walls.push({ id: `column-${i}`, start: { x, y: 0 }, end: { x, y: m.innerWidth }, thickness, heightAboveFloor });
  }
  for (let i = 1; i < rows; i++) {
    const y = dividerPositions(p, 'row')[i - 1];
    walls.push({ id: `row-${i}`, start: { x: 0, y }, end: { x: m.innerLength, y }, thickness, heightAboveFloor });
  }
  return walls;
}
