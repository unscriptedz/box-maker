import { describe, expect, it } from 'vitest';
import { boxLabels, boxSurfaces, moveBoxSurface } from '../src/generators/box/viewport-editing';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { boxInner, boxSize, hasFront, resizeBox, setBoxHeight, shiftBoxHeight, type Box } from '../src/generators/box/model';
import { fromNameOrganiser } from '../src/generators/box/convert';
import { DEFAULT_NAME_ORGANISER } from '../src/generators/name-organiser/parameters';
import { planWalls } from '../src/generators/box/spaces';

describe('Size step editing', () => {
  it('offers width, depth and height handles on the Size step only', () => {
    expect(boxSurfaces(DEFAULT_BOX, 'size').map(({ id }) => id)).toEqual(expect.arrayContaining(['resize-right', 'resize-back', 'height-front']));
    expect(boxSurfaces(DEFAULT_BOX, 'download')).toEqual([]);
  });
  it('resizes from the centre and scales the walls with the box', () => {
    const wider = moveBoxSurface(DEFAULT_BOX, 'resize-right', 360);
    expect(wider.width).toBe(360);
    const shares = (box: typeof DEFAULT_BOX) => planWalls(box.spaces, boxInner(box)).filter(({ axis }) => axis === 'x').map(({ position }) => position / boxInner(box).width);
    expect(shares(wider)).toEqual(shares(DEFAULT_BOX).map((value) => expect.closeTo(value, 9)));
  });
  it('stops shrinking where a space would be under 0.6 mm clear', () => {
    // Middle space spans 59 mm between wall centres and needs 0.6 mm + one wall thickness: 4.8 + 175.2 × 2.4 / 59, rounded up.
    expect(moveBoxSurface(DEFAULT_BOX, 'resize-right', 1).width).toBe(11.927);
  });
  it('labels width, depth and height in millimetres', () => {
    expect(boxLabels(DEFAULT_BOX, 'size').map(({ id, text }) => [id, text])).toEqual([['width', '180 mm'], ['depth', '120 mm'], ['height', '35 mm']]);
  });
});

describe('Size edits on a box with a fitted name front', () => {
  // The default name organiser: length fitted to CHLOE, height matched to the plate.
  const named = fromNameOrganiser(DEFAULT_NAME_ORGANISER);
  const front = (box: Box) => { if (!hasFront(box)) throw new Error('no front'); return box.front; };
  it('a new width switches the fitted length to custom instead of being overwritten', () => {
    expect(front(named).lengthMode).toBe('fit');
    const wider = resizeBox(named, 'width', 300);
    expect(front(wider).lengthMode).toBe('custom');
    expect(boxSize(wider).width).toBe(300);
    expect(wider.width).toBe(300);
  });
  it('a new height switches the plate-matched height to custom', () => {
    expect(front(named).trayHeightMode).toBe('plate');
    const taller = setBoxHeight(named, 61);
    expect(front(taller).trayHeightMode).toBe('custom');
    expect(boxSize(taller).height).toBe(61);
  });
  it('a new depth leaves the fitted settings alone', () => {
    const deeper = resizeBox(named, 'depth', 95);
    expect(front(deeper).lengthMode).toBe('fit');
    expect(deeper.depth).toBe(95);
  });
});

describe('Height with different wall heights', () => {
  const sides = { ...DEFAULT_BOX, sideHeights: { front: 20, back: 35, left: 6, right: 35 } };
  it('moves every wall by the change in the tallest wall', () => {
    expect(shiftBoxHeight(sides, 40).sideHeights).toEqual({ front: 25, back: 40, left: 11, right: 40 });
  });
  it('never takes a wall below 5 mm', () => {
    const lower = shiftBoxHeight(sides, 30);
    expect(lower.height).toBe(30);
    expect(lower.sideHeights).toEqual({ front: 15, back: 30, left: 5, right: 30 });
  });
  it('dragging a height handle keeps different wall heights and shifts them', () => {
    const taller = moveBoxSurface(sides, 'height-front', 40);
    expect(taller.height).toBe(40);
    expect(taller.sideHeights).toEqual({ front: 25, back: 40, left: 11, right: 40 });
    expect(moveBoxSurface(sides, 'side-left', 30).sideHeights).toEqual({ front: 15, back: 30, left: 5, right: 30 });
  });
  it('the height drag starts at the tallest wall and stops where the lowest wall would hide the dividers', () => {
    const walled = { ...sides, sideHeights: { front: 20, back: 35, left: 12, right: 35 }, dividers: { ...sides.dividers, heightMode: 'custom' as const, height: 8 } };
    const surface = boxSurfaces(walled, 'size').find(({ id }) => id === 'height-front')!;
    expect(surface.position).toBe(35);
    // The lowest wall (12 mm, 23 under the top) must stay at floor + divider height.
    expect(surface.min).toBeCloseTo(walled.floorThickness + 8 + 23, 9);
  });
  it('a whole-box height drops different wall heights', () => {
    expect(setBoxHeight(sides, 30)).not.toHaveProperty('sideHeights');
  });
});
