import { exact, exactToNumber, minus, over, plus, sumDecimal, times, type Exact } from '../../components/ui/precision';
import type { DividerWall } from '../storage-organiser/parameters';

/** A box's compartments: each split puts one wall across its space, `at` mm
 * from the start of that space along `axis` (x: a wall of constant X). */
export type Space = { kind: 'space' } | { kind: 'split'; axis: 'x' | 'y'; at: number /* mm from the start of the parent */; first: Space; second: Space };
export type SpacePath = readonly ('first' | 'second')[];
/** Inside size: X, Y. */
export interface Inner { width: number; depth: number }
export interface SpaceLeaf { path: SpacePath; number: number; x0: number; x1: number; y0: number; y1: number; clearWidth: number; clearDepth: number }
export interface PlanWall { id: string; number: number; axis: 'x' | 'y'; position: number; start: number; end: number; paths: readonly SpacePath[] }

/** Editing limit: splits stop here. */
export const MAX_SPACES = 40;
/** Old 20 × 20 organisers still open. */
export const MAX_STORED_SPACES = 400;
export const MIN_CLEAR = 0.6;
export const EQUAL_SNAP = 1.5;
export const LEAF: Space = { kind: 'space' };

export const TOO_MANY_SPACES = `A box can have at most ${MAX_SPACES} spaces.`;
const TOO_MANY_STORED = `A box can have at most ${MAX_STORED_SPACES} spaces.`;
const TOO_SMALL = 'Each space needs at least 0.6 mm of clear room between walls.';
const TOLERANCE = 1e-9;
/** Segments this close (mm) are on one line; the merged wall keeps its first segment's exact position. */
const LINE_TOLERANCE = 1e-9;

type Axis = 'x' | 'y';
type Split = Extract<Space, { kind: 'split' }>;
/** A space's extent and which of its edges are divider walls (not box sides). */
interface Region { x0: number; x1: number; y0: number; y1: number; left: boolean; right: boolean; front: boolean; back: boolean }
/** The same tree with each wall at its absolute position, for edits that keep untouched walls still. */
type Placed = { kind: 'space' } | { kind: 'split'; axis: Axis; position: number; first: Placed; second: Placed };

const rootRegion = (inner: Inner): Region => ({ x0: 0, x1: inner.width, y0: 0, y1: inner.depth, left: false, right: false, front: false, back: false });
const keyOf = (path: SpacePath) => path.join('/');

function extent(r: Region, axis: Axis) {
  return axis === 'x' ? { start: r.x0, end: r.x1, startWall: r.left, endWall: r.right } : { start: r.y0, end: r.y1, startWall: r.front, endWall: r.back };
}
function across(r: Region, axis: Axis) { return axis === 'x' ? { start: r.y0, end: r.y1 } : { start: r.x0, end: r.x1 }; }

function divide(r: Region, axis: Axis, wall: number): [Region, Region] {
  return axis === 'x' ? [{ ...r, x1: wall, right: true }, { ...r, x0: wall, left: true }] : [{ ...r, y1: wall, back: true }, { ...r, y0: wall, front: true }];
}

/** Clear room along `axis`: the span less half a wall for each edge that is a wall. */
function clear(r: Region, axis: Axis, thickness: number) {
  const { start, end, startWall, endWall } = extent(r, axis);
  return end - start - (Number(startWall) + Number(endWall)) * thickness / 2;
}

function visit(s: Space, region: Region, fn: (node: Space, path: SpacePath, region: Region) => void, path: SpacePath = []) {
  fn(s, path, region);
  if (s.kind === 'space') return;
  const [first, second] = divide(region, s.axis, extent(region, s.axis).start + s.at);
  visit(s.first, first, fn, [...path, 'first']);
  visit(s.second, second, fn, [...path, 'second']);
}

export function countSpaces(s: Space): number {
  return s.kind === 'space' ? 1 : countSpaces(s.first) + countSpaces(s.second);
}

const bits = new Float64Array(1);
const words = new BigInt64Array(bits.buffer);
function nextFloat(value: number, direction: 1 | -1) {
  if (value === 0) return direction * Number.MIN_VALUE;
  bits[0] = value;
  words[0] += (value > 0) === (direction > 0) ? 1n : -1n;
  return bits[0];
}

