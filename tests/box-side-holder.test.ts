import { describe, expect, it } from 'vitest';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { fromNameOrganiser } from '../src/generators/box/convert';
import { boxBuilder, setBoxHeight, setShape, type Box, type HeldBox, type SideHolder } from '../src/generators/box/model';
import { validateBox } from '../src/generators/box/generate';
import {
  editSideHolder, holderBlocker, holderHeight, holderOutline, holderPlanLabel, holderSpan, holderSummary, maxHolderSize, overallMeasurements, setSideHolder,
} from '../src/generators/box/side-holder';
import { DEFAULT_NAME_ORGANISER } from '../src/generators/name-organiser/parameters';
import { LEAF } from '../src/generators/box/spaces';

const rounded: Box = { ...DEFAULT_BOX, shape: { ...DEFAULT_BOX.shape, outline: 'rounded', cornerRadius: 20 } };
/** The default sunk plaque on a rounded-back box: 80 mm deep, back corners 15 mm. */
const plaque = fromNameOrganiser(DEFAULT_NAME_ORGANISER);
/** Block letters on a square box with a 4 mm letter pocket (walls and lift thick enough for that pocket). */
const block = fromNameOrganiser({ ...DEFAULT_NAME_ORGANISER, frontStyle: 'block', boxShape: 'square', pocketDepth: 4, wallThickness: 4.6, letterLift: 0.75 });
const stepped: Box = { ...DEFAULT_BOX, sideHeights: { front: 20, back: 35, left: 35, right: 25 } };
const holder = (patch: Partial<SideHolder> = {}): SideHolder => ({ side: 'right', outline: 'round', sides: 6, size: 50, heightMode: 'box', height: 35, ...patch });
const held = (box: Box, patch: Partial<SideHolder> = {}): HeldBox => ({ ...box, sideHolder: holder(patch) });
const extent = (points: readonly (readonly [number, number])[]) => ({
  x: [Math.min(...points.map(([x]) => x)), Math.max(...points.map(([x]) => x))],
  y: [Math.min(...points.map(([, y]) => y)), Math.max(...points.map(([, y]) => y))],
});

