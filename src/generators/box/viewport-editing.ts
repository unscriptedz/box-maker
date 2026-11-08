/** Size step editing in the 3D view: edge handles and millimetre labels, in world mm (box centred on X/Y, floor at Z 0). */
import type { EditableSurface, ModelLabel, ViewportHint } from '../../components/viewport-editing';
import { sumDecimal } from '../../components/ui/precision';
import { formatMm } from '../storage-organiser/layout';
import { boxResizeBounds, boxSize, editBox, MAX_BOX_SIZE, MIN_SIDE_HEIGHT, resizeBox, setBoxHeight, shiftBoxHeight, type Box, type BoxSide } from './model';
import { countSpaces } from './spaces';

const SIDES: readonly BoxSide[] = ['front', 'back', 'left', 'right'];
const HEIGHT_NUDGES = { lower: 'Make box lower', raise: 'Make box taller' };

export const BOX_VIEWPORT_HINT: ViewportHint = {
  desktop: 'Drag a box edge to resize · Alt-drag to rotate',
  touch: 'Drag a box edge to resize · Empty space rotates',
};

/** The box's outside size, or null when a setting is unfinished. */
function finiteSize(box: Box) {
  const size = boxSize(box);
  return Object.values(size).every((value) => Number.isFinite(value) && value > 0) ? size : null;
}

/** Lowest whole-box height: the lowest outside wall stays above the floor, and above the walls unless they follow the box.
 * With different wall heights every wall moves with the tallest, so the gap to the lowest wall is added. */
function minimumHeight(box: Box): number {
  const walls = countSpaces(box.spaces) > 1 && box.dividers.heightMode !== 'tray';
  const lowest = sumDecimal(box.floorThickness, walls ? box.dividers.height : 0.6);
  // Walls never go below MIN_SIDE_HEIGHT, so a lowest need under it is always met.
  if (lowest <= MIN_SIDE_HEIGHT) return MIN_SIDE_HEIGHT;
  const gap = box.sideHeights ? sumDecimal(box.height, -Math.min(...Object.values(box.sideHeights))) : 0;
  return sumDecimal(lowest, gap);
}

export function boxSurfaces(box: Box, step?: string): EditableSurface[] {
  const size = step === 'size' ? finiteSize(box) : null;
  if (!size) return [];
  const { width, depth, height } = size;
  const wall = box.wallThickness;
  const surfaces: EditableSurface[] = [];
  for (const side of SIDES) {
    const acrossX = side === 'left' || side === 'right';
    const x0 = side === 'right' ? width / 2 - wall : -width / 2;
    const x1 = side === 'left' ? -width / 2 + wall : width / 2;
    const y0 = side === 'back' ? depth / 2 - wall : -depth / 2;
    const y1 = side === 'front' ? -depth / 2 + wall : depth / 2;
    const top = box.sideHeights?.[side] ?? height;
    const dimension = acrossX ? 'width' : 'depth';
    const sideSurface: EditableSurface = {
      id: `side-${side}`, label: `${side[0].toUpperCase()}${side.slice(1)} side`, kind: 'side',
      axis: 'z', position: height, min: minimumHeight(box), max: MAX_BOX_SIZE, displayOffset: 0,
      measurementLabel: 'mm tall · whole box', nudgeLabels: HEIGHT_NUDGES, deselectLabel: 'Done resizing the box',
      guidance: `Drag ↔ to change the box ${dimension} around its centre, or ↕ to change the height of the whole box.`,
      bounds: { min: [x0, y0, 0], max: [x1, y1, top] },
      anchor: [(x0 + x1) / 2, (y0 + y1) / 2, top],
      handles: [
        { id: `resize-${side}`, label: acrossX ? 'Drag box width' : 'Drag box depth', text: '↔', guidance: `Drag inward or outward to change the box ${dimension}. Opposite sides move equally and the walls inside scale with it.` },
        { id: `height-${side}`, label: 'Drag box height', text: '↕', guidance: 'Drag up or down to change the height of the whole box.' },
      ],
    };
    const limits = boxResizeBounds(box, dimension);
    surfaces.push(sideSurface,
      { ...sideSurface, id: `resize-${side}`, pickable: false, axis: acrossX ? 'x' : 'y', position: size[dimension], min: limits.min, max: limits.max,
        movementScale: side === 'left' || side === 'front' ? -2 : 2,
        nudgeLabels: acrossX ? { lower: 'Make box narrower', raise: 'Make box wider' } : { lower: 'Make box shallower', raise: 'Make box deeper' }, measurementLabel: `mm outside ${dimension} · resize from centre` },
      { ...sideSurface, id: `height-${side}`, pickable: false });
  }
  return surfaces;
}

export function moveBoxSurface(box: Box, id: string, position: number): Box {
  const [kind, side] = id.split('-') as [string, BoxSide];
  if (!SIDES.includes(side)) return box;
  if (kind === 'resize') return resizeBox(box, side === 'left' || side === 'right' ? 'width' : 'depth', position);
  if (kind !== 'height' && kind !== 'side') return box;
  // Same as the typed Height field: different wall heights move together.
  return box.sideHeights ? editBox(box, shiftBoxHeight(box, position)) : setBoxHeight(box, position);
}

export function boxLabels(box: Box, step?: string): ModelLabel[] {
  const size = step === 'size' ? finiteSize(box) : null;
  if (!size) return [];
  const { width, depth, height } = size;
  const text = (value: number) => `${formatMm(value)} mm`;
  return [
    { id: 'width', text: text(width), position: [0, -depth / 2, 0] },
    { id: 'depth', text: text(depth), position: [width / 2, 0, 0] },
    { id: 'height', text: text(height), position: [width / 2, -depth / 2, height / 2] },
  ];
}