/** An offset with `start + result === target` exactly, so walls built from
 * different starts land on the same float. */
export function exactOffset(start: number, target: number): number {
  const d = target - start;
  if (start + d === target) return d;
  let up = d, down = d;
  for (let i = 0; i < 64; i++) {
    up = nextFloat(up, 1);
    if (start + up === target) return up;
    down = nextFloat(down, -1);
    if (start + down === target) return down;
  }
  return d;
}

/** The offset to store: a clean decimal when it lands exactly, otherwise the exact float step. */
function offset(start: number, target: number) {
  const decimal = sumDecimal(target, -start);
  return start + decimal === target ? decimal : exactOffset(start, target);
}

/** Each earlier wall nests in `first`, so every split starts at the inside edge
 * and `at` is the position itself. A chain through `second` would need
 * `previous + at === position`, which some float pairs cannot satisfy
 * (40.123456 then 120.456789 has no such `at`). */
function chain(axis: Axis, positions: readonly number[], piece: () => Space): Space {
  const build = (count: number): Space => count === 0 ? piece()
    : { kind: 'split', axis, at: offset(0, positions[count - 1]), first: build(count - 1), second: piece() };
  return build(positions.length);
}

/** Absolute wall centrelines from the inside left/front edge. */
export function gridToSpaces(columns: readonly number[], rows: readonly number[]): Space {
  return chain('x', columns, () => chain('y', rows, () => LEAF));
}

function place(s: Space, region: Region): Placed {
  if (s.kind === 'space') return s;
  const position = extent(region, s.axis).start + s.at;
  const [first, second] = divide(region, s.axis, position);
  return { kind: 'split', axis: s.axis, position, first: place(s.first, first), second: place(s.second, second) };
}

function unplace(p: Placed, region: Region): Space {
  if (p.kind === 'space') return LEAF;
  const [first, second] = divide(region, p.axis, p.position);
  return { kind: 'split', axis: p.axis, at: offset(extent(region, p.axis).start, p.position), first: unplace(p.first, first), second: unplace(p.second, second) };
}

/** Rewrite absolute positions; every `at` is rebuilt so shared lines stay exactly shared. */
function reposition(s: Space, inner: Inner, edit: (p: Placed, path: SpacePath, region: Region) => Placed): Space {
  const walk = (p: Placed, path: SpacePath, region: Region): Placed => {
    const next = edit(p, path, region);
    if (next.kind === 'space') return next;
    const [first, second] = divide(region, next.axis, next.position);
    return { ...next, first: walk(next.first, [...path, 'first'], first), second: walk(next.second, [...path, 'second'], second) };
  };
  const root = rootRegion(inner);
  return unplace(walk(place(s, root), [], root), root);
}

interface LeafRegion { path: SpacePath; region: Region }
function leafRegions(s: Space, inner: Inner): LeafRegion[] {
  const leaves: LeafRegion[] = [];
  visit(s, rootRegion(inner), (node, path, region) => { if (node.kind === 'space') leaves.push({ path, region }); });
  return leaves;
}

/** Numbered back to front, then left to right, from 1. */
export function spaceLeaves(s: Space, inner: Inner, thickness: number): SpaceLeaf[] {
  return leafRegions(s, inner)
    .sort((a, b) => b.region.y1 - a.region.y1 || a.region.x0 - b.region.x0)
    .map(({ path, region }, i) => ({
      path, number: i + 1, x0: region.x0, x1: region.x1, y0: region.y0, y1: region.y1,
      clearWidth: clear(region, 'x', thickness), clearDepth: clear(region, 'y', thickness),
    }));
}

