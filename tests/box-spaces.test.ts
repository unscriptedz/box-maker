import { describe, expect, it } from 'vitest';
import organiserFixtures from '../validation/organiser-stl/manifest.json';
import { dividerPositions, effectiveDividerHeight, resolveGrid } from '../src/generators/storage-organiser/layout';
import type { OrganiserParameters } from '../src/generators/storage-organiser/parameters';
import { addFullWall, countSpaces, equaliseSpaces, exactOffset, gridToSpaces, LEAF, MAX_SPACES, moveWall, planWalls, removeWall, resizeSpaces, snapPosition, spaceLeaves, spacesIssues, spacesMinimumInner, spacesToGrid, spaceWalls, splitSpace, wallBounds, type Space } from '../src/generators/box/spaces';

const t = 1.8;
const inner = { width: 175.2, depth: 115.2 };
const big = { width: 400, depth: 400 };
const innerOf = (p: OrganiserParameters) => ({ width: p.length - 2 * p.wallThickness, depth: p.width - 2 * p.wallThickness });
const strip = ({ id: _id, ...wall }: { id: string }) => wall;
const positions = (s: Space) => planWalls(s, inner).map(({ axis, position }) => [axis, position]);

describe('split tree', () => {
  it('turns every organiser fixture grid into the same walls, in the same order, as resolveGrid', () => {
    for (const { parameters } of organiserFixtures) {
      const p = parameters as OrganiserParameters;
      const spaces = gridToSpaces(dividerPositions(p, 'column'), dividerPositions(p, 'row'));
      expect(spaceWalls(spaces, innerOf(p), p.layout.dividerThickness, effectiveDividerHeight(p)).map(strip)).toEqual(resolveGrid(p).map(strip));
    }
  });
  it('finds an offset that lands exactly on the target', () => {
    let state = 7;
    const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 10_000; i++) {
      const start = Number((next() * 400).toFixed(Math.floor(next() * 10)));
      const target = start + Number((next() * 100 + 0.001).toFixed(Math.floor(next() * 10)));
      expect(start + exactOffset(start, target)).toBe(target);
    }
  });
  it('splits a space into two equal clear halves', () => {
    const s = splitSpace(LEAF, inner, t, [], 'x')!;
    expect(s).toMatchObject({ kind: 'split', axis: 'x', at: 87.6 });
    const [a, b] = spaceLeaves(s, inner, t);
    expect(a.clearWidth).toBeCloseTo((175.2 - 1.8) / 2, 9);
    expect(b.clearWidth).toBeCloseTo(a.clearWidth, 9);
  });
  it('refuses splits that leave less than 0.6 mm clear or more than 40 spaces', () => {
    expect(splitSpace(LEAF, { width: 3, depth: 50 }, t, [], 'x')).not.toBeNull();
    expect(splitSpace(LEAF, { width: 2.9, depth: 50 }, t, [], 'x')).toBeNull();
    const widest = (s: Space) => spaceLeaves(s, big, t).sort((a, b) => b.clearWidth - a.clearWidth)[0].path;
    let s: Space = LEAF;
    for (let i = 1; i < MAX_SPACES; i++) s = splitSpace(s, big, t, widest(s), 'x')!;
    expect(countSpaces(s)).toBe(40);
    expect(splitSpace(s, big, t, widest(s), 'y')).toBeNull();
  });
  it('numbers spaces back to front, then left to right', () => {
    expect(spaceLeaves(gridToSpaces([60, 120], [50]), inner, t).map(({ number, x0, y0 }) => [number, x0, y0]))
      .toEqual(expect.arrayContaining([[1, 0, 50], [3, 120, 50], [4, 0, 0], [6, 120, 0]]));
  });
  it('treats wall segments on one line as one wall', () => {
    const walls = planWalls(gridToSpaces([60, 120], [50]), inner);
    expect(walls).toHaveLength(3);
    expect(walls[2]).toMatchObject({ axis: 'y', position: 50, start: 0, end: 175.2 });
    expect(walls[2].paths).toHaveLength(3);
  });
  it('moves a wall and leaves every other wall where it was', () => {
    const s = gridToSpaces([60, 120], [50]);
    const wall = planWalls(s, inner).find(({ axis, position }) => axis === 'x' && position === 60)!;
    expect(positions(moveWall(s, inner, t, wall, 40))).toEqual([['x', 40], ['x', 120], ['y', 50]]);
  });
  it('keeps a moved wall one wall when its segments start from different places', () => {
    // The front segment starts at 40.123456, where no offset lands exactly on 120.456789.
    const front: Space = { kind: 'split', axis: 'x', at: 40.123456, first: LEAF, second: { kind: 'split', axis: 'x', at: exactOffset(40.123456, 120), first: LEAF, second: LEAF } };
    const back: Space = { kind: 'split', axis: 'x', at: 120, first: LEAF, second: LEAF };
    const s: Space = { kind: 'split', axis: 'y', at: 50, first: front, second: back };
    const line = planWalls(s, inner).find(({ axis, position }) => axis === 'x' && position === 120)!;
    expect(line.paths).toHaveLength(2);
    const moved = planWalls(moveWall(s, inner, t, line, 120.456789), inner).filter(({ axis }) => axis === 'x');
    expect(moved.map(({ start, end, paths }) => [start, end, paths.length])).toEqual([[0, 50, 1], [0, 115.2, 2]]);
    expect(Math.abs(moved[1].position - 120.456789)).toBeLessThanOrEqual(1e-9);
  });
  it('stops a dragged wall 0.6 mm clear of its neighbours', () => {
    const s = gridToSpaces([60, 120], []);
    const wall = planWalls(s, inner)[0];
    expect(wallBounds(s, inner, t, wall)).toEqual({ min: 1.5, max: 117.6 });
    expect(positions(moveWall(s, inner, t, wall, -10))).toEqual([['x', 1.5], ['x', 120]]);
  });
  it('removing a wall joins the spaces on both sides and keeps the rest in place', () => {
    const grid = gridToSpaces([60, 120], [50]);
    const row = planWalls(grid, inner).find(({ axis }) => axis === 'y')!;
    const joined = removeWall(grid, inner, row);
    expect(countSpaces(joined)).toBe(3);
    expect(positions(joined)).toEqual([['x', 60], ['x', 120]]);
    const strip3 = gridToSpaces([60, 120], []);
    expect(positions(removeWall(strip3, inner, planWalls(strip3, inner)[0]))).toEqual([['x', 120]]);
  });
  it('removing a wall with walls on both sides keeps the side with more spaces', () => {
    const s: Space = { kind: 'split', axis: 'x', at: 60, first: gridToSpaces([], [50]), second: gridToSpaces([], [30, 80]) };
    const merged = removeWall(s, inner, planWalls(s, inner).find(({ axis }) => axis === 'x')!);
    expect(countSpaces(merged)).toBe(3);
    expect(planWalls(merged, inner).map(({ axis, position, start, end }) => [axis, position, start, end])).toEqual([['y', 30, 0, 175.2], ['y', 80, 0, 175.2]]);
  });
  it('makes every run of spaces equal and keeps a row wall in one piece', () => {
    const s = equaliseSpaces(gridToSpaces([40, 120], [35]), inner, t);
    const leaves = spaceLeaves(s, inner, t);
    for (const leaf of leaves) {
      expect(leaf.clearWidth).toBeCloseTo(leaves[0].clearWidth, 9);
      expect(leaf.clearDepth).toBeCloseTo(leaves[0].clearDepth, 9);
    }
    expect(planWalls(s, inner)).toHaveLength(3);
  });
  it('resizes walls proportionally and keeps walls on one line together', () => {
    const s = resizeSpaces(gridToSpaces([60, 120], [50]), inner, { width: 350.4, depth: 115.2 });
    expect(planWalls(s, { width: 350.4, depth: 115.2 }).map(({ axis, position }) => [axis, position])).toEqual([['x', 120], ['x', 240], ['y', 50]]);
  });
  it('reports the smallest inside size that keeps every space 0.6 mm clear', () => {
    const min = spacesMinimumInner(gridToSpaces([60], []), inner, t);
    expect(min.width).toBeCloseTo(4.38, 6);
    expect(min.depth).toBeCloseTo(0.6, 9);
  });
  it('adds a wall across the whole box through every space it crosses', () => {
    expect(spacesToGrid(addFullWall(gridToSpaces([60, 120], []), inner, t, 'y', 50)!, inner)).toEqual({ columns: [60, 120], rows: [50] });
  });
  it('recognises grids and rejects layouts with short walls', () => {
    expect(spacesToGrid(gridToSpaces([60, 120], [50]), inner)).toEqual({ columns: [60, 120], rows: [50] });
    expect(spacesToGrid(splitSpace(gridToSpaces([60], []), inner, t, ['first'], 'y')!, inner)).toBeNull();
  });
  it('lists spaces that are too small or too many, and keeps old designs with more than 40 spaces valid', () => {
    expect(spacesIssues({ kind: 'split', axis: 'x', at: 0.5, first: LEAF, second: LEAF }, inner, t)).toContain('Each space needs at least 0.6 mm of clear room between walls.');
    const old6x8 = gridToSpaces([50, 100, 150, 200, 250, 300, 350], [60, 120, 180, 240, 300]);
    expect(countSpaces(old6x8)).toBe(48);
    expect(spacesIssues(old6x8, big, t)).toEqual([]);
    const many = gridToSpaces(Array.from({ length: 20 }, (_, i) => 18 * (i + 1)), Array.from({ length: 20 }, (_, i) => 18 * (i + 1)));
    expect(spacesIssues(many, big, t)).toContain('A box can have at most 400 spaces.');
  });
  it('snaps dragged walls to 1 mm, 5 mm, 0.1 mm or the equal position', () => {
    const bounds = { min: 1.5, max: 117.6 };
    expect(snapPosition(41.37, bounds, { step: 1 })).toBe(41);
    expect(snapPosition(41.37, bounds, { step: 5 })).toBe(40);
    expect(snapPosition(41.37, bounds, { step: 0.1 })).toBe(41.4);
    expect(snapPosition(58.2, bounds, { step: 1, equalAt: 59.55 })).toBe(59.55);
    expect(snapPosition(56.9, bounds, { step: 1, equalAt: 59.55 })).toBe(57);
    expect(snapPosition(500, bounds, { step: 1 })).toBe(117.6);
  });
});