describe('side holder rules', () => {
  it('adds a round 50 mm holder at the height of the box and removes it without a trace', () => {
    const added = setSideHolder(DEFAULT_BOX, 'right');
    expect(added.sideHolder).toEqual({ side: 'right', outline: 'round', sides: 6, size: 50, heightMode: 'box', height: 35 });
    expect(setSideHolder(added, 'left').sideHolder).toEqual({ ...added.sideHolder, side: 'left' });
    const removed = setSideHolder(added, 'none');
    expect(removed).toEqual(DEFAULT_BOX);
    expect(removed).not.toHaveProperty('sideHolder');
  });
  it('starts smaller when the end is short', () => {
    expect(setSideHolder({ ...DEFAULT_BOX, depth: 40 }, 'right').sideHolder!.size).toBe(39);
  });
  it('measures the straight part of each end, clear of rounded corners and behind a letter pocket', () => {
    expect(holderSpan(DEFAULT_BOX)).toEqual({ y0: -60, y1: 60 });
    expect(holderSpan(rounded)).toEqual({ y0: -40, y1: 40 });
    expect(holderSpan(plaque)).toEqual({ y0: -40, y1: 25 });
    expect(holderSpan(block)).toEqual({ y0: -36, y1: 40 });
  });
  it('lets a holder grow to the straight part less 0.5 mm at each end', () => {
    expect(maxHolderSize(DEFAULT_BOX)).toBe(119);
    expect(maxHolderSize(plaque)).toBe(64);
    expect(maxHolderSize(block)).toBe(75);
    expect(maxHolderSize(DEFAULT_BOX, { outline: 'polygon', sides: 4 })).toBeCloseTo(119 * Math.SQRT2, 2);
    expect(maxHolderSize(DEFAULT_BOX, { outline: 'polygon', sides: 3 })).toBeCloseTo(119 / Math.cos(Math.PI / 6), 2);
  });
  it('puts the flat back in the middle of the end wall, centred on the straight part', () => {
    const right = extent(holderOutline(held(DEFAULT_BOX)));
    expect(right.x).toEqual([expect.closeTo(88.8, 9), expect.closeTo(138.8, 9)]);
    expect(right.y).toEqual([expect.closeTo(-25, 9), expect.closeTo(25, 9)]);
    const left = extent(holderOutline(held(DEFAULT_BOX, { side: 'left', outline: 'polygon', sides: 6 })));
    expect(left.x).toEqual([expect.closeTo(-88.8 - 50 * Math.cos(Math.PI / 6), 9), expect.closeTo(-88.8, 9)]);
    expect(left.y).toEqual([expect.closeTo(-25, 9), expect.closeTo(25, 9)]);
    expect(extent(holderOutline(held(block))).y).toEqual([expect.closeTo(-23, 9), expect.closeTo(27, 9)]);
  });
  it('keeps the outline strictly convex and counter-clockwise, with a flat back on round cups', () => {
    for (const box of [held(DEFAULT_BOX), held(DEFAULT_BOX, { side: 'left' }), ...[3, 4, 5, 12].map((sides) => held(DEFAULT_BOX, { outline: 'polygon', sides }))]) {
      const points = holderOutline(box), n = points.length;
      points.forEach((a, i) => {
        const b = points[(i + 1) % n], c = points[(i + 2) % n];
        expect((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])).toBeGreaterThan(0);
      });
    }
    const back = holderOutline(held(DEFAULT_BOX)).filter(([x]) => Math.abs(x - 88.8) < 1e-9).map(([, y]) => y).sort((a, b) => a - b);
    expect(back).toEqual([expect.closeTo(-12.5, 9), expect.closeTo(12.5, 9)]);
  });
  it('follows the height of its end unless given its own', () => {
    expect(holderHeight(held(DEFAULT_BOX))).toBe(35);
    expect(holderHeight(held(stepped))).toBe(25);
    expect(holderHeight(held(DEFAULT_BOX, { heightMode: 'custom', height: 60 }))).toBe(60);
    expect(holderHeight(held(plaque))).toBe(plaque.height);
    expect(holderHeight(setBoxHeight(held(DEFAULT_BOX), 50) as HeldBox)).toBe(50);
  });
  it('starts its own height from the height it had', () => {
    const taller = setBoxHeight(setSideHolder(DEFAULT_BOX, 'right'), 50);
    expect(editSideHolder(taller, { heightMode: 'custom' }).sideHolder).toMatchObject({ heightMode: 'custom', height: 50 });
  });
  it('counts the holder in the overall size', () => {
    expect(overallMeasurements(DEFAULT_BOX)).toEqual([180, 120, 35]);
    const [x, y, z] = overallMeasurements(held(DEFAULT_BOX));
    expect(x).toBeCloseTo(228.8, 9);
    expect([y, z]).toEqual([120, 35]);
    expect(overallMeasurements(held(DEFAULT_BOX, { side: 'left', outline: 'polygon', sides: 6 }))[0]).toBeCloseTo(180 + 50 * Math.cos(Math.PI / 6) - 1.2, 9);
    expect(overallMeasurements(held(DEFAULT_BOX, { heightMode: 'custom', height: 60 }))[2]).toBe(60);
  });
  it('builds boxes with a holder with the tray builders, never the Storage Box', () => {
    const oneSpace: Box = { ...DEFAULT_BOX, origin: 'storage-box', spaces: LEAF };
    expect(boxBuilder(oneSpace)).toBe('storage-box');
    expect(boxBuilder(held(oneSpace))).toBe('tray');
    expect(boxBuilder(held({ ...rounded, spaces: LEAF }))).toBe('rounded-tray');
    expect(boxBuilder(held(plaque))).toBe('name-organiser');
  });
  it('accepts holders on every box it can build, up to the largest size', () => {
    for (const box of [DEFAULT_BOX, rounded, { ...rounded, spaces: LEAF }, plaque, block, stepped, { ...DEFAULT_BOX, origin: 'storage-box' as const, spaces: LEAF }]) {
      expect(validateBox(held(box)), JSON.stringify(box.shape)).toEqual([]);
      expect(validateBox(held(box, { size: maxHolderSize(box) }))).toEqual([]);
      expect(validateBox(held(box, { side: 'left', outline: 'polygon', sides: 6, size: maxHolderSize(box, { outline: 'polygon', sides: 6 }) }))).toEqual([]);
    }
  });
  it.each([
    ['a polygon box', held(setShape(DEFAULT_BOX, 'polygon')), 'Polygon boxes have no side holder.'],
    ['a floor label', held({ ...DEFAULT_BOX, spaces: LEAF, label: { ...DEFAULT_BOX.label, text: 'PENS' } }), 'A floor label cannot be combined with a side holder.'],
    ['too many sides', held(DEFAULT_BOX, { outline: 'polygon', sides: 13 }), 'Side holder sides must be a whole number between 3 and 12.'],
    ['a size under 10 mm', held(DEFAULT_BOX, { size: 9 }), 'Side holder size must be between 10 and 250 mm.'],
    ['a height under 5 mm', held(DEFAULT_BOX, { heightMode: 'custom', height: 4 }), 'Side holder height must be between 5 and 500 mm.'],
    ['no room above the floor', held({ ...DEFAULT_BOX, floorThickness: 4.8 }, { heightMode: 'custom', height: 5 }), 'The side holder floor must leave at least 0.6 mm of inside height.'],
    ['a short end', held({ ...rounded, shape: { ...rounded.shape, cornerRadius: 59.5 } }), 'This end of the box is too short for a side holder. Reduce the corner radius or make the box deeper.'],
    ['a holder too big for the end', held(DEFAULT_BOX, { size: 120 }), 'The side holder is too big for this end of the box. Make it 119 mm or smaller.'],
    ['walls that fill the holder', held({ ...DEFAULT_BOX, wallThickness: 5 }, { size: 10 }), 'The side holder is too small for its walls. Make it bigger or the walls thinner.'],
    ['too wide overall', held({ ...DEFAULT_BOX, width: 450 }, { size: 60 }), 'The box and side holder together must be at most 500 mm wide.'],
  ])('explains a side holder it cannot build: %s', (_case, box, message) => {
    expect(validateBox(box)).toContainEqual(message);
  });
  it('says why a holder cannot be added, and adds none', () => {
    expect(holderBlocker(DEFAULT_BOX)).toBeNull();
    expect(holderBlocker(setShape(DEFAULT_BOX, 'polygon'))).toBe('Polygon boxes have no side holder.');
    expect(holderBlocker({ ...DEFAULT_BOX, spaces: LEAF, label: { ...DEFAULT_BOX.label, text: 'PENS' } })).toBe('A floor label cannot be combined with a side holder.');
    expect(setSideHolder(setShape(DEFAULT_BOX, 'polygon'), 'right')).not.toHaveProperty('sideHolder');
  });
  it('choosing Polygon removes the holder; other shapes keep it', () => {
    expect(setShape(held(DEFAULT_BOX), 'polygon')).not.toHaveProperty('sideHolder');
    expect(setShape(held(DEFAULT_BOX), 'rounded').sideHolder).toEqual(holder());
  });
  it('describes the holder in words', () => {
    expect(holderSummary(held(DEFAULT_BOX))).toBe('Round · 50 mm across · right end');
    expect(holderSummary(held(DEFAULT_BOX, { side: 'left', outline: 'polygon', sides: 8, heightMode: 'custom', height: 60 }))).toBe('8 sides · 50 mm across · left end · 60 mm tall');
    expect(holderPlanLabel(held(DEFAULT_BOX))).toBe('Side holder on the right: round, 50 mm across');
    expect(holderPlanLabel(held(DEFAULT_BOX, { side: 'left', outline: 'polygon', sides: 8, size: 60 }))).toBe('Side holder on the left: 8 sides, 60 mm across');
  });
});
