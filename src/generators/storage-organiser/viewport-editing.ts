import type { EditableSurface } from '../../components/viewport-editing';
import { sumDecimal } from '../../components/ui/precision';
import { addDivider, dividerBounds, dividerInsertion, editablePositions, editSideHeight, formatMm, matchSideHeights, moveDivider, removeDivider, resizeTray, resolveGrid, sideHeight, trayResizeBounds, validateOrganiser } from './layout';
import { TRAY_SIDES, type OrganiserParameters } from './parameters';

export function organiserSurfaces(p: OrganiserParameters): EditableSurface[] {
  if (validateOrganiser(p).length) return [];
  const ox = -p.length / 2 + p.wallThickness, oy = -p.width / 2 + p.wallThickness;
  const surfaces: EditableSurface[] = resolveGrid(p).map((wall) => {
    const column = wall.id.startsWith('column-'), axis = column ? 'x' : 'y';
    const index = Number(wall.id.split('-')[1]) - 1;
    const limits = dividerBounds(p, column ? 'column' : 'row', index);
    const offset = column ? ox : oy;
    return {
      id: wall.id, label: `${column ? 'Column' : 'Row'} divider ${index + 1}`, axis,
      position: sumDecimal(editablePositions(p, column ? 'column' : 'row')[index], offset),
      min: sumDecimal(limits.min, offset), max: sumDecimal(limits.max, offset), displayOffset: offset,
      anchor: [column ? ox + wall.start.x : 0, column ? 0 : oy + wall.start.y, p.floorThickness + wall.heightAboveFloor],
      actions: [
        { id: 'add', text: '+', label: 'Add parallel divider', disabled: !dividerInsertion(p, column ? 'column' : 'row', index), guidance: 'Split the larger neighbouring space; existing walls stay in place.' },
        { id: 'remove', text: '−', label: 'Remove selected divider' },
      ],
      bounds: {
        min: [ox + Math.min(wall.start.x, wall.end.x) - (column ? wall.thickness / 2 : 0), oy + Math.min(wall.start.y, wall.end.y) - (column ? 0 : wall.thickness / 2), p.floorThickness],
        max: [ox + Math.max(wall.start.x, wall.end.x) + (column ? wall.thickness / 2 : 0), oy + Math.max(wall.start.y, wall.end.y) + (column ? 0 : wall.thickness / 2), p.floorThickness + wall.heightAboveFloor],
      },
    };
  });
  for (const side of TRAY_SIDES) {
    const alongX = side === 'front' || side === 'back';
    const x0 = side === 'right' ? p.length / 2 - p.wallThickness : -p.length / 2;
    const y0 = side === 'back' ? p.width / 2 - p.wallThickness : -p.width / 2;
    const x1 = side === 'left' ? -p.length / 2 + p.wallThickness : p.length / 2;
    const y1 = side === 'front' ? -p.width / 2 + p.wallThickness : p.width / 2;
    const height = sideHeight(p, side);
    const sideSurface: EditableSurface = {
      id: `side-${side}`, label: `${side[0].toUpperCase()}${side.slice(1)} side`, axis: 'z', position: height,
      kind: 'side', guidance: 'Drag ↕ to change this side’s height, or ↔ to resize the tray around its centre.',
      min: Math.max(5, sumDecimal(p.floorThickness, p.layout.rows + p.layout.columns > 2 && p.layout.heightMode !== 'tray' ? p.layout.dividerHeight : .6)), max: 500,
      displayOffset: 0, measurementLabel: 'mm tall · from tray underside',
      bounds: { min: [x0, y0, p.floorThickness], max: [x1, y1, height] },
      anchor: [(x0 + x1) / 2, (y0 + y1) / 2, height],
      handles: [
        { id: `side-${side}`, label: 'Drag side height', text: '↕', guidance: 'Drag up/down to change only this side’s height.' },
        { id: `resize-${side}`, label: alongX ? 'Drag tray width' : 'Drag tray length', text: '↔', guidance: 'Drag inward/outward to resize the tray around its centre. Both opposite sides move equally.' },
      ],
      actions: [
        { id: 'add', text: '+', label: alongX ? 'Add row divider' : 'Add column divider', disabled: !dividerInsertion(p, alongX ? 'row' : 'column'), guidance: 'Split the largest clear space with a parallel divider.' },
        { id: 'equal-height', text: 'Make walls the same height', label: 'Make walls the same height', placement: 'panel', disabled: TRAY_SIDES.every((key) => sideHeight(p, key) === p.height), guidance: `Set all four outer sides to this side's height (${formatMm(height)} mm).` },
      ],
    };
    surfaces.push(sideSurface);
    const dimension = alongX ? 'width' : 'length';
    const limits = trayResizeBounds(p, dimension);
    surfaces.push({ ...sideSurface, id: `resize-${side}`, pickable: false,
      axis: alongX ? 'y' : 'x', position: p[dimension], min: limits.min, max: limits.max,
      movementScale: side === 'left' || side === 'front' ? -2 : 2,
      measurementLabel: `mm exterior ${dimension} · resize from centre`,
    });
  }
  return surfaces;
}

export function moveOrganiserSurface(p: OrganiserParameters, id: string, position: number) {
  const surface = organiserSurfaces(p).find((surface) => surface.id === id);
  if (id.startsWith('resize-') && surface) return resizeTray(p, surface.axis === 'x' ? 'length' : 'width', position);
  if (surface?.axis === 'z') return editSideHeight(p, TRAY_SIDES.find((side) => id === `side-${side}`)!, position);
  // World and stored wall positions differ by a centring offset; convert with
  // exact decimals so 0.1 mm gesture steps stay free of binary noise.
  return surface ? moveDivider(p, surface.axis === 'x' ? 'column' : 'row', Number(id.split('-')[1]) - 1, sumDecimal(position, -surface.displayOffset)) : p;
}

export function actOnOrganiserSurface(p: OrganiserParameters, id: string, action: string) {
  const surface = organiserSurfaces(p).find((surface) => surface.id === id);
  if (!surface?.actions?.some((entry) => entry.id === action && !entry.disabled)) return { parameters: p, selectedId: id };
  if (action === 'equal-height') {
    const side = TRAY_SIDES.find((side) => id === `side-${side}` || id === `resize-${side}`);
    return { parameters: side ? matchSideHeights(p, side) : p, selectedId: id };
  }
  const axis = surface.axis === 'x' || id === 'side-left' || id === 'side-right' ? 'column' : 'row';
  const index = surface.kind === 'side' ? undefined : Number(id.split('-')[1]) - 1;
  if (action === 'add') {
    const insertion = dividerInsertion(p, axis, index);
    const next = addDivider(p, axis, index);
    return { parameters: next, selectedId: next !== p && insertion ? `${axis}-${insertion.index + 1}` : id };
  }
  return { parameters: removeDivider(p, axis, index!), selectedId: null };
}