/** Wall segments that continue each other on one line become one wall. */
export function planWalls(s: Space, inner: Inner): PlanWall[] {
  const segments: Omit<PlanWall, 'id' | 'number'>[] = [];
  visit(s, rootRegion(inner), (node, path, region) => {
    if (node.kind === 'space') return;
    segments.push({ axis: node.axis, position: extent(region, node.axis).start + node.at, ...across(region, node.axis), paths: [path] });
  });
  segments.sort((a, b) => (a.axis === b.axis ? 0 : a.axis === 'x' ? -1 : 1) || a.position - b.position);
  // Group segments into lines first: an edit can leave one line's segments 1 ulp
  // apart when their regions start from different places (no float offset lands exactly).
  const lines: (typeof segments)[] = [];
  for (const segment of segments) {
    const line = lines[lines.length - 1];
    if (line && line[0].axis === segment.axis && Math.abs(segment.position - line[0].position) <= LINE_TOLERANCE) line.push(segment);
    else lines.push([segment]);
  }
  const merged: Omit<PlanWall, 'id' | 'number'>[] = [];
  for (const line of lines) {
    let wall: Omit<PlanWall, 'id' | 'number'> | undefined;
    for (const segment of line.sort((a, b) => a.start - b.start)) {
      if (wall && Math.abs(segment.start - wall.end) <= LINE_TOLERANCE) wall = { ...wall, end: segment.end, paths: [...wall.paths, ...segment.paths] };
      else {
        if (wall) merged.push(wall);
        wall = segment;
      }
    }
    merged.push(wall!);
  }
  merged.sort((a, b) => (a.axis === b.axis ? 0 : a.axis === 'x' ? -1 : 1) || a.position - b.position || a.start - b.start);
  return merged.map((wall, i) => ({ id: `wall-${i + 1}`, number: i + 1, ...wall }));
}

/** CAD walls from the inside front-left corner: constant-X walls by X, then constant-Y walls by Y. */
export function spaceWalls(s: Space, inner: Inner, thickness: number, heightAboveFloor: number): DividerWall[] {
  return planWalls(s, inner).map(({ id, axis, position, start, end }) => axis === 'x'
    ? { id, start: { x: position, y: start }, end: { x: position, y: end }, thickness, heightAboveFloor }
    : { id, start: { x: start, y: position }, end: { x: end, y: position }, thickness, heightAboveFloor });
}

export function spacesToGrid(s: Space, inner: Inner): { columns: number[]; rows: number[] } | null {
  const walls = planWalls(s, inner);
  const full = walls.every(({ axis, start, end }) => start === 0 && end === (axis === 'x' ? inner.depth : inner.width));
  if (!full) return null;
  const line = (axis: Axis) => walls.filter((wall) => wall.axis === axis).map(({ position }) => position);
  return { columns: line('x'), rows: line('y') };
}

export function spacesIssues(s: Space, inner: Inner, thickness: number): string[] {
  const issues: string[] = [];
  if (countSpaces(s) > MAX_STORED_SPACES) issues.push(TOO_MANY_STORED);
  const tooSmall = leafRegions(s, inner).some(({ region }) => !(clear(region, 'x', thickness) >= MIN_CLEAR - TOLERANCE && clear(region, 'y', thickness) >= MIN_CLEAR - TOLERANCE));
  if (tooSmall) issues.push(TOO_SMALL);
  return issues;
}

function replaceAt(s: Space, path: SpacePath, replacement: Space): Space {
  if (!path.length) return replacement;
  if (s.kind === 'space') return s;
  const [step, ...rest] = path;
  return { ...s, [step]: replaceAt(s[step], rest, replacement) };
}

function findNode(s: Space, inner: Inner, path: SpacePath) {
  const key = keyOf(path);
  let found: { node: Space; region: Region } | undefined;
  visit(s, rootRegion(inner), (node, nodePath, region) => { if (keyOf(nodePath) === key) found = { node, region }; });
  return found;
}

/** Room for a new wall at `position` across a leaf, on both sides. */
function fits(region: Region, axis: Axis, thickness: number, position: number) {
  const { start, end, startWall, endWall } = extent(region, axis);
  const half = thickness / 2;
  return position - half - (start + (startWall ? half : 0)) >= MIN_CLEAR - TOLERANCE
    && end - (endWall ? half : 0) - (position + half) >= MIN_CLEAR - TOLERANCE;
}

const split = (axis: Axis, at: number): Space => ({ kind: 'split', axis, at, first: LEAF, second: LEAF });

/** Halve a space at its clear centre. */
export function splitSpace(s: Space, inner: Inner, thickness: number, path: SpacePath, axis: Axis): Space | null {
  if (countSpaces(s) >= MAX_SPACES) return null;
  const found = findNode(s, inner, path);
  if (!found || found.node.kind !== 'space') return null;
  const { start, end, startWall, endWall } = extent(found.region, axis);
  const half = over(exact(thickness), exact(2));
  const clearStart = startWall ? plus(exact(start), half) : exact(start);
  const clearEnd = endWall ? minus(exact(end), half) : exact(end);
  const centre = exactToNumber(over(plus(clearStart, clearEnd), exact(2)));
  if (!fits(found.region, axis, thickness, centre)) return null;
  return replaceAt(s, path, split(axis, offset(start, centre)));
}

/** A wall across the whole box: every space the line crosses is split. */
export function addFullWall(s: Space, inner: Inner, thickness: number, axis: Axis, position: number): Space | null {
  if (!Number.isFinite(position)) return null;
  const crossed = leafRegions(s, inner).filter(({ region }) => {
    const { start, end } = extent(region, axis);
    return start < position && position < end;
  });
  if (!crossed.length || countSpaces(s) + crossed.length > MAX_SPACES) return null;
  if (!crossed.every(({ region }) => fits(region, axis, thickness, position))) return null;
  return crossed.reduce((tree, { path, region }) => replaceAt(tree, path, split(axis, offset(extent(region, axis).start, position))), s);
}

function wallSplits(s: Space, inner: Inner, wall: PlanWall) {
  return wall.paths.map((path) => findNode(s, inner, path))
    .filter((found): found is { node: Split; region: Region } => found?.node.kind === 'split' && found.node.axis === wall.axis);
}

/** How far a wall can move before a space beside it is under 0.6 mm clear. */
export function wallBounds(s: Space, inner: Inner, thickness: number, wall: PlanWall): { min: number; max: number } {
  let min = -Infinity, max = Infinity;
  for (const { node, region } of wallSplits(s, inner, wall)) {
    const { start, end, startWall, endWall } = extent(region, node.axis);
    const [firstRegion, secondRegion] = divide(region, node.axis, start + node.at);
    const before: number[] = [], after: number[] = [];
    const collect = (into: number[]) => (child: Space, _path: SpacePath, childRegion: Region) => {
      if (child.kind === 'split' && child.axis === node.axis) into.push(extent(childRegion, node.axis).start + child.at);
    };
    visit(node.first, firstRegion, collect(before));
    visit(node.second, secondRegion, collect(after));
    const half = thickness / 2;
    min = Math.max(min, before.length ? sumDecimal(Math.max(...before), thickness, MIN_CLEAR) : sumDecimal(start, startWall ? half : 0, MIN_CLEAR, half));
    max = Math.min(max, after.length ? sumDecimal(Math.min(...after), -thickness, -MIN_CLEAR) : sumDecimal(end, endWall ? -half : 0, -MIN_CLEAR, -half));
  }
  return { min, max };
}

/** Move one wall (all its segments); every other wall keeps its position. */
export function moveWall(s: Space, inner: Inner, thickness: number, wall: PlanWall, position: number): Space {
  if (!Number.isFinite(position) || !wall.paths.length) return s;
  const { min, max } = wallBounds(s, inner, thickness, wall);
  const target = Math.min(max, Math.max(min, position));
  const keys = new Set(wall.paths.map(keyOf));
  return reposition(s, inner, (p, path) => p.kind === 'split' && keys.has(keyOf(path)) ? { ...p, position: target } : p);
}

/** Join the spaces on both sides: each segment's split keeps the side with more spaces (tie: first). */
export function removeWall(s: Space, inner: Inner, wall: PlanWall): Space {
  const keys = new Set(wall.paths.map(keyOf));
  // Positions are taken before the structure changes, then each kept wall is re-anchored.
  const root = rootRegion(inner);
  const positions = new Map<string, number>();
  visit(s, root, (node, path, region) => { if (node.kind === 'split') positions.set(keyOf(path), extent(region, node.axis).start + node.at); });
  const placeKept = (node: Space, path: SpacePath): Placed => {
    if (node.kind === 'space') return node;
    if (keys.has(keyOf(path))) {
      const side = countSpaces(node.second) > countSpaces(node.first) ? 'second' : 'first';
      return placeKept(node[side], [...path, side]);
    }
    return { kind: 'split', axis: node.axis, position: positions.get(keyOf(path))!, first: placeKept(node.first, [...path, 'first']), second: placeKept(node.second, [...path, 'second']) };
  };
  return unplace(placeKept(s, []), root);
}

/** Space each run of same-direction walls evenly (exact fractions), then do the same inside each piece. */
export function equaliseSpaces(s: Space, inner: Inner, thickness: number): Space {
  const half = over(exact(thickness), exact(2));
  const equalise = (p: Placed, region: Region): Placed => {
    if (p.kind === 'space') return p;
    const axis = p.axis;
    const pieces = (node: Placed): number => node.kind === 'split' && node.axis === axis ? pieces(node.first) + pieces(node.second) : 1;
    const count = pieces(p);
    const { start, end, startWall, endWall } = extent(region, axis);
    const clearStart: Exact = startWall ? plus(exact(start), half) : exact(start);
    const clearEnd: Exact = endWall ? minus(exact(end), half) : exact(end);
    const each = over(minus(minus(clearEnd, clearStart), times(exact(count - 1), exact(thickness))), exact(count));
    const walls = Array.from({ length: count - 1 }, (_, i) => exactToNumber(plus(clearStart, plus(times(exact(i + 1), each), times(exact(i + 0.5), exact(thickness))))));
    let wallIndex = 0, pieceIndex = 0;
    const walk = (node: Placed): Placed => {
      if (node.kind === 'split' && node.axis === axis) {
        const first = walk(node.first);
        const position = walls[wallIndex++];
        return { ...node, position, first, second: walk(node.second) };
      }
      const i = pieceIndex++;
      const from = i === 0 ? start : walls[i - 1], to = i === count - 1 ? end : walls[i];
      const piece: Region = axis === 'x'
        ? { ...region, x0: from, x1: to, left: i > 0 || region.left, right: i < count - 1 || region.right }
        : { ...region, y0: from, y1: to, front: i > 0 || region.front, back: i < count - 1 || region.back };
      return equalise(node, piece);
    };
    return walk(p);
  };
  const root = rootRegion(inner);
  return unplace(equalise(place(s, root), root), root);
}

/** Scale every wall position with the inside size, as exact fractions. */
export function resizeSpaces(s: Space, before: Inner, after: Inner): Space {
  const scale = (p: Placed): Placed => {
    if (p.kind === 'space') return p;
    const [from, to] = p.axis === 'x' ? [before.width, after.width] : [before.depth, after.depth];
    return { ...p, position: exactToNumber(over(times(exact(p.position), exact(to)), exact(from))), first: scale(p.first), second: scale(p.second) };
  };
  return unplace(scale(place(s, rootRegion(before))), rootRegion(after));
}

/** The smallest inside size that keeps every space 0.6 mm clear when walls scale with it. */
export function spacesMinimumInner(s: Space, inner: Inner, thickness: number): Inner {
  const need = (region: Region, axis: Axis, size: number) => {
    const { start, end, startWall, endWall } = extent(region, axis);
    return size * (MIN_CLEAR + (Number(startWall) + Number(endWall)) * thickness / 2) / (end - start);
  };
  const leaves = leafRegions(s, inner);
  return {
    width: Math.max(...leaves.map(({ region }) => need(region, 'x', inner.width))),
    depth: Math.max(...leaves.map(({ region }) => need(region, 'y', inner.depth))),
  };
}

/** Snap a dragged wall to the equal position when close, otherwise to `step`, within bounds. */
export function snapPosition(raw: number, bounds: { min: number; max: number }, options: { step: number; equalAt?: number }): number {
  const { step, equalAt } = options;
  const snapped = equalAt !== undefined && Math.abs(raw - equalAt) <= EQUAL_SNAP ? equalAt : exactToNumber(times(exact(step), exact(Math.round(raw / step))));
  return Math.min(bounds.max, Math.max(bounds.min, snapped));
}
