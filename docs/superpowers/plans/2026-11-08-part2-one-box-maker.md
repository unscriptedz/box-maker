# Part 2 — One box maker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the three design types (Storage Box, Storage Organiser, Name Organiser) with one **Box** made in four steps (① Size ② Compartments ③ Front ④ Download), with free split compartments, one My designs list, a version 2 design file, a black-and-white look and the name **Script's Boxes** — without losing or changing anything the owner saved.

**Architecture:** A new headless generator `box` (`src/generators/box/`) owns the Box model, the split tree, conversions from the three old parameter types, a strict schema and a CAD dispatcher that calls the *unchanged* proven builders (`buildBox`, `buildTrayWithWalls`, `buildNameOrganiser`) so old designs keep their exact STL bytes; only rounded boxes with walls get a new composed builder. One `StudioModule<Box>` plugs into the existing `DesignStudio`, which gains optional steps. The new studio is reachable at `/?box` until Task 12 makes it the only design type, so the old UI and its browser tests keep working after every task. Old libraries are read through a merging storage adapter that never writes old keys.

**Tech Stack:** TypeScript, React 19, Vite, three.js, manifold-3d (CrossSection/Manifold), Vitest (node), Playwright, Tauri 2 desktop.

**Spec:** `docs/superpowers/specs/2026-11-08-scripts-boxes-redesign-design.md` (Part 2, plus "Look and name" and "Saved work"). Research: `docs/superpowers/research/2026-11-08-competitor-research.md` ("Part 2").

**Start condition:** Part 1 (`docs/superpowers/plans/2026-11-08-part1-name-front-shapes.md`) is finished and committed on `feature/scripts-boxes`. Before Task 2, re-read the name organiser's public API and use it as it is: `NameOrganiserParameters`, `DEFAULT_NAME_ORGANISER`, `PLAQUE_DEFAULTS`, `parseNameOrganiserParameters`, `buildNameOrganiser` (`generate.ts`), `validateNameOrganiser`, `trayLength`, `trayHeight`, `toTray`, `nameMetrics`, `effectiveCornerRadius`, `NAME_RANGES` (`layout.ts`), `NAME_HELP` (`help.ts`), `blockPrintInstructions`, `plaquePrintInstructions` (`NameOrganiserEditor.tsx`). Part 2 wraps these; it never changes name organiser geometry.

## Global Constraints

Hard constraints (verbatim from the owner's brief):

- Tauri `identifier` stays `studio.formbox.designer`; all existing localStorage keys are read and never deleted or rewritten; new designs save under a new key.
- Storage Box and Storage Organiser STL fixtures stay byte-identical after conversion through the new Box model (verify:stl).
- New file format `formbox-box` version 2; import accepts the three old version-1 formats.
- Split tree type exactly as in the spec; walls ≥ 0.6 mm clear apart; ≤ 40 spaces.
- Black-and-white theme, no orange; dark variant via prefers-color-scheme; preview in neutral greys.
- App name "Script's Boxes" in page title, header, help, docs, Tauri productName and window title.
- Polygon boxes skip Compartments and Front.
- Files are CRLF — implementers use the Edit tool or node scripts.
- Full vitest takes 10+ minutes.

Project rules for this plan:

- Old keys (read only, never written, never removed): `formbox.designs.v1`, `formbox.draft.v1`, `formbox.organisers.v1`, `formbox.organiser-draft.v1`, `formbox.name-organisers.v1`, `formbox.name-organiser-draft.v1`, `formbox.active-generator.v1`. New keys: `formbox.boxes.v1` (library, `{ version: 1, designs }` envelope from `createDesignStorage`), `formbox.box-draft.v1`, `formbox.boxes.hidden.v1` (`{ version: 1, ids: string[] }`, old entries the owner deleted), `formbox.printer.v1` (chosen printer). The key suffix is the envelope version, as for the existing keys.
- Internal names stay so nothing else changes: the `formbox-box` format id, `.formbox.json` file extension, npm package `formbox`, Cargo crate `formbox`/`formbox_lib`, service-worker cache prefix, and the STL header text `FORMBOX binary STL | coordinates in millimetres | Z up` in `src/geometry/stl.ts` (it is part of every fixture's bytes — never edit it).
- Do not change `src/generators/storage-box/generate.ts`, `src/generators/storage-organiser/generate.ts`, `layout.ts` (organiser) or any name organiser geometry file. The Box dispatcher calls them.
- Name organiser STL fixtures must also build byte-identically through the Box path; this is checked by comparing against the name organiser generator in the same test run (not against saved hashes, which Part 1 owns).
- Every task keeps the app working: the old three-type studio stays the default at `/` until Task 12; the new studio is at `/?box`.
- Conventional Commits, each ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never push; never rewrite history. Commands run from `D:\stl box maker` in PowerShell (`npx.cmd`, `npm.cmd`).
- Before each commit: the task's own Vitest files, `npx.cmd tsc -b`, and the task's Playwright specs (after `npm.cmd run build`, because Playwright serves `dist` through `vite preview`). Run the **full** `npx.cmd vitest run` (10+ minutes — run it in the background with a 15-minute timeout) at Tasks 3, 12 and 14, and `npm.cmd run verify:stl` at Tasks 3, 12, 13 and 14. Report any check that could not be run; never claim an unrun check passed.
- Tauri cannot be built on this machine (no local Rust): Tauri config changes are checked by a Vitest test that reads `src-tauri/tauri.conf.json`; say so in the completion summary.

## Review Focus

1. **Byte identity through the Box path.** Wall order (front-to-back walls by X, then side-to-side walls by Y), exact float wall positions (`exactOffset`), the builder choice from `origin`, and optional-field presence (`heightMode`, `sideHeights`). Tests in Tasks 1 and 3.
2. **Old storage is never written.** Every write path — `saveDesign`, `deleteDesign`, `saveDraft`, `assertLibraryWritable`, and `App`'s `formbox.active-generator.v1` write — must leave the seven old keys byte-identical. Tests in Tasks 5 and 12.
3. **Split-tree edits keep other walls still.** Moving, removing, equalising and resizing must not shift walls that were not touched, and walls on one line must stay one wall afterwards. Tests in Task 1, e2e in Task 8.
4. **Name fronts wrap the name organiser.** A changed name or font changes the fitted width; walls must rescale, the layout must stay a grid, and Undo must restore everything. Tests in Tasks 3 and 9.
5. **Untrusted input.** Imported files, old-format files and `#design=` links all go through the strict schema, the 64 KiB limit, the CAD preflight and the import review. Tests in Tasks 4 and 11.
6. **Theme contrast in both colour schemes**, including disabled buttons and errors. Test in Task 14.

## Rulings on spec ambiguities

These are decided here so tasks agree; the final report lists them for the owner.

Owner review 2026-11-08: plan approved ("everything seems good"). The owner prints on a Bambu Lab P1S, so the
A1/P1S/X1C (256 × 256 mm) preset stays the default. The 40-space editing limit, the 180 × 120 × 35 mm 2 × 3 default
and the combination rules below are accepted.

- **Split axis and `at`.** `axis: 'x'` measures `at` along X (left → right), so its wall runs front to back; `axis: 'y'` measures along Y (front → back), so its wall runs side to side. `at` is the wall **centreline** in mm from the parent region's start edge. A region's edges are the inside faces of the outer walls or the centrelines of its bounding walls. `first` is the left/front part, `second` the right/back part.
- **Walls on one line are one wall** in the plan editor (drag, remove, label), even when the tree stores them as several splits.
- **The 40-space limit is an editing limit.** Splits stop at 40 spaces. Old organisers could have up to 20 × 20 = 400 spaces; such designs still open and print unchanged (the schema accepts up to 400), and the Compartments step says "This design has N spaces. New layouts allow up to 40: you can move and remove walls, but not add more." This keeps "nothing the owner saved is lost" and the 40 limit for everything made in the box maker.
- **Removing a wall** joins the two sides; if both sides contain walls, the side with more spaces keeps its walls, stretched across the joined space (tie: `first`). Walls keep their absolute positions.
- **Moving a wall** keeps every other wall at its absolute position (nested `at` values are re-based).
- **`origin`** (`'box' | 'storage-box' | 'storage-organiser' | 'name-organiser'`) is kept in the Box and in v2 files. It only chooses the proven builder for ambiguous solids (an open rectangular box fits both old builders) so imported designs keep their STL bytes.
- **Name fronts need a grid** (walls that run the whole width or depth), because the name organiser builds grids. With a front, the plan's **+** adds a wall across the whole box. Rows/columns stay within the name organiser's 20 limit.
- **Shapes and fronts.** Block letters need square corners (option disabled with a reason). A plaque on a Rounded box uses the name organiser's rounded-back box (front corners hidden behind the plate). Rounded boxes *without* a front may have compartments (new composed builder, walls clipped to the corners).
- **Floor label** only on a one-space box without a front; **different wall heights** only on square boxes without a front. Otherwise a clear validation message.
- **Choosing Polygon** removes walls, the front and side heights at once; Undo brings them back.
- **Width and height with a front** follow the name (`lengthMode: 'fit'`, `trayHeightMode: 'plate'`). Typing or dragging a width/height switches that one to custom; a "Fit the name" / "Match the letters" button switches back.
- **Default new box:** the old organiser default — 180 × 120 × 35 mm, 2.4 mm walls and floor, 2 × 3 equal spaces, 1.8 mm dividers following the rim, no front.
- **Snapping:** dragging snaps to 1 mm; Shift snaps to 5 mm; Alt moves freely in 0.1 mm; within 1.5 mm of the position that makes the two neighbouring spaces equal, the wall snaps there. Keyboard: arrows 1 mm, Shift 5 mm, Alt 0.1 mm, Home/End limits.
- **Library merge:** old entries get IDs `storage-box:<id>`, `storage-organiser:<id>`, `name-organiser:<id>`. Saving an opened old design stores it under the new key with that same ID, which then hides the old copy. Deleting an old entry adds its ID to `formbox.boxes.hidden.v1`. Draft: the new draft, else the draft of the last active old type (`formbox.active-generator.v1`, default `storage-box`), converted.
- **Copy link** puts the v2 file (base64url) in `#design=`; opening a link shows the import review. It is hidden in the desktop app, where a link cannot be opened by anyone else.
- **Bed fit and grams:** presets Bambu Lab A1 mini 180³, Bambu Lab A1 / P1S / X1C 256³ (default), Prusa MK4 250 × 210 × 220, Creality Ender-3 220 × 220 × 250; a part fits when its print-orientation X × Y fits the bed either way round and its height fits. Grams = solid volume × 1.24 g/cm³ (PLA), shown as "about N g (solid)".
- **Colour:** the only chromatic colour left is the error red (`--danger*` tokens). The viewport paints parts with neutral greys and ignores generator preview colours (name organiser files untouched).
- **Part 3 room:** no field is added now; Part 3 adds an optional `sideHolder` key to `Box` and to the v2 schema's optional-key list, without a version bump.

---

### Task 1: Split tree core

**Files:**
- Create: `src/generators/box/spaces.ts`
- Test: `tests/box-spaces.test.ts`

**Interfaces:**
- Consumes: `DividerWall` (type) from `src/generators/storage-organiser/parameters.ts`; `exact`, `over`, `times`, `plus`, `minus`, `exactToNumber`, `sumDecimal` from `src/components/ui/precision.ts`.
- Produces:
  ```ts
  export type Space = { kind: 'space' } | { kind: 'split'; axis: 'x' | 'y'; at: number /* mm from the start of the parent */; first: Space; second: Space };
  export type SpacePath = readonly ('first' | 'second')[];
  export interface Inner { width: number; depth: number }            // inside size: X, Y
  export interface SpaceLeaf { path: SpacePath; number: number; x0: number; x1: number; y0: number; y1: number; clearWidth: number; clearDepth: number }
  export interface PlanWall { id: string; number: number; axis: 'x' | 'y'; position: number; start: number; end: number; paths: readonly SpacePath[] }
  export const MAX_SPACES = 40;          // editing limit: splits stop here
  export const MAX_STORED_SPACES = 400;  // old 20 × 20 organisers still open
  export const MIN_CLEAR = 0.6; export const EQUAL_SNAP = 1.5;
  export const LEAF: Space;
  export function countSpaces(s: Space): number;
  export function exactOffset(start: number, target: number): number;          // start + result === target exactly
  export function gridToSpaces(columns: readonly number[], rows: readonly number[]): Space;  // absolute centrelines from the inside left/front edge
  export function spacesToGrid(s: Space, inner: Inner): { columns: number[]; rows: number[] } | null;
  export function spaceLeaves(s: Space, inner: Inner, thickness: number): SpaceLeaf[];   // numbered back-to-front, left-to-right from 1
  export function planWalls(s: Space, inner: Inner): PlanWall[];                        // segments on one line merged; id `wall-<number>`
  export function spaceWalls(s: Space, inner: Inner, thickness: number, heightAboveFloor: number): DividerWall[];
  export function spacesIssues(s: Space, inner: Inner, thickness: number): string[];
  export function splitSpace(s: Space, inner: Inner, thickness: number, path: SpacePath, axis: 'x' | 'y'): Space | null;
  export function addFullWall(s: Space, inner: Inner, thickness: number, axis: 'x' | 'y', position: number): Space | null;
  export function wallBounds(s: Space, inner: Inner, thickness: number, wall: PlanWall): { min: number; max: number };
  export function moveWall(s: Space, inner: Inner, thickness: number, wall: PlanWall, position: number): Space;
  export function removeWall(s: Space, inner: Inner, wall: PlanWall): Space;
  export function equaliseSpaces(s: Space, inner: Inner, thickness: number): Space;
  export function resizeSpaces(s: Space, before: Inner, after: Inner): Space;
  export function spacesMinimumInner(s: Space, inner: Inner, thickness: number): Inner;
  export function snapPosition(raw: number, bounds: { min: number; max: number }, options: { step: number; equalAt?: number }): number;
  ```
- Messages: `'A box can have at most 40 spaces.'` (reason shown on disabled split buttons), `'A box can have at most 400 spaces.'` (`spacesIssues`, only reachable through edited files), `'Each space needs at least 0.6 mm of clear room between walls.'`

- [ ] **Step 1: Write failing tests** in `tests/box-spaces.test.ts`:

```ts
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
```

- [ ] **Step 2: Run** `npx.cmd vitest run tests/box-spaces.test.ts` — expect FAIL (module missing).
- [ ] **Step 3: Implement** `spaces.ts`:
  - Regions carry `x0, x1, y0, y1` and which edges are walls. A split at `at` puts its wall at `start + at` (exact float sum); `first` gets `[start, wall]`, `second` `[wall, end]`.
  - `exactOffset`: `d = target − start`; if `start + d !== target`, step `d` one float at a time (bit-level `nextUp`/`nextDown` through a `Float64Array`/`BigInt64Array` view) up to 64 steps each way. For `0 ≤ start < target` an exact offset always exists; if none is found (only for invalid layouts, which validation then rejects) return `target − start`. Never throw.
  - `gridToSpaces`: an x-chain over the columns (each next split in `second`, `at = exactOffset(previousWall, x)`), each column piece a y-chain over the rows built the same way. No inner size is needed.
  - `spaceWalls`: collect one segment per split across its region, merge segments with the same axis and exactly equal position whose ends touch exactly, then emit `axis: 'x'` walls (constant X, `start.y < end.y`) sorted by X then start, followed by `axis: 'y'` walls sorted by Y then start. IDs `wall-1…`. Coordinates are from the inside front-left corner, as `buildTrayWithWalls` expects. `planWalls` uses the same merge and keeps the contributing paths.
  - Clearance: a leaf's clear size is its span minus `thickness / 2` for each edge that is a wall. `wallBounds` = (largest same-axis wall position in the `first` sides of the group + `thickness + 0.6`, or region start + edge allowance + `0.6 + thickness / 2`) to (the mirror on the `second` side), intersected over the group's splits, with `sumDecimal`.
  - `moveWall`/`removeWall`/`equaliseSpaces`/`resizeSpaces` work on **absolute** positions: compute the new absolute position of every split, then rebuild each `at` with `exactOffset(newStart, newAbsolute)`, so walls that shared a position still share it exactly. When the clean decimal `sumDecimal(newAbsolute, −newStart)` already lands exactly, prefer it (clean JSON).
  - `removeWall` replaces each split of the group with the child that has more spaces (tie: `first`). `equaliseSpaces`: for each split, flatten its run of same-axis splits into pieces and space them evenly with exact fractions (like `editablePositions`), then recurse into the pieces. `resizeSpaces`: absolute X positions × `after.width / before.width` (exact fractions), same for Y. `spacesMinimumInner`: per axis, `max(inner × (0.6 + wall material) / leaf span)` over leaves.
  - `addFullWall` splits every leaf the line crosses (fails with `null` if any piece would be under 0.6 mm or the count would pass `MAX_SPACES`). `splitSpace` splits at the clear centre with an exact decimal and fails at `MAX_SPACES`. `spacesIssues` checks leaf clearance and `MAX_STORED_SPACES`.
  - `snapPosition`: if `equalAt` is within `EQUAL_SNAP`, return it; otherwise round to `step` with exact decimals; clamp to bounds.
- [ ] **Step 4: Run** `npx.cmd vitest run tests/box-spaces.test.ts` — PASS; `npx.cmd tsc -b` — PASS.
- [ ] **Step 5: Commit** `feat: add the box split tree for compartments`

---

### Task 2: Box model, conversions and strict schema

**Files:**
- Create: `src/generators/box/model.ts`, `src/generators/box/convert.ts`, `src/generators/box/parameters.ts`, `src/generators/box/schema.ts`
- Test: `tests/box-convert.test.ts`, `tests/box-schema.test.ts`

**Interfaces:**
- Consumes: Task 1; `BoxParameters`, `DEFAULT_PARAMETERS` (storage box); `OrganiserParameters`, `TrayDimensions`, `DividerWall`, `DEFAULT_ORGANISER`, `storageOrganiserDescriptor`; `dividerPositions`, `lowestSideHeight` (organiser layout); `NameOrganiserParameters`, `DEFAULT_NAME_ORGANISER`, `trayLength`, `trayHeight`, `toTray`, `nameMetrics` (name organiser); `plainRecord`, `finiteNumber`, `enumChoice`, `singleLineText` (`src/designs/validation.ts`); `FONT_IDS`.
- Produces (`model.ts`, UI-safe — no Manifold import):
  ```ts
  export type BoxOutline = 'rectangle' | 'rounded' | 'polygon';
  export type BoxSide = 'front' | 'back' | 'left' | 'right';
  export type BoxOrigin = 'box' | 'storage-box' | 'storage-organiser' | 'name-organiser';
  export interface BoxShape { outline: BoxOutline; cornerRadius: number; polygonSides: number }
  export interface BoxDividers { thickness: number; height: number; heightMode?: 'tray' | 'custom' }
  export interface BoxLabel { text: string; mode: 'raised' | 'engraved'; size: number; depth: number }
  export type FrontStyle = 'block' | 'plaque';
  export type NameFront = { style: FrontStyle } & Omit<NameOrganiserParameters, 'frontStyle' | 'trayDepth' | 'trayHeight' | 'trayLength' | 'wallThickness' | 'floorThickness' | 'layout' | 'boxShape' | 'cornerRadius'>;
  export type BoxFront = { style: 'none' } | NameFront;
  export interface Box {
    origin: BoxOrigin; shape: BoxShape;
    width: number; depth: number; height: number;          // exterior X, Y, Z; with a fitted front, width/height mirror the fitted size
    wallThickness: number; floorThickness: number;
    sideHeights?: Record<BoxSide, number>;
    spaces: Space; dividers: BoxDividers; label: BoxLabel; front: BoxFront;
    // Part 3 adds `sideHolder?` as an optional key.
  }
  export const NAME_FRONT_KEYS: readonly Exclude<keyof NameFront, 'style'>[];  // exhaustive (compile-time check)
  export function hasFront(box: Box): box is Box & { front: NameFront };
  export function frontParameters(box: Box & { front: NameFront }): NameOrganiserParameters; // layout = grid of the walls, or 1 × 1 when not a grid (sizes only)
  export function boxSize(box: Box): { width: number; depth: number; height: number };      // fitted width/height for fronts
  export function boxInner(box: Box): Inner;
  export function dividerHeightAboveFloor(box: Box): number;  // 'tray' → lowest side − floor, else dividers.height
  export function boxMeasurements(box: Box): readonly [number, number, number];             // overall, incl. the front
  export function editBox(before: Box, after: Box): Box;      // rescales walls when the inside size changes; syncs fitted width/height
  export function setShape(box: Box, outline: BoxOutline): Box; // polygon: LEAF spaces, no front, no side heights; rounded: no side heights
  ```
- Produces (`convert.ts`):
  ```ts
  export class BoxConversionError extends Error {}
  export function fromStorageBox(p: BoxParameters): Box;            // origin 'storage-box', spaces LEAF, dividers = DEFAULT_ORGANISER.layout values + heightMode 'tray'
  export function fromOrganiser(p: OrganiserParameters): Box;       // origin 'storage-organiser', DORMANT shape/label, heightMode/sideHeights only when present
  export function fromNameOrganiser(p: NameOrganiserParameters): Box; // origin 'name-organiser'
  export function toStorageBoxParameters(box: Box): BoxParameters;  // throws unless one space, no side heights, no front
  export function toTrayDimensions(box: Box): TrayDimensions;
  export function boxWalls(box: Box): DividerWall[];                // spaceWalls(spaces, boxInner, dividers.thickness, dividerHeightAboveFloor)
  export function toNameOrganiserParameters(box: Box): NameOrganiserParameters; // throws unless a front, a grid and not a polygon
  ```
- Produces (`parameters.ts`): `DEFAULT_BOX: Box` (= `fromOrganiser(storageOrganiserDescriptor.createDefaultParameters())` with `origin: 'box'`), `boxDescriptor = { id: 'box', createDefaultParameters: (): Box => structuredClone(DEFAULT_BOX) }`.
- Produces (`schema.ts`): `parseBoxParameters(value: unknown): Box` (strict: exact keys at every level; optional keys only `sideHeights`, `dividers.heightMode`; spaces recursive, counting leaves while parsing and stopping past `MAX_STORED_SPACES`; error paths start with `design.parameters`), `parseStoredBox(value: unknown): Box | null`.
- Conversion details: name front width = `p.trayLength` when custom, else `trayLength(p)`; height = `p.trayHeight` when custom, else `trayHeight(p)`; outline `'rounded'` exactly when `frontStyle === 'plaque' && boxShape === 'rounded'`, else `'rectangle'`; `cornerRadius = p.cornerRadius`; spaces from `dividerPositions(toTray(p), …)`. Back: `trayLength` only when custom; `boxShape = outline === 'rounded' ? 'rounded' : 'square'`; layout positions always written from the walls (same floats as before).

- [ ] **Step 1: Write failing tests.** `tests/box-convert.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import boxFixtures from '../validation/stl/manifest.json';
import organiserFixtures from '../validation/organiser-stl/manifest.json';
import nameFixtures from '../validation/name-organiser-stl/manifest.json';
import type { BoxParameters } from '../src/generators/storage-box/parameters';
import type { OrganiserParameters } from '../src/generators/storage-organiser/parameters';
import { resolveGrid } from '../src/generators/storage-organiser/layout';
import { parseNameOrganiserParameters } from '../src/generators/name-organiser/schema';
import { effectiveCornerRadius, toTray } from '../src/generators/name-organiser/layout';
import { boxWalls, fromNameOrganiser, fromOrganiser, fromStorageBox, toNameOrganiserParameters, toStorageBoxParameters, toTrayDimensions, BoxConversionError } from '../src/generators/box/convert';
import { NAME_FRONT_KEYS, setShape } from '../src/generators/box/model';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { countSpaces, LEAF } from '../src/generators/box/spaces';

const strip = ({ id: _id, ...wall }: { id: string }) => wall;
const nameCases = [...new Map(nameFixtures.map(({ parameters }) => [JSON.stringify(parameters), parameters])).values()];

describe('Box conversions', () => {
  it('converts every Storage Box fixture to a Box and back without change', () => {
    for (const { parameters } of boxFixtures) expect(toStorageBoxParameters(fromStorageBox(parameters as BoxParameters))).toEqual(parameters);
  });
  it('turns an organiser into a box whose walls match the organiser grid', () => {
    for (const { parameters } of organiserFixtures) {
      const p = parameters as OrganiserParameters, box = fromOrganiser(p);
      expect(box.origin).toBe('storage-organiser');
      expect(toTrayDimensions(box)).toEqual({ length: p.length, width: p.width, height: p.height, wallThickness: p.wallThickness, floorThickness: p.floorThickness, ...(p.sideHeights ? { sideHeights: p.sideHeights } : {}) });
      expect(boxWalls(box).map(strip)).toEqual(resolveGrid(p).map(strip));
      expect(Object.hasOwn(box.dividers, 'heightMode')).toBe(p.layout.heightMode !== undefined);
    }
  });
  it('keeps every name front setting of a name organiser', () => {
    for (const parameters of nameCases) {
      const p = parseNameOrganiserParameters(parameters);
      const back = toNameOrganiserParameters(fromNameOrganiser(p));
      for (const key of NAME_FRONT_KEYS) expect(back[key], key).toEqual(p[key]);
      expect(back.frontStyle).toBe(p.frontStyle);
      expect(effectiveCornerRadius(back)).toBe(effectiveCornerRadius(p));
      expect(resolveGrid(toTray(back))).toEqual(resolveGrid(toTray(p)));
    }
  });
  it('opens a name organiser saved with a cloud box as a plaque on the rounded-back box', () => {
    const p = parseNameOrganiserParameters({ ...nameCases[0], frontStyle: 'plaque', boxShape: 'cloud' });
    const box = fromNameOrganiser(p);
    expect(box.shape.outline).toBe('rounded');
    expect(box.front.style).toBe('plaque');
  });
  it('refuses to turn a box with walls into a Storage Box', () => {
    expect(() => toStorageBoxParameters(DEFAULT_BOX)).toThrow(BoxConversionError);
  });
  it('starts new boxes as a 180 × 120 × 35 mm box with six spaces and no front', () => {
    expect([DEFAULT_BOX.width, DEFAULT_BOX.depth, DEFAULT_BOX.height]).toEqual([180, 120, 35]);
    expect(countSpaces(DEFAULT_BOX.spaces)).toBe(6);
    expect(DEFAULT_BOX).toMatchObject({ origin: 'box', front: { style: 'none' }, dividers: { heightMode: 'tray' } });
  });
  it('choosing Polygon removes walls, the name front and side heights', () => {
    const named = fromNameOrganiser(parseNameOrganiserParameters(nameCases[0]));
    const polygon = setShape({ ...named, sideHeights: { front: 30, back: 35, left: 35, right: 35 } }, 'polygon');
    expect(polygon).toMatchObject({ shape: { outline: 'polygon' }, spaces: LEAF, front: { style: 'none' } });
    expect(polygon).not.toHaveProperty('sideHeights');
  });
});
```

`tests/box-schema.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { parseBoxParameters, parseStoredBox } from '../src/generators/box/schema';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { fromNameOrganiser } from '../src/generators/box/convert';
import { DEFAULT_NAME_ORGANISER } from '../src/generators/name-organiser/parameters';
import { gridToSpaces } from '../src/generators/box/spaces';

const json = <T>(value: T): T => JSON.parse(JSON.stringify(value));

describe('Box schema', () => {
  it('reads a plain box and a name-front box back exactly', () => {
    for (const box of [DEFAULT_BOX, fromNameOrganiser(DEFAULT_NAME_ORGANISER)]) expect(parseBoxParameters(json(box))).toEqual(box);
  });
  it('keeps optional side heights and divider height mode only when present', () => {
    const { heightMode: _mode, ...dividers } = DEFAULT_BOX.dividers;
    expect(parseBoxParameters(json({ ...DEFAULT_BOX, dividers })).dividers).not.toHaveProperty('heightMode');
    const stepped = { ...DEFAULT_BOX, height: 40, sideHeights: { front: 20, back: 40, left: 30, right: 30 } };
    expect(parseBoxParameters(json(stepped)).sideHeights).toEqual(stepped.sideHeights);
  });
  it.each([
    ['top level', { ...DEFAULT_BOX, extra: 1 }, 'design.parameters contains an unsupported field: extra.'],
    ['shape', { ...DEFAULT_BOX, shape: { ...DEFAULT_BOX.shape, colour: 'red' } }, 'design.parameters.shape contains an unsupported field: colour.'],
    ['space', { ...DEFAULT_BOX, spaces: { kind: 'space', at: 3 } }, 'design.parameters.spaces contains an unsupported field: at.'],
    ['front', { ...DEFAULT_BOX, front: { style: 'none', name: 'A' } }, 'design.parameters.front contains an unsupported field: name.'],
  ])('rejects unknown fields in the %s', (_where, value, message) => {
    expect(() => parseBoxParameters(json(value))).toThrow(message);
  });
  it('rejects more than 400 spaces and walls without a finite position', () => {
    const many = gridToSpaces(Array.from({ length: 20 }, (_, i) => 18 * (i + 1)), Array.from({ length: 20 }, (_, i) => 18 * (i + 1)));
    expect(() => parseBoxParameters(json({ ...DEFAULT_BOX, width: 400, depth: 400, spaces: many }))).toThrow('design.parameters.spaces has more than 400 spaces.');
    expect(() => parseBoxParameters({ ...json(DEFAULT_BOX), spaces: { kind: 'split', axis: 'x', at: 'left', first: { kind: 'space' }, second: { kind: 'space' } } })).toThrow('must be a finite number');
  });
  it('returns null for unreadable stored records', () => {
    expect(parseStoredBox({ ...json(DEFAULT_BOX), front: { style: 'cloud' } })).toBeNull();
  });
});
```

- [ ] **Step 2: Run** `npx.cmd vitest run tests/box-convert.test.ts tests/box-schema.test.ts` — FAIL.
- [ ] **Step 3: Implement** the four files. `NAME_FRONT_KEYS` gets a compile-time exhaustiveness check (`type _Check = Exclude<Exclude<keyof NameFront, 'style'>, (typeof NAME_FRONT_KEYS)[number]> extends never ? true : never`). `parseNameFront` validates each key with the same rules and messages as `parseNameOrganiserParameters` (font from `FONT_IDS`, name with `singleLineText(…, 24, false)`, enums, finite numbers); every key is required in v2. `editBox`: if `boxInner` changed on either axis, `resizeSpaces(after.spaces, innerBefore, innerAfter)`; with a front in fit/plate mode, write the fitted size into `width`/`height`.
- [ ] **Step 4: Run** the two files — PASS; `npx.cmd tsc -b` — PASS.
- [ ] **Step 5: Commit** `feat: add the box model and convert the three old design types`

---

### Task 3: Box generator with byte-identical old builders, rounded compartments and combination rules

**Files:**
- Create: `src/generators/box/generate.ts`, `src/generators/box/rounded-tray.ts`, `src/generators/box/definition.ts`, `tests/helpers/legacy-random.ts` (copy `random`, `randomBox`, `randomOrganiser` from `tests/container.test.ts` unchanged)
- Modify: `src/generators/index.ts` (register `boxGenerator`)
- Test: `tests/box-generate.test.ts`

**Interfaces:**
- Consumes: Tasks 1–2; `buildBox`, `validateParameters`, `outlinePoints` (storage box); `buildTrayWithWalls`, `validateTray` (organiser); `buildNameOrganiser`, `validateNameOrganiser` (name organiser); `defineGenerator`; `extractMesh`.
- Produces:
  ```ts
  export type BoxBuilder = 'storage-box' | 'tray' | 'rounded-tray' | 'name-organiser';
  export function boxBuilder(box: Box): BoxBuilder;
  export function validateBox(box: Box): string[];
  export function buildBoxDesign(module: ManifoldModule, box: Box): GeometryMesh;
  export function buildRoundedTray(module: ManifoldModule, box: Box): GeometryMesh;   // rounded-tray.ts
  export const boxGenerator: GeneratorDefinition<Box>;                                  // definition.ts, id 'box'
  ```
- `boxBuilder`: front → `'name-organiser'`; one space, no side heights and (`outline !== 'rectangle'` or label text non-blank or `origin === 'storage-box'`) → `'storage-box'`; rectangle → `'tray'`; rounded with walls → `'rounded-tray'`.
- `validateBox` messages (exact): `'A floor label needs a box with one space. Remove the walls or clear the label.'`, `'A floor label cannot be combined with a name front.'`, `'Different wall heights need square corners.'`, `'Different wall heights cannot be combined with a name front.'`, `'Polygon boxes have one space.'`, `'Polygon boxes have no name front.'`, `'Block letters need square corners.'`, `'A name front needs walls that run the whole width or depth of the box.'`, plus `spacesIssues`, then the chosen builder's own validation (`validateParameters`; `validateTray` + divider thickness 0.6–100 mm and divider height 0.6–500 mm — always, as `validateOrganiser` does — + divider height ≤ inside height when walls exist, with the organiser's message; `validateNameOrganiser`). Rounded with walls: storage box outline checks plus the divider checks. For a converted organiser, `validateBox` must accept and reject exactly the designs `validateOrganiser` does (the seeded test checks this).
- `buildRoundedTray`: outer = `CrossSection([outlinePoints(toStorageBoxParameters-like shape)])`, cavity = outer `offset(−wall, 'Miter', 10)`, shell = outer extrude − cavity extrude raised by floor; divider rectangles from `boxWalls` extended `0.05` mm at both ends, unioned, intersected with `cavity.offset(0.05, 'Round')`, extruded `min(heightAboveFloor, height − floor − 0.05) + 0.05` from `floor − 0.05` (same constants and reasons as `roundedBackBox` in `name-organiser/box.ts`).

- [ ] **Step 1: Write failing tests** in `tests/box-generate.test.ts`:

```ts
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { initManifold, type ManifoldModule } from '../src/geometry/manifold';
import { encodeBinaryStl } from '../src/geometry/stl';
import type { GeometryMesh } from '../src/geometry/types';
import { generateGeometry } from '../src/generators';
import boxFixtures from '../validation/stl/manifest.json';
import organiserFixtures from '../validation/organiser-stl/manifest.json';
import nameFixtures from '../validation/name-organiser-stl/manifest.json';
import { nameOrganiserGenerator } from '../src/generators/name-organiser/definition';
import { parseNameOrganiserParameters } from '../src/generators/name-organiser/schema';
import type { BoxParameters } from '../src/generators/storage-box/parameters';
import type { OrganiserParameters } from '../src/generators/storage-organiser/parameters';
import { boxGenerator } from '../src/generators/box/definition';
import { boxBuilder, validateBox } from '../src/generators/box/generate';
import { fromNameOrganiser, fromOrganiser, fromStorageBox } from '../src/generators/box/convert';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { gridToSpaces, LEAF, splitSpace } from '../src/generators/box/spaces';
import { inspectStl } from './helpers/inspect-stl';
import { randomBox, randomOrganiser } from './helpers/legacy-random';

let module: ManifoldModule;
beforeAll(async () => { module = await initManifold({ wasmBinary: await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url)) }); }, 20_000);
const sha = (mesh: GeometryMesh) => createHash('sha256').update(Buffer.from(encodeBinaryStl(mesh))).digest('hex');
const nameCases = [...new Map(nameFixtures.map(({ parameters }) => [JSON.stringify(parameters), parameters])).values()];
const rounded = { ...DEFAULT_BOX, shape: { ...DEFAULT_BOX.shape, outline: 'rounded' as const, cornerRadius: 20 } };

describe('Box generator', () => {
  it('builds every Storage Box fixture byte-identically through the Box model', () => {
    for (const f of boxFixtures) expect(sha(boxGenerator.generate(module, fromStorageBox(f.parameters as BoxParameters))), f.file).toBe(f.sha256);
  });
  it('builds every Storage Organiser fixture byte-identically through the Box model', () => {
    for (const f of organiserFixtures) expect(sha(boxGenerator.generate(module, fromOrganiser(f.parameters as OrganiserParameters))), f.file).toBe(f.sha256);
  });
  it('builds name organiser parts byte-identically to the name organiser generator', () => {
    for (const p of nameCases) {
      const direct = nameOrganiserGenerator.generate(module, p);
      const viaBox = boxGenerator.generate(module, fromNameOrganiser(parseNameOrganiserParameters(p)));
      expect(viaBox.parts!.map((part) => sha(part.mesh))).toEqual(direct.parts!.map((part) => sha(part.mesh)));
    }
  }, 120_000);
  it('builds seeded random Storage Box and Organiser designs byte-identically, including their errors', () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (const [id, p, box] of [['storage-box', randomBox(seed), fromStorageBox(randomBox(seed))], ['storage-organiser', randomOrganiser(seed), fromOrganiser(randomOrganiser(seed))]] as const) {
        let expected: string, actual: string;
        try { expected = sha(generateGeometry(module, id, p)); } catch (error) { expected = String(error); }
        try { actual = sha(boxGenerator.generate(module, box)); } catch (error) { actual = String(error); }
        expect(actual.startsWith('Error') ? 'error' : actual, `${id} ${seed}`).toBe(expected.startsWith('Error') ? 'error' : expected);
      }
    }
  }, 180_000);
  it('builds the default box as one printable piece', () => {
    inspectStl(encodeBinaryStl(boxGenerator.generate(module, DEFAULT_BOX)));
  });
  it('builds a rounded box with compartments as one closed piece, walls clipped at the corners', () => {
    expect(boxBuilder(rounded)).toBe('rounded-tray');
    const mesh = boxGenerator.generate(module, rounded);
    inspectStl(encodeBinaryStl(mesh));
    expect(mesh.bounds.max[0] - mesh.bounds.min[0]).toBeCloseTo(180, 4);
    expect(mesh.volume).toBeLessThan(boxGenerator.generate(module, DEFAULT_BOX).volume);
  });
  it('builds a rounded one-space box exactly like the Storage Box', () => {
    const box = { ...rounded, spaces: LEAF };
    const legacy: BoxParameters = { outline: 'rounded', width: 180, depth: 120, height: 35, wallThickness: 2.4, floorThickness: 2.4, cornerRadius: 20, polygonSides: box.shape.polygonSides, label: '', labelMode: box.label.mode, labelSize: box.label.size, labelDepth: box.label.depth };
    expect(sha(boxGenerator.generate(module, box))).toBe(sha(generateGeometry(module, 'storage-box', legacy)));
  });
  it.each([
    ['label with walls', { ...DEFAULT_BOX, label: { ...DEFAULT_BOX.label, text: 'PENS' } }, 'A floor label needs a box with one space. Remove the walls or clear the label.'],
    ['side heights on a rounded box', { ...rounded, spaces: LEAF, sideHeights: { front: 20, back: 35, left: 35, right: 35 } }, 'Different wall heights need square corners.'],
    ['polygon with walls', { ...DEFAULT_BOX, shape: { ...DEFAULT_BOX.shape, outline: 'polygon' as const } }, 'Polygon boxes have one space.'],
    ['block letters on a rounded box', { ...fromNameOrganiser({ ...parseNameOrganiserParameters(nameCases[0]), frontStyle: 'block' }), shape: rounded.shape }, 'Block letters need square corners.'],
  ])('explains combinations it cannot build: %s', (_case, box, message) => {
    expect(validateBox(box)).toContainEqual(message);
    expect(() => boxGenerator.generate(module, box)).toThrow(message);
  });
  it('asks for full-length walls behind a name front', () => {
    const named = fromNameOrganiser(parseNameOrganiserParameters(nameCases[0]));
    const short = { ...named, spaces: splitSpace(gridToSpaces([60], []), { width: named.width - 2 * named.wallThickness, depth: named.depth - 2 * named.wallThickness }, named.dividers.thickness, ['first'], 'y')! };
    expect(validateBox(short)).toContainEqual('A name front needs walls that run the whole width or depth of the box.');
  });
});
```

- [ ] **Step 2: Run** `npx.cmd vitest run tests/box-generate.test.ts` — FAIL.
- [ ] **Step 3: Implement** `generate.ts`, `rounded-tray.ts`, `definition.ts` (`defineGenerator({ ...boxDescriptor, parseParameters: parseBoxParameters, build: buildBoxDesign })`) and register `boxGenerator` in `src/generators/index.ts` after the three existing generators. `buildBoxDesign` throws `new Error(validateBox(box).join(' '))` before building, then dispatches by `boxBuilder`. If a wall-order or float mismatch breaks a fixture hash, fix `spaceWalls`/`exactOffset` (Task 1) — never the legacy builders.
- [ ] **Step 4: Run** `npx.cmd vitest run tests/box-generate.test.ts tests/box-spaces.test.ts tests/box-convert.test.ts` — PASS. Run the full `npx.cmd vitest run` (background, ≥ 15 min timeout) — PASS. `npm.cmd run verify:stl` — PASS and `git status validation/` shows no changes. `npx.cmd tsc -b` — PASS.
- [ ] **Step 5: Commit** `feat: build boxes through the proven builders and add rounded compartments`

---

### Task 4: Design file format `formbox-box` version 2

**Files:**
- Create: `src/generators/box/file.ts`
- Modify: `src/designs/types.ts` (`DesignFileCodec` gains optional `accepts?: readonly string[]` and `sourceLabel?(format: string): string`), `src/studio/workspace.ts` (`decodeDesignFile` matches `files.format` or `files.accepts`, and returns `source?: string` from `sourceLabel`)
- Test: `tests/box-file.test.ts`

**Interfaces:**
- Consumes: Task 2 (`parseBoxParameters`, `from…`); `storageBoxFiles`, `storageOrganiserFiles`, `nameOrganiserFiles` (unchanged v1 codecs); `DESIGN_FILE_MAX_BYTES`, `plainRecord`, `singleLineText`.
- Produces: `boxFiles: DesignFileCodec<Box> & { accepts: readonly string[]; sourceLabel(format: string): string }` with `format: 'formbox-box'`, `accepts: ['formbox-design', 'formbox-organiser', 'formbox-name-organiser']`.
  - `encode(design)` → `{ format: 'formbox-box', version: 2, units: 'mm', design: { name, parameters } }`, 2-space JSON plus newline (same layout as v1).
  - `decode(contents)`: size limit, BOM, JSON; `formbox-box` requires `version: 2` (`'Unsupported design file version. This app supports version 2.'`), `units: 'mm'`, exact envelope keys, `parseBoxParameters`; an old format is decoded by its own v1 codec (its strict checks and messages unchanged) and converted with `fromStorageBox` / `fromOrganiser` / `fromNameOrganiser`.
  - `sourceLabel`: `'formbox-box'` → `"Script's Boxes design file"`, `'formbox-design'` → `'Storage Box file (older format, converted)'`, `'formbox-organiser'` → `'Storage Organiser file (older format, converted)'`, `'formbox-name-organiser'` → `'Name Organiser file (older format, converted)'`.

- [ ] **Step 1: Write failing tests** in `tests/box-file.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import boxFixtures from '../validation/stl/manifest.json';
import organiserFixtures from '../validation/organiser-stl/manifest.json';
import nameFixtures from '../validation/name-organiser-stl/manifest.json';
import { boxFiles } from '../src/generators/box/file';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { fromNameOrganiser, fromOrganiser, fromStorageBox } from '../src/generators/box/convert';
import { parseNameOrganiserParameters } from '../src/generators/name-organiser/schema';
import { decodeDesignFile, type AnyStudioModule } from '../src/studio/workspace';

const v1 = (format: string, parameters: unknown) => JSON.stringify({ format, version: 1, units: 'mm', design: { name: 'Old', parameters } });
const storage = boxFixtures[5].parameters, organiser = organiserFixtures[10].parameters, named = nameFixtures[0].parameters;

describe('formbox-box version 2 files', () => {
  it('writes formbox-box version 2 in millimetres', () => {
    expect(JSON.parse(boxFiles.encode({ name: 'Desk', parameters: DEFAULT_BOX }))).toEqual({ format: 'formbox-box', version: 2, units: 'mm', design: { name: 'Desk', parameters: DEFAULT_BOX } });
  });
  it('reads its own files back exactly', () => {
    expect(boxFiles.decode(boxFiles.encode({ name: 'Desk', parameters: DEFAULT_BOX }))).toEqual({ name: 'Desk', parameters: DEFAULT_BOX });
  });
  it('rejects formbox-box files of another version', () => {
    expect(() => boxFiles.decode(JSON.stringify({ format: 'formbox-box', version: 1, units: 'mm', design: { name: 'Desk', parameters: DEFAULT_BOX } }))).toThrow('Unsupported design file version. This app supports version 2.');
  });
  it.each([
    ['formbox-design', storage, () => fromStorageBox(storage as never)],
    ['formbox-organiser', organiser, () => fromOrganiser(organiser as never)],
    ['formbox-name-organiser', named, () => fromNameOrganiser(parseNameOrganiserParameters(named))],
  ])('imports a version 1 %s file as a Box', (format, parameters, expected) => {
    expect(boxFiles.decode(v1(format, parameters))).toEqual({ name: 'Old', parameters: expected() });
  });
  it('keeps the strict checks of the old formats', () => {
    expect(() => boxFiles.decode(v1('formbox-design', { ...storage, colour: 'red' }))).toThrow('design.parameters contains an unsupported field: colour.');
  });
  it('enforces the 64 KiB limit and accepts a UTF-8 BOM', () => {
    expect(() => boxFiles.decode(' '.repeat(64 * 1024 + 1))).toThrow('The design file exceeds the 64 KiB size limit.');
    expect(boxFiles.decode(`\ufeff${boxFiles.encode({ name: 'Desk', parameters: DEFAULT_BOX })}`).name).toBe('Desk');
  });
  it('lets one module open all four formats and names where the file came from', () => {
    const modules = [{ files: boxFiles } as unknown as AnyStudioModule];
    for (const [format, parameters] of [['formbox-design', storage], ['formbox-organiser', organiser], ['formbox-name-organiser', named]] as const) {
      const result = decodeDesignFile(modules, v1(format, parameters));
      expect(result.module.files).toBe(boxFiles);
      expect(result.source).toBe(boxFiles.sourceLabel(format));
    }
  });
});
```

- [ ] **Step 2: Run** `npx.cmd vitest run tests/box-file.test.ts` — FAIL.
- [ ] **Step 3: Implement** `file.ts` and the two small interface/workspace changes. Old modules keep working: they have no `accepts`, and `source` is optional.
- [ ] **Step 4: Run** `npx.cmd vitest run tests/box-file.test.ts tests/workspace.test.ts tests/design-file.test.ts` — PASS; `npx.cmd tsc -b` — PASS.
- [ ] **Step 5: Commit** `feat: add the formbox-box version 2 design file`

---

### Task 5: One My designs library over the old libraries

**Files:**
- Create: `src/generators/box/library.ts`
- Test: `tests/box-library.test.ts`

**Interfaces:**
- Consumes: `createDesignStorage`; `storageBoxStorage`, `storageOrganiserStorage`, `nameOrganiserStorage` (read only); Task 2 (`parseStoredBox`, `from…`).
- Produces:
  ```ts
  export const BOX_KEYS = { library: 'formbox.boxes.v1', draft: 'formbox.box-draft.v1', hidden: 'formbox.boxes.hidden.v1' } as const;
  export const OLD_KEYS: readonly string[];   // the seven old keys listed in Global Constraints
  export interface OldLibrary { prefix: 'storage-box' | 'storage-organiser' | 'name-organiser'; storage: DesignStorage<any>; toBox(parameters: any): Box }
  export function createBoxLibrary(old: readonly OldLibrary[]): DesignStorage<Box>;
  export const boxLibrary: DesignStorage<Box>;   // with the three old libraries
  ```
- Behaviour: `loadDesigns()` = new-key designs + old designs (IDs `<prefix>:<id>`, parameters converted) that are neither hidden nor shadowed by a new-key design with the same ID; newest first; a record whose conversion throws is skipped. `saveDesign` writes only the new key. `deleteDesign(id)` deletes from the new key if present and, for a prefixed ID, adds it to the hidden list. `loadDraft()` = new draft, else the old draft of `formbox.active-generator.v1` (default `storage-box`), converted, with its ID prefixed. `saveDraft` writes only the new key.

- [ ] **Step 1: Write failing tests** in `tests/box-library.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import boxFixtures from '../validation/stl/manifest.json';
import organiserFixtures from '../validation/organiser-stl/manifest.json';
import nameFixtures from '../validation/name-organiser-stl/manifest.json';
import { BOX_KEYS, boxLibrary, OLD_KEYS } from '../src/generators/box/library';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { fromOrganiser } from '../src/generators/box/convert';

const record = (id: string, name: string, parameters: unknown, updatedAt: string) => ({ id, name, parameters, updatedAt });
let items: Map<string, string>;
const old = () => Object.fromEntries(OLD_KEYS.map((key) => [key, items.get(key) ?? null]));
beforeEach(() => {
  items = new Map([
    ['formbox.designs.v1', JSON.stringify({ version: 1, designs: [record('a', 'Desk box', boxFixtures[0].parameters, '2026-10-01T00:00:00.000Z')] })],
    ['formbox.organisers.v1', JSON.stringify({ version: 1, designs: [record('a', 'Parts tray', organiserFixtures[7].parameters, '2026-10-03T00:00:00.000Z'), { id: 'bad', name: 'Broken', parameters: { length: 'x' }, updatedAt: '2026-10-04T00:00:00.000Z' }] })],
    ['formbox.name-organisers.v1', JSON.stringify({ version: 1, designs: [record('n', 'Chloe', nameFixtures[0].parameters, '2026-10-02T00:00:00.000Z')] })],
    ['formbox.organiser-draft.v1', JSON.stringify({ version: 1, name: 'Unsaved tray', parameters: organiserFixtures[1].parameters, id: null })],
    ['formbox.active-generator.v1', 'storage-organiser'],
  ]);
  vi.stubGlobal('localStorage', { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => items.set(key, value), removeItem: (key: string) => items.delete(key) });
});

describe('one My designs library', () => {
  it('shows the three old libraries in one list, newest first, skipping unreadable records', () => {
    expect(boxLibrary.loadDesigns().map(({ id, name }) => [id, name])).toEqual([['storage-organiser:a', 'Parts tray'], ['name-organiser:n', 'Chloe'], ['storage-box:a', 'Desk box']]);
    expect(boxLibrary.loadDesigns()[0].parameters).toEqual(fromOrganiser(organiserFixtures[7].parameters as never));
  });
  it('never deletes or rewrites the old keys', () => {
    const before = old();
    boxLibrary.saveDesign(record('new', 'New box', DEFAULT_BOX, '2026-11-08T00:00:00.000Z') as never);
    boxLibrary.deleteDesign('storage-box:a');
    boxLibrary.saveDraft({ name: 'Draft', parameters: DEFAULT_BOX, id: null });
    boxLibrary.loadDesigns(); boxLibrary.loadDraft();
    expect(old()).toEqual(before);
  });
  it('saves new designs under formbox.boxes.v1', () => {
    boxLibrary.saveDesign(record('new', 'New box', DEFAULT_BOX, '2026-11-08T00:00:00.000Z') as never);
    expect(JSON.parse(items.get(BOX_KEYS.library)!).designs.map(({ id }: { id: string }) => id)).toEqual(['new']);
  });
  it('hides a deleted old design without touching its key', () => {
    boxLibrary.deleteDesign('storage-box:a');
    expect(boxLibrary.loadDesigns().map(({ id }) => id)).not.toContain('storage-box:a');
    expect(JSON.parse(items.get(BOX_KEYS.hidden)!)).toEqual({ version: 1, ids: ['storage-box:a'] });
  });
  it('lets a saved copy of an old design replace it in the list', () => {
    boxLibrary.saveDesign(record('name-organiser:n', 'Chloe (edited)', DEFAULT_BOX, '2026-11-08T00:00:00.000Z') as never);
    expect(boxLibrary.loadDesigns().filter(({ id }) => id === 'name-organiser:n').map(({ name }) => name)).toEqual(['Chloe (edited)']);
  });
  it('opens the draft of the last design type used when there is no new draft', () => {
    expect(boxLibrary.loadDraft()).toEqual({ name: 'Unsaved tray', parameters: fromOrganiser(organiserFixtures[1].parameters as never), id: null });
    boxLibrary.saveDraft({ name: 'Mine', parameters: DEFAULT_BOX, id: null });
    expect(boxLibrary.loadDraft()!.name).toBe('Mine');
  });
});
```

- [ ] **Step 2: Run** `npx.cmd vitest run tests/box-library.test.ts` — FAIL.
- [ ] **Step 3: Implement** `library.ts`. Old IDs in a draft keep `null`/absent as they were. The hidden list is written with a guard like `assertLibraryWritable` (an unreadable hidden key is preserved and the delete reports an error).
- [ ] **Step 4: Run** `npx.cmd vitest run tests/box-library.test.ts tests/storage.test.ts tests/design-services.test.ts` — PASS; `npx.cmd tsc -b` — PASS.
- [ ] **Step 5: Commit** `feat: show every saved design in one library without touching old keys`

---

### Task 6: Step shell and the Size step (new studio at `/?box`)

**Files:**
- Modify: `src/studio/types.ts`, `src/studio/DesignStudio.tsx`, `src/App.tsx`, `src/styles/studio.css`
- Create: `src/studio/steps.ts`, `src/components/ui/MoreSettings.tsx`, `src/generators/box/studio.tsx`, `src/generators/box/steps.ts`, `src/generators/box/BoxEditor.tsx`, `src/generators/box/SizePanel.tsx`, `src/generators/box/DownloadPanel.tsx`, `src/generators/box/help.ts`, `src/generators/box/box.css`, `e2e/box-helpers.ts`, `e2e/box-steps.spec.ts`
- Test: `tests/box-steps.test.ts`

**Interfaces:**
- Consumes: Tasks 2–5 (`boxDescriptor`, `boxLibrary`, `boxFiles`, `boxMeasurements`, `editBox`, `setShape`, `validateBox`).
- Produces (`src/studio/types.ts`):
  ```ts
  export interface StudioStep<P> { id: string; label: string; view: 'model' | 'plan'; exports?: boolean; unavailable?: (parameters: P) => string | null }
  // StudioModule<P> gains: steps?: readonly StudioStep<P>[]; describe?: (parameters: P) => string;
  //   viewportEditing.surfaces(parameters, step?: string)
  // GeneratorEditorProps<P> gains: step?: string; onStepChange?: (id: string) => void; mesh?: GeometryMesh | null
  ```
- Produces (`src/studio/steps.ts`): `nextStep<P>(steps, p, current): string | null`, `previousStep<P>(steps, p, current): string | null` (both skip unavailable steps).
- Produces (`src/generators/box/steps.ts`): `BOX_STEPS: readonly StudioStep<Box>[]` = Size (`view: 'model'`), Download (`view: 'model'`, `exports: true`). Tasks 8 and 9 insert Compartments and Front.
- Produces (`src/generators/box/studio.tsx`): `boxStudioModule: StudioModule<Box>` — label `'Box'`, `describe` (`'Box · 6 spaces'`, `'Plaque · CHLOE'`, `'Block letters · CHLOE'`, `'Polygon box'`), storage `boxLibrary`, files `boxFiles`, `defaultName: 'My box'`, `untitledName: 'Untitled box'`, `filename: 'box'`, `history: true`, `Editor: BoxEditor`, `measurements: boxMeasurements`, `exportSummary` with `partLabels` `['box', 'plate']` (plaque), `['tray', 'letters']` (block), none otherwise; `viewport.ariaLabel` starts with `'Interactive 3D view of the box.'` (the e2e `canvas()` helper relies on it); `Thumbnail` uses lucide `Box`, `Grid2X2` (walls) or `Type` (front).
- DesignStudio, only when `module.steps` is set: a `<nav aria-label="Steps">` with one button per step (name = label; number in an `aria-hidden` span; `aria-current="step"`; disabled with `title` = reason when unavailable) and **Back** / **Next** buttons beside it; a `StatusBadge` `data-testid="geometry-status"` showing `readiness.label` in the preview top bar; the Layout shown instead of the Viewport on `view: 'plan'` (Viewport stays mounted, hidden); the `ExportPanel` only on steps with `exports`. Always (all modules): undo/redo buttons render when `module.history`, even with one module; **New design** starts a new design directly (no chooser) when there is one module; My designs shows `module.describe?.(p) ?? module.label`.
- `App.tsx`: `const modules = new URLSearchParams(window.location.search).has('box') ? [boxStudioModule] : legacyModules;` (removed in Task 12).
- Size panel visible settings (each root has `data-setting`): **Width**, **Depth**, **Height** (`PrecisionControl`), **Shape** radiogroup (`Square corners`, `Rounded corners`, `Polygon`), plus **Corner radius** (rounded) or **Number of sides** (polygon). **More settings** (`<details>` closed, summary shows `More settings · N to fix` when hidden fields are invalid): Wall thickness, Floor thickness, **Different wall heights** checkbox (square, no front) with Front/Back/Left/Right height fields, **Floor label** text with Raised/Engraved, Text size, Raise height/Engrave depth (disabled with the validation reason when the box has walls or a front). All edits go through `editBox(p, next)`; Shape goes through `setShape`. Download panel (this task): print note `'Print the box upright, open side up. No supports are needed.'`.

- [ ] **Step 1: Write failing tests.** `tests/box-steps.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { BOX_STEPS } from '../src/generators/box/steps';
import { nextStep, previousStep } from '../src/studio/steps';
import { DEFAULT_BOX } from '../src/generators/box/parameters';

describe('box steps', () => {
  it('lists the steps in order', () => {
    expect(BOX_STEPS.map(({ label }) => label)).toEqual(['Size', 'Download']);
  });
  it('moves forward and back through available steps', () => {
    expect(nextStep(BOX_STEPS, DEFAULT_BOX, 'size')).toBe('download');
    expect(nextStep(BOX_STEPS, DEFAULT_BOX, 'download')).toBeNull();
    expect(previousStep(BOX_STEPS, DEFAULT_BOX, 'download')).toBe('size');
  });
});
```

`e2e/box-helpers.ts` (shared by all box specs):

```ts
import { expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { calculateCameraFrame } from '../src/components/camera-framing';
export const BOX_URL = '/?box';
export const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
export const step = (page: Page, name: string) => page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name, exact: true });
export const canvas = (page: Page) => page.getByRole('img', { name: /Interactive 3D view of the box/ });
export async function ready(page: Page) { await expect(page.getByTestId('geometry-status')).toHaveText('Geometry ready'); }
/** Seed storage before the app's first autosave can write a new draft; the
 * sessionStorage guard keeps later reloads in the same tab from re-seeding. */
export async function openBox(page: Page, items: Record<string, string> = {}) {
  await page.addInitScript((values) => {
    if (sessionStorage.getItem('box-seeded')) return;
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
    sessionStorage.setItem('box-seeded', '1');
  }, items);
  await page.goto(BOX_URL);
  await ready(page);
}
/** Project a world point (mm) through the default fitted view of a box with these bounds. */
export async function project(page: Page, world: Vector3, bounds = new Box3(new Vector3(-90, -60, 0), new Vector3(90, 60, 35))) {
  const c = canvas(page);
  await c.scrollIntoViewIfNeeded();
  const rect = (await c.boundingBox())!;
  const frame = calculateCameraFrame(bounds, 35, rect.width / rect.height);
  const camera = new PerspectiveCamera(35, rect.width / rect.height, frame.near, frame.far);
  camera.up.set(0, 0, 1); camera.position.copy(frame.position); camera.lookAt(frame.center); camera.updateMatrixWorld(true);
  const ndc = world.clone().project(camera);
  return { x: rect.x + (ndc.x + 1) * rect.width / 2, y: rect.y + (1 - ndc.y) * rect.height / 2 };
}
export async function goTo(page: Page, name: string) { await step(page, name).click(); await expect(step(page, name)).toHaveAttribute('aria-current', 'step'); }
export async function edit(page: Page, label: string, value: string) { await field(page, label).fill(value); await field(page, label).press('Enter'); await ready(page); }
export async function download(page: Page, name: string) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name, exact: true }).click();
  const file = await pending;
  return { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) };
}
export async function importFile(page: Page, contents: string) {
  const pending = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import design', exact: true }).click();
  await (await pending).setFiles({ name: 'design.formbox.json', mimeType: 'application/json', buffer: Buffer.from(contents) });
}
```

`e2e/box-steps.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { inspectStl } from '../tests/helpers/inspect-stl';
import { download, edit, field, goTo, openBox, ready, step } from './box-helpers';

test('the box maker moves through its steps with Back and Next', async ({ page }) => {
  await openBox(page);
  await expect(step(page, 'Size')).toHaveAttribute('aria-current', 'step');
  await expect(page.getByRole('combobox', { name: 'Design type' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(step(page, 'Download')).toHaveAttribute('aria-current', 'step');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(step(page, 'Size')).toHaveAttribute('aria-current', 'step');
});
test('Size shows width, depth, height and shape, with More settings closed', async ({ page }) => {
  await openBox(page);
  for (const name of ['Width', 'Depth', 'Height']) await expect(field(page, name)).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Shape' })).toBeVisible();
  await expect(page.locator('#model-settings details.more-settings')).not.toHaveAttribute('open', '');
  const visible = await page.locator('#model-settings [data-setting]:visible').count();
  expect(visible).toBeGreaterThanOrEqual(3);
  expect(visible).toBeLessThanOrEqual(5);
  await expect(field(page, 'Wall thickness')).toBeHidden();
});
test('a typed size rebuilds the box and Download exports one STL of that size', async ({ page }) => {
  await openBox(page);
  await edit(page, 'Width', '150.5');
  await goTo(page, 'Download');
  const file = await download(page, 'Export STL');
  expect(file.name).toBe('My box.stl');
  const info = inspectStl(file.bytes);
  expect(info.size[0]).toBeCloseTo(150.5, 3);
});
test('rounded corners show a corner radius and polygons show a side count', async ({ page }) => {
  await openBox(page);
  await page.getByRole('radio', { name: 'Rounded corners' }).check();
  await expect(field(page, 'Corner radius')).toBeVisible();
  await page.getByRole('radio', { name: 'Polygon' }).check();
  await expect(field(page, 'Number of sides')).toBeVisible();
  await ready(page);
});
test('the old studio stays the default without ?box', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('combobox', { name: 'Design type' })).toBeVisible();
});
```

- [ ] **Step 2: Run** `npx.cmd vitest run tests/box-steps.test.ts` — FAIL; `npm.cmd run build; npx.cmd playwright test e2e/box-steps.spec.ts` — FAIL.
- [ ] **Step 3: Implement** the shell, module, panels and flag. Help (`help.ts`) explains each setting in plain words (every `PrecisionControl` gets an `info` text, as `e2e/setting-help.spec.ts` requires). Steps reset to the first step on **New design** and stay on load.
- [ ] **Step 4: Run** `npx.cmd vitest run tests/box-steps.test.ts tests/workspace.test.ts tests/export-state.test.ts` — PASS; `npx.cmd tsc -b`; `npm.cmd run build; npx.cmd playwright test e2e/box-steps.spec.ts e2e/library.spec.ts e2e/organiser.spec.ts e2e/designer.spec.ts` — PASS (old UI unchanged).
- [ ] **Step 5: Commit** `feat: add the step-by-step box maker with the Size step`

---

### Task 7: Size step — edge handles and live mm labels

**Files:**
- Create: `src/generators/box/viewport-editing.ts`, `e2e/box-size.spec.ts`
- Modify: `src/components/Viewport.tsx` (labels overlay), `src/components/viewport-editing.ts` (`ModelLabel` type), `src/studio/types.ts` (`viewportLabels?`), `src/studio/DesignStudio.tsx` (pass step to surfaces and labels), `src/generators/box/model.ts` (`resizeBox`, `setBoxHeight`), `src/generators/box/studio.tsx`
- Test: `tests/box-viewport-editing.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface ModelLabel { id: string; text: string; position: [number, number, number] }   // world mm
  // StudioModule<P>.viewportLabels?: (parameters: P, step?: string) => readonly ModelLabel[]
  // Viewport prop: labels?: readonly ModelLabel[] — one <span class="model-label" data-testid={`model-label-${id}`}> per label, re-projected each frame
  export function resizeBox(box: Box, dimension: 'width' | 'depth', value: number): Box;  // clamps to [max(10, spacesMinimumInner + 2·wall, rounded up to 0.001 mm), 500]; fitted front → lengthMode 'custom'
  export function setBoxHeight(box: Box, value: number): Box;                             // drops sideHeights; plate-matched front → trayHeightMode 'custom'
  export function boxSurfaces(box: Box, step?: string): EditableSurface[];               // only on 'size'
  export function moveBoxSurface(box: Box, id: string, position: number): Box;
  export function boxLabels(box: Box, step?: string): ModelLabel[];                      // 'width' | 'depth' | 'height', text `${formatMm(v)} mm`
  ```
- Surfaces on the Size step: `side-front|back|left|right` (pickable, `kind: 'side'`) with handles ↔ `resize-<side>` (axis x for left/right, labelled `Drag box width`; axis y for front/back, labelled `Drag box depth`; `movementScale` ±2; bounds from `resizeBox`) and ↕ `height-<side>` (axis z, whole-box height, labelled `Drag box height`). Label positions: width at `[0, −depth/2, 0]`, depth at `[width/2, 0, 0]`, height at `[width/2, −depth/2, height/2]`.

- [ ] **Step 1: Write failing tests.** `tests/box-viewport-editing.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { boxLabels, boxSurfaces, moveBoxSurface } from '../src/generators/box/viewport-editing';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { boxInner } from '../src/generators/box/model';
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
```

`e2e/box-size.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { Vector3 } from 'three';
import { inspectStl } from '../tests/helpers/inspect-stl';
import { canvas, download, field, goTo, openBox, project, ready } from './box-helpers';

async function selectSide(page: Page, world: Vector3, handle: string) {
  await expect(canvas(page)).toHaveAttribute('aria-busy', 'false');
  const point = await project(page, world);
  await page.mouse.click(point.x, point.y);
  return page.getByRole('button', { name: handle, exact: true });
}
async function dragBy(page: Page, grip: Awaited<ReturnType<typeof selectSide>>, from: Vector3, to: Vector3, finish: 'up' | 'escape' | 'hold' = 'up') {
  const box = (await grip.boundingBox())!;
  const a = await project(page, from), b = await project(page, to);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + b.x - a.x, box.y + box.height / 2 + b.y - a.y, { steps: 12 });
  if (finish === 'hold') return;
  if (finish === 'escape') await page.keyboard.press('Escape');
  await page.mouse.up();
  await ready(page);
}

test('dragging the right edge handle widens the box and its label updates while dragging', async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 1050 });
  await openBox(page);
  const label = page.getByTestId('model-label-width');
  await expect(label).toHaveText('180 mm');
  const grip = await selectSide(page, new Vector3(90, -15, 20), 'Drag box width');
  await dragBy(page, grip, new Vector3(88.8, 0, 35), new Vector3(98.8, 0, 35), 'hold');
  await expect(label).not.toHaveText('180 mm');
  await page.mouse.up();
  await ready(page);
  const width = Number(await field(page, 'Width').inputValue());
  expect(width).toBeGreaterThan(180);
  expect(parseFloat((await label.textContent())!)).toBeCloseTo(width, 3);
  await goTo(page, 'Download');
  expect(inspectStl((await download(page, 'Export STL')).bytes).size[0]).toBeCloseTo(width, 4);
});
test('Escape cancels a resize and Undo reverses a finished one', async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 1050 });
  await openBox(page);
  const grip = await selectSide(page, new Vector3(0, -60, 20), 'Drag box depth');
  await dragBy(page, grip, new Vector3(0, -58.8, 35), new Vector3(0, -48.8, 35), 'escape');
  await expect(field(page, 'Depth')).toHaveValue('120');
  await dragBy(page, grip, new Vector3(0, -58.8, 35), new Vector3(0, -48.8, 35));
  expect(Number(await field(page, 'Depth').inputValue())).toBeLessThan(120);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(field(page, 'Depth')).toHaveValue('120');
});
test('touch can resize the box with the edge handle', async ({ page, context }) => {
  await openBox(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const grip = await selectSide(page, new Vector3(0, -60, 20), 'Drag box depth');
  const box = (await grip.boundingBox())!;
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const client = await context.newCDPSession(page);
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x, y: point.y - 18 }] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await ready(page);
  expect(Number(await field(page, 'Depth').inputValue())).toBeLessThan(120);
  await expect(field(page, 'Width')).toHaveValue('180');
});
```

The gestures follow `e2e/organiser-3d.spec.ts` (`live width and length handles resize the footprint…`, `touch can resize the tray with the horizontal wall handle`), which drive the same `installViewportEditing` code.

- [ ] **Step 2: Run** `npx.cmd vitest run tests/box-viewport-editing.test.ts` — FAIL; `npm.cmd run build; npx.cmd playwright test e2e/box-size.spec.ts` — FAIL.
- [ ] **Step 3: Implement.** Labels are computed from parameters, so they move live during a drag before the new mesh arrives. Labels hide when the projected point is behind the camera.
- [ ] **Step 4: Run** `npx.cmd vitest run tests/box-viewport-editing.test.ts tests/viewport-editing.test.ts tests/drag-precision.test.ts` — PASS; `npx.cmd tsc -b`; `npm.cmd run build; npx.cmd playwright test e2e/box-size.spec.ts e2e/box-steps.spec.ts e2e/organiser-3d.spec.ts` — PASS.
- [ ] **Step 5: Commit** `feat: drag box edges in 3D with live millimetre labels`

---

### Task 8: Compartments step — plan editor

**Files:**
- Create: `src/generators/box/SpacePlan.tsx`, `src/generators/box/CompartmentsPanel.tsx`, `e2e/box-compartments.spec.ts`
- Modify: `src/generators/box/steps.ts` (insert Compartments, `view: 'plan'`, unavailable for polygon: `'Polygon boxes have one space.'`), `src/generators/box/studio.tsx` (`Layout: SpacePlan`), `src/generators/box/BoxEditor.tsx`, `src/generators/box/box.css`, `src/generators/box/model.ts` (`editSpaces(box, spaces): Box`)
- Test: `tests/box-steps.test.ts` (extend)

**Interfaces:**
- Consumes: Task 1 operations through `boxInner(box)` and `box.dividers.thickness`.
- `SpacePlan` (`GeneratorLayoutProps<Box>`): SVG top-down plan, front at the bottom, rounded shells drawn with rounded corners and spaces clipped to the inside.
  - Each space: clear size text `data-testid="space-size-<n>"` (`57.6 × 54.3`); buttons `Split space <n> into left and right` and `Split space <n> into front and back` (disabled with a `title` reason at 40 spaces or when too small). With a front, the buttons call `addFullWall` through the space centre.
  - Each `PlanWall`: `role="slider"`, name `Wall <n>`, `aria-valuetext` `"<x> mm from the inside left edge"` (or front edge), drag with `snapPosition` (`step` 1, Shift 5, Alt 0.1, `equalAt` = the position giving equal neighbouring clear sizes), arrow keys 1 mm / Shift 5 mm / Alt 0.1 mm, Home/End, Escape cancels; a floating `data-testid="drag-sizes"` label shows both neighbouring clear sizes while dragging; a button `Remove wall <n>`.
  - Toolbar button **Make equal** (`equaliseSpaces`), disabled when already equal.
  - History: one transaction per drag/keyboard edit via `onEditStart`/`onEditEnd`/`onEditCancel`.
- `CompartmentsPanel` visible: hint text and the space count (over 40: `This design has N spaces. New layouts allow up to 40: you can move and remove walls, but not add more.`; with a front: `With a name front, new walls run across the whole box.`); More settings: **Divider thickness**, **Match the rim** checkbox (`heightMode 'tray'`) or **Divider height**.

- [ ] **Step 1: Write failing tests.** Extend `tests/box-steps.test.ts` (add `import { setShape } from '../src/generators/box/model';`):

```ts
it('lists the steps in order', () => {
  expect(BOX_STEPS.map(({ label }) => label)).toEqual(['Size', 'Compartments', 'Download']);
});
it('skips Compartments for polygon boxes', () => {
  const polygon = setShape(DEFAULT_BOX, 'polygon');
  expect(BOX_STEPS.find(({ id }) => id === 'compartments')!.unavailable!(polygon)).toBe('Polygon boxes have one space.');
  expect(nextStep(BOX_STEPS, polygon, 'size')).toBe('download');
});
```
(Replace the Task 6 `lists the steps in order` test.)

`e2e/box-compartments.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { gridToSpaces } from '../src/generators/box/spaces';
import { goTo, openBox, ready, step } from './box-helpers';

const wall = (page: Page, n: number) => page.getByRole('slider', { name: `Wall ${n}`, exact: true });
const sizes = (page: Page) => page.getByTestId(/^space-size-/);
const value = async (page: Page, n: number) => Number(await wall(page, n).getAttribute('aria-valuenow'));
const decimal = (n: number) => String(Number(n.toFixed(6)));
/** Drag a plan wall by its round handle, optionally holding a modifier key. */
async function dragWall(page: Page, n: number, dx: number, dy: number, modifier?: 'Shift') {
  const handle = wall(page, n).locator('circle');
  await handle.scrollIntoViewIfNeeded();
  const b = (await handle.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  if (modifier) await page.keyboard.down(modifier);
  await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy, { steps: 12 });
  await expect(page.getByTestId('drag-sizes')).toBeVisible();
  await page.mouse.up();
  if (modifier) await page.keyboard.up(modifier);
  await ready(page);
}

test('split a space, drag the new wall with 1 mm and 5 mm snapping, then remove it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openBox(page);
  await goTo(page, 'Compartments');
  await expect(sizes(page)).toHaveCount(6);
  await page.getByRole('button', { name: 'Split space 1 into front and back' }).click();
  await ready(page);
  await expect(sizes(page)).toHaveCount(7);
  const equal = await value(page, 4);
  // About 3 px per mm at this size: both drags stay inside the wall's limits and well past the 1.5 mm equal snap.
  await dragWall(page, 4, 0, -40);
  expect(await value(page, 4)).toBeGreaterThan(equal + 1.5);
  expect(Number.isInteger(await value(page, 4))).toBe(true);
  await dragWall(page, 4, 0, 25, 'Shift');
  expect((await value(page, 4)) % 5).toBe(0);
  await page.getByRole('button', { name: 'Remove wall 4' }).click();
  await ready(page);
  await expect(sizes(page)).toHaveCount(6);
});
test('arrow keys move a wall 1 mm, Shift 5 mm, and Undo reverses each move', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Compartments');
  const start = await value(page, 1);
  await wall(page, 1).focus();
  await page.keyboard.press('ArrowRight');
  await expect(wall(page, 1)).toHaveAttribute('aria-valuenow', decimal(start + 1));
  await page.keyboard.press('Shift+ArrowRight');
  await expect(wall(page, 1)).toHaveAttribute('aria-valuenow', decimal(start + 6));
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(wall(page, 1)).toHaveAttribute('aria-valuenow', decimal(start + 1));
});
test('Make equal evens out moved walls and the plan shows each space size', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Compartments');
  await wall(page, 1).focus();
  await page.keyboard.press('Shift+ArrowLeft');
  await page.getByRole('button', { name: 'Make equal' }).click();
  await ready(page);
  const sizes = await page.getByTestId(/space-size-/).allTextContents();
  expect(new Set(sizes).size).toBe(1);
});
test('the 40th space disables splitting', async ({ page }) => {
  const box = {
    origin: 'box', shape: { outline: 'rectangle', cornerRadius: 12, polygonSides: 6 }, width: 500, depth: 500, height: 35, wallThickness: 2.4, floorThickness: 2.4,
    spaces: gridToSpaces(Array.from({ length: 38 }, (_, i) => 12 * (i + 1)), []),   // 39 spaces in one row
    dividers: { thickness: 1.8, height: 25, heightMode: 'tray' }, label: { text: '', mode: 'raised', size: 10, depth: 0.8 }, front: { style: 'none' },
  };
  await openBox(page, { 'formbox.box-draft.v1': JSON.stringify({ version: 1, name: '39 spaces', parameters: box, id: null }) });
  await goTo(page, 'Compartments');
  await page.getByRole('button', { name: 'Split space 39 into front and back' }).click();
  await ready(page);
  await expect(sizes(page)).toHaveCount(40);
  await expect(page.locator('[aria-label^="Split space"]:not([aria-disabled="true"])')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Split space 1 into left and right' })).toHaveAttribute('title', 'A box can have at most 40 spaces.');
});
test('a polygon box skips Compartments', async ({ page }) => {
  await openBox(page);
  await page.getByRole('radio', { name: 'Polygon' }).check();
  await expect(step(page, 'Compartments')).toBeDisabled();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(step(page, 'Download')).toHaveAttribute('aria-current', 'step');
});
```
`dragWall` follows `beginDrag`/`drag` in `e2e/organiser-drag.spec.ts`. The plan draws a round handle (`circle`) on each wall, as `OrganiserLayout` does, and split/remove controls are SVG `<g role="button">` elements with `aria-disabled` and a `title` reason when disabled.

- [ ] **Step 2: Run** `npx.cmd vitest run tests/box-steps.test.ts` — FAIL; `npm.cmd run build; npx.cmd playwright test e2e/box-compartments.spec.ts` — FAIL.
- [ ] **Step 3: Implement** the plan, panel and step.
- [ ] **Step 4: Run** `npx.cmd vitest run tests/box-steps.test.ts tests/box-spaces.test.ts`; `npx.cmd tsc -b`; `npm.cmd run build; npx.cmd playwright test e2e/box-compartments.spec.ts e2e/box-steps.spec.ts` — PASS.
- [ ] **Step 5: Commit** `feat: split, drag, remove and even out compartments on a top-down plan`

---

### Task 9: Front step — wrap the name organiser

**Files:**
- Create: `src/generators/box/front.ts`, `src/generators/box/FrontPanel.tsx`, `e2e/box-front.spec.ts`
- Modify: `src/generators/box/steps.ts` (insert Front after Compartments, `view: 'model'`, unavailable for polygon: `'Polygon boxes have no name front.'`), `src/generators/box/BoxEditor.tsx`, `src/generators/box/SizePanel.tsx` (width/height "follows the name" hints and **Fit the name** / **Match the letters** buttons), `src/generators/box/SpacePlan.tsx` (front → full walls hint)
- Test: `tests/box-front.test.ts`, `tests/box-steps.test.ts` (extend)

**Interfaces:**
- Consumes: name organiser API listed in **Start condition**; Task 2 `frontParameters`, `editBox`.
- Produces (`front.ts`):
  ```ts
  export const FRONT_DEFAULTS: NameFront;      // from DEFAULT_NAME_ORGANISER (plaque, CHLOE, join, plate 6 mm, relief 4 mm, border 5 mm, fit, plate-matched)
  export function frontChoices(box: Box): Record<'none' | FrontStyle, string | null>;   // null = available, else the reason
  export function setFrontStyle(box: Box, style: 'none' | FrontStyle, remembered?: NameFront): Box;
  export function editFront(box: Box, patch: Partial<NameFront>): Box;                  // via editBox: rescales walls when the fitted width changes
  export function fitWidth(box: Box): Box;     // lengthMode 'fit'
  export function matchHeight(box: Box): Box;  // trayHeightMode 'plate'
  ```
- `frontChoices` reasons: polygon → both `'Polygon boxes have no name front.'`; rounded → block `'Block letters need square corners. Change the shape in Size.'`; not a grid → both `'A name front needs walls that run the whole width or depth of the box. Remove the short walls in Compartments first.'`; side heights → both `'Different wall heights cannot be combined with a name front.'`; label → both `'A floor label cannot be combined with a name front.'`.
- Front panel visible: **Front** radiogroup (`None`, `Block letters`, `Plaque`, unavailable options disabled with their reason shown as a hint), **Name** (upper-cased), **Font** (select, `FONT_LABELS`), **Letter size** (`letterHeight`, range from `NAME_RANGES`). More settings per style with `NAME_HELP` texts: block — Join letters, Letter overlap, Letter spacing/Word gap, Letter depth, Letter lift, Pocket depth (and Pocket clearance when > 0), End margin; plaque — Plate outline, Plate thickness, Letter relief, Plate border, Plate edge rounding, Letter lift, End margin. The panel remembers the last front in a `useRef` so None → Plaque restores it within the session.

- [ ] **Step 1: Write failing tests.** `tests/box-front.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { editFront, FRONT_DEFAULTS, frontChoices, setFrontStyle } from '../src/generators/box/front';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { boxInner, boxSize, setShape } from '../src/generators/box/model';
import { planWalls, spacesToGrid } from '../src/generators/box/spaces';
import { trayLength } from '../src/generators/name-organiser/layout';
import { toNameOrganiserParameters } from '../src/generators/box/convert';

describe('Front step', () => {
  it('adds a plaque with the name organiser defaults and fits the box to the name', () => {
    const box = setFrontStyle(DEFAULT_BOX, 'plaque');
    expect(box.front).toEqual({ ...FRONT_DEFAULTS, style: 'plaque' });
    expect(box.width).toBeCloseTo(trayLength(toNameOrganiserParameters(box)), 9);
  });
  it('keeps the walls in proportion when the name changes the width', () => {
    const before = setFrontStyle(DEFAULT_BOX, 'plaque');
    const after = editFront(before, { name: 'MELANIE' });
    expect(boxSize(after).width).toBeGreaterThan(boxSize(before).width);
    const share = (box: typeof before) => planWalls(box.spaces, boxInner(box)).filter(({ axis }) => axis === 'x').map(({ position }) => position / boxInner(box).width);
    expect(share(after)).toEqual(share(before).map((value) => expect.closeTo(value, 9)));
    expect(spacesToGrid(after.spaces, boxInner(after))).not.toBeNull();
  });
  it('explains why a front is unavailable', () => {
    expect(frontChoices(setShape(DEFAULT_BOX, 'rounded')).block).toBe('Block letters need square corners. Change the shape in Size.');
    expect(frontChoices(setShape(DEFAULT_BOX, 'polygon')).plaque).toBe('Polygon boxes have no name front.');
    expect(frontChoices(DEFAULT_BOX)).toEqual({ none: null, block: null, plaque: null });
  });
  it('removes the front and keeps the current size', () => {
    const plaque = setFrontStyle(DEFAULT_BOX, 'plaque');
    const none = setFrontStyle(plaque, 'none');
    expect(none.front).toEqual({ style: 'none' });
    expect(none.width).toBe(plaque.width);
  });
});
```
Extend `tests/box-steps.test.ts`: `lists the steps in order` → `['Size', 'Compartments', 'Front', 'Download']`; add `it('skips Front for polygon boxes', …)` expecting `'Polygon boxes have no name front.'` and `nextStep(BOX_STEPS, polygon, 'size') === 'download'`.

`e2e/box-front.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { inspectStl } from '../tests/helpers/inspect-stl';
import { download, edit, field, goTo, openBox, ready } from './box-helpers';

test('a plaque front exports a box and a one-piece plate', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Plaque', exact: true }).check();
  await ready(page);
  await goTo(page, 'Download');
  inspectStl((await download(page, 'Export box STL')).bytes);
  inspectStl((await download(page, 'Export plate STL')).bytes, { components: 1 });
});
test('block letters export a tray and a joined front as tall as the box', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Block letters', exact: true }).check();
  await ready(page);
  await goTo(page, 'Download');
  inspectStl((await download(page, 'Export letters STL')).bytes, { components: 1 });
});
test('typing a name rebuilds it in capitals and widens the box', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Plaque', exact: true }).check();
  await field(page, 'Name').fill('melanie');
  await expect(field(page, 'Name')).toHaveValue('MELANIE');
  await ready(page);
  await goTo(page, 'Size');
  expect(Number(await field(page, 'Width').inputValue())).toBeGreaterThan(180);
});
test('Front shows style, name, font and letter size, with the rest in More settings', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Plaque', exact: true }).check();
  expect(await page.locator('#model-settings [data-setting]:visible').count()).toBe(4);
  await expect(field(page, 'Plate thickness')).toBeHidden();
  await page.locator('#model-settings summary', { hasText: 'More settings' }).click();
  await expect(field(page, 'Plate thickness')).toHaveValue('6');
});
test('block letters are unavailable on a rounded box and say why', async ({ page }) => {
  await openBox(page);
  await page.getByRole('radio', { name: 'Rounded corners' }).check();
  await goTo(page, 'Front');
  await expect(page.getByRole('radio', { name: 'Block letters', exact: true })).toBeDisabled();
  await expect(page.getByText('Block letters need square corners. Change the shape in Size.')).toBeVisible();
});
```

- [ ] **Step 2: Run** `npx.cmd vitest run tests/box-front.test.ts tests/box-steps.test.ts` — FAIL; `npm.cmd run build; npx.cmd playwright test e2e/box-front.spec.ts` — FAIL.
- [ ] **Step 3: Implement.** Never change name organiser files; import their functions and help texts.
- [ ] **Step 4: Run** `npx.cmd vitest run tests/box-front.test.ts tests/box-steps.test.ts tests/box-convert.test.ts`; `npx.cmd tsc -b`; `npm.cmd run build; npx.cmd playwright test e2e/box-front.spec.ts e2e/box-compartments.spec.ts e2e/box-steps.spec.ts` — PASS.
- [ ] **Step 5: Commit** `feat: add block-letter and plaque fronts as a box step`

---

### Task 10: Download step — parts list, print notes, bed fit and grams

**Files:**
- Create: `src/studio/print-info.ts`, `e2e/box-download.spec.ts`
- Modify: `src/generators/box/DownloadPanel.tsx`, `src/studio/DesignStudio.tsx` (pass `mesh={currentMesh}` to the Editor), `src/generators/box/box.css`
- Test: `tests/print-info.test.ts`

**Interfaces:**
- Produces (`print-info.ts`):
  ```ts
  export interface BedPreset { id: string; label: string; size: readonly [number, number, number] }
  export const BED_PRESETS: readonly BedPreset[];
  // 'a1-mini' 'Bambu Lab A1 mini' 180×180×180; 'bambu-256' 'Bambu Lab A1 / P1S / X1C' 256×256×256;
  // 'prusa-mk4' 'Prusa MK4' 250×210×220; 'ender-3' 'Creality Ender-3' 220×220×250
  export const DEFAULT_BED = 'bambu-256';
  export const PLA_DENSITY = 1.24;                       // g/cm³
  export function partSize(mesh: GeometryMesh): readonly [number, number, number];
  export function bedFit(size: readonly [number, number, number], bed: BedPreset): { fits: boolean; message: string };
  export function filamentGrams(volumeMm3: number, density?: number): number;   // whole grams
  export function loadPrinter(): string;                 // localStorage 'formbox.printer.v1', try/catch, falls back to DEFAULT_BED
  export function savePrinter(id: string): void;         // try/catch; never throws
  ```
- `bedFit` messages: `'Fits the Bambu Lab A1 mini bed.'`; `'Too big for the Bambu Lab A1 mini bed: needs 190 × 120 mm, the bed is 180 × 180 mm.'`; height: `'Too tall for the Bambu Lab A1 mini: 200 mm, the printer allows 180 mm.'`.
- Download panel: **Printer** select; a list `aria-label="Parts"` with one item per part (label, size `W × D × H mm`, `data-testid="bed-fit-<partId>"` message, `about N g (solid)`), total `data-testid="filament-total"`; print notes: plain box note (Task 6), `plaquePrintInstructions(p)` / `blockPrintInstructions(p)` for fronts (on `toNameOrganiserParameters(box)`). A single-mesh box is one part with id `box`.

- [ ] **Step 1: Write failing tests.** `tests/print-info.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { BED_PRESETS, bedFit, filamentGrams } from '../src/studio/print-info';

const mini = BED_PRESETS.find(({ id }) => id === 'a1-mini')!;
describe('print information', () => {
  it('fits a part that fits either way round', () => {
    expect(bedFit([170, 120, 50], mini)).toEqual({ fits: true, message: 'Fits the Bambu Lab A1 mini bed.' });
    expect(bedFit([120, 175, 50], mini).fits).toBe(true);
  });
  it('says how much room a part that is too big needs', () => {
    expect(bedFit([190, 120, 50], mini)).toEqual({ fits: false, message: 'Too big for the Bambu Lab A1 mini bed: needs 190 × 120 mm, the bed is 180 × 180 mm.' });
    expect(bedFit([100, 100, 200], mini).message).toBe('Too tall for the Bambu Lab A1 mini: 200 mm, the printer allows 180 mm.');
  });
  it('estimates grams of PLA from the solid volume', () => {
    expect(filamentGrams(72804.096)).toBe(90);
    expect(filamentGrams(1000, 1)).toBe(1);
  });
});
```

`e2e/box-download.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { goTo, openBox, ready, edit } from './box-helpers';

test('Download lists each part with its size, bed fit and grams', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Download');
  await expect(page.getByRole('list', { name: 'Parts' }).getByRole('listitem')).toHaveCount(1);
  await expect(page.getByTestId('bed-fit-box')).toHaveText('Fits the Bambu Lab A1 / P1S / X1C bed.');
  await expect(page.getByTestId('filament-total')).toContainText(/about \d+ g/);
});
test('choosing a smaller printer warns about a box that is too big, and the choice is remembered', async ({ page }) => {
  await openBox(page);
  await edit(page, 'Width', '200');
  await goTo(page, 'Download');
  await page.getByRole('combobox', { name: 'Printer' }).selectOption('a1-mini');
  await expect(page.getByTestId('bed-fit-box')).toContainText('Too big for the Bambu Lab A1 mini bed');
  await page.reload();
  await goTo(page, 'Download');
  await expect(page.getByRole('combobox', { name: 'Printer' })).toHaveValue('a1-mini');
});
test('a plaque lists the box and plate with the filament-change note', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Plaque', exact: true }).check();
  await ready(page);
  await goTo(page, 'Download');
  await expect(page.getByRole('list', { name: 'Parts' }).getByRole('listitem')).toHaveCount(2);
  await expect(page.getByText(/change filament at 6 mm/)).toBeVisible();
});
```

- [ ] **Step 2: Run** `npx.cmd vitest run tests/print-info.test.ts` — FAIL; `npm.cmd run build; npx.cmd playwright test e2e/box-download.spec.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx.cmd vitest run tests/print-info.test.ts`; `npx.cmd tsc -b`; `npm.cmd run build; npx.cmd playwright test e2e/box-download.spec.ts e2e/box-front.spec.ts e2e/export-panel.spec.ts` — PASS.
- [ ] **Step 5: Commit** `feat: show parts, bed fit and filament grams in the Download step`

---

### Task 11: Copy link (design in the URL hash)

**Files:**
- Create: `src/studio/share-link.ts`, `e2e/box-link.spec.ts`
- Modify: `src/studio/types.ts` (`StudioModule.shareLinks?: boolean`), `src/studio/DesignStudio.tsx`, `src/studio/ExportPanel.tsx` (`onCopyLink?`), `src/generators/box/studio.tsx` (`shareLinks: true`)
- Test: `tests/share-link.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const SHARE_PREFIX = '#design=';
  export function shareUrl(location: { origin: string; pathname: string; search: string }, fileContents: string): string; // minified JSON → UTF-8 → base64url
  export function readShareHash(hash: string): string | null;   // file contents, or null (no prefix, bad base64, over 64 KiB decoded)
  ```
- DesignStudio (only when `module.shareLinks`): on mount, if `readShareHash(location.hash)` returns contents, run the Import design pipeline (`decodeDesignFile` → `validateDesignGeometry` → import review); errors toast `Link not opened. <reason>`; after confirm, cancel or error, `history.replaceState(null, '', pathname + search)`. ExportPanel shows **Copy link** (not in the desktop app, `'__TAURI_INTERNALS__' in window`); it writes `shareUrl(location, module.files.encode(design))` with `navigator.clipboard.writeText`; on failure it shows the link in a read-only field labelled `Design link` for manual copying. Toast: `Link copied. Anyone with it can open this design.`

- [ ] **Step 1: Write failing tests.** `tests/share-link.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { readShareHash, shareUrl, SHARE_PREFIX } from '../src/studio/share-link';
import { boxFiles } from '../src/generators/box/file';
import { DEFAULT_BOX } from '../src/generators/box/parameters';

const at = { origin: 'https://example.test', pathname: '/boxes/', search: '?box' };
describe('design links', () => {
  it('round-trips a design file through the URL hash', () => {
    const contents = boxFiles.encode({ name: 'Desk ✓', parameters: DEFAULT_BOX });
    const url = shareUrl(at, contents);
    expect(url.startsWith(`https://example.test/boxes/?box${SHARE_PREFIX}`)).toBe(true);
    expect(new URL(url).hash.slice(SHARE_PREFIX.length)).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(boxFiles.decode(readShareHash(new URL(url).hash)!)).toEqual({ name: 'Desk ✓', parameters: DEFAULT_BOX });
  });
  it('ignores hashes that are not design links or cannot be read', () => {
    expect(readShareHash('')).toBeNull();
    expect(readShareHash('#top')).toBeNull();
    expect(readShareHash(`${SHARE_PREFIX}%%%`)).toBeNull();
    expect(readShareHash(`${SHARE_PREFIX}${'A'.repeat(90_000)}`)).toBeNull();
  });
});
```

`e2e/box-link.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { edit, field, goTo, openBox, ready } from './box-helpers';

test('Copy link opens the same design in a new tab after review', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openBox(page);
  await edit(page, 'Width', '123.4');
  await goTo(page, 'Download');
  await page.getByRole('button', { name: 'Copy link', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Link copied.' })).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const other = await context.newPage();
  await other.goto(link);
  const review = other.getByRole('dialog', { name: 'Review imported design.' });
  await expect(review).toBeVisible();
  await review.getByRole('button', { name: 'Import design' }).click();
  await ready(other);
  await expect(field(other, 'Width')).toHaveValue('123.4');
  expect(new URL(other.url()).hash).toBe('');
});
test('a damaged link reports the problem and keeps the current design', async ({ page, context }) => {
  await openBox(page);
  // A fresh page: changing only the hash of an open page does not reload the app.
  const other = await context.newPage();
  await other.goto('/?box#design=not-a-design');
  await expect(other.getByRole('status').filter({ hasText: 'Link not opened.' })).toBeVisible();
  await expect(field(other, 'Width')).toHaveValue('180');
  expect(new URL(other.url()).hash).toBe('');
});
```

- [ ] **Step 2: Run** `npx.cmd vitest run tests/share-link.test.ts` — FAIL; `npm.cmd run build; npx.cmd playwright test e2e/box-link.spec.ts` — FAIL.
- [ ] **Step 3: Implement.** Base64url with `TextEncoder` and `btoa` over bytes (no library); cap the hash at `Math.ceil(DESIGN_FILE_MAX_BYTES * 4 / 3)` characters before decoding.
- [ ] **Step 4: Run** `npx.cmd vitest run tests/share-link.test.ts`; `npx.cmd tsc -b`; `npm.cmd run build; npx.cmd playwright test e2e/box-link.spec.ts e2e/box-download.spec.ts` — PASS.
- [ ] **Step 5: Commit** `feat: copy a link that opens the design`

---

### Task 12: Make the box maker the only design type and rewrite the browser tests

**Files:**
- Modify: `src/App.tsx` (modules = `[boxStudioModule]`; remove the `?box` flag; keep the `StudioWorkspace` contract; App no longer writes `formbox.active-generator.v1`), `src/studio/DesignStudio.tsx` (copy that names other design types: library description, import review switching text), `e2e/box-helpers.ts` (`BOX_URL = '/'`), `e2e/box-steps.spec.ts` (delete `the old studio stays the default without ?box`; add `test('there is no Design type selector', …)` asserting the combobox count is 0 at `/`), `e2e/box-link.spec.ts` (`/?box#design=…` → `/#design=…`)
- Delete (superseded): `e2e/organiser.spec.ts`, `e2e/organiser-3d.spec.ts`, `e2e/organiser-drag.spec.ts`, `e2e/name-organiser.spec.ts`, `e2e/library.spec.ts`, `e2e/design-files.spec.ts`
- Port to the step flow (keep each test name when its behaviour still exists; use `box-helpers`; storage-box fields become Width/Depth/Height, Shape and the floor label in Size → More settings; exports happen on the Download step; `ready()` replaces "Export STL is enabled" waits): `e2e/designer.spec.ts`, `e2e/export-panel.spec.ts`, `e2e/precision-controls.spec.ts`, `e2e/ui-polish.spec.ts`, `e2e/setting-help.spec.ts` (loop over steps instead of design types), `e2e/generator-worker.spec.ts` (route `box` as well)
- Create: `e2e/box-library.spec.ts`, `e2e/box-files.spec.ts`

**Interfaces:**
- Consumes: everything above. No new production API.

- [ ] **Step 1: Write the new failing specs.** `e2e/box-library.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import boxFixtures from '../validation/stl/manifest.json';
import organiserFixtures from '../validation/organiser-stl/manifest.json';
import nameFixtures from '../validation/name-organiser-stl/manifest.json';
import { field, goTo, openBox, ready } from './box-helpers';

const OLD_KEYS = ['formbox.designs.v1', 'formbox.draft.v1', 'formbox.organisers.v1', 'formbox.organiser-draft.v1', 'formbox.name-organisers.v1', 'formbox.name-organiser-draft.v1', 'formbox.active-generator.v1'];
const record = (id: string, name: string, parameters: unknown, updatedAt: string) => ({ id, name, parameters, updatedAt });
const oldItems = {
  'formbox.designs.v1': JSON.stringify({ version: 1, designs: [record('shared', 'Desk box', boxFixtures[8].parameters, '2026-10-01T00:00:00.000Z')] }),
  'formbox.organisers.v1': JSON.stringify({ version: 1, designs: [record('shared', 'Parts tray', organiserFixtures[7].parameters, '2026-10-03T00:00:00.000Z')] }),
  'formbox.name-organisers.v1': JSON.stringify({ version: 1, designs: [record('n', 'Chloe', nameFixtures[0].parameters, '2026-10-02T00:00:00.000Z')] }),
  'formbox.active-generator.v1': 'name-organiser',
};
const snapshot = (page: Page) => page.evaluate((keys) => Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)])), OLD_KEYS);
const library = (page: Page) => page.getByRole('dialog', { name: 'My designs.' });

test('My designs shows designs from all three old libraries, and opening one keeps its size', async ({ page }) => {
  await openBox(page, oldItems);
  await page.getByRole('button', { name: /My designs/ }).click();
  const entries = library(page).locator('.saved-design-open');
  await expect(entries).toHaveCount(3);
  await expect(entries.nth(0)).toContainText('Parts tray');
  await entries.nth(2).click();
  await ready(page);
  await expect(field(page, 'Design name')).toHaveValue('Desk box');
  await expect(field(page, 'Width')).toHaveValue(String(boxFixtures[8].parameters.width));
});
test('saving, deleting and autosaving never change the old keys', async ({ page }) => {
  await openBox(page, oldItems);
  const before = await snapshot(page);
  await page.getByRole('button', { name: 'Save design' }).click();
  await page.getByRole('button', { name: /My designs/ }).click();
  await library(page).getByRole('button', { name: 'Delete Desk box' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete design' }).click();
  await page.reload();
  await ready(page);
  expect(await snapshot(page)).toEqual(before);
  expect(await page.evaluate(() => localStorage.getItem('formbox.boxes.v1'))).not.toBeNull();
});
test('the last old draft opens when there is no new draft', async ({ page }) => {
  const plaque = nameFixtures.find(({ file }) => file === '07-plaque-default-box.stl')!.parameters;
  await openBox(page, { 'formbox.name-organiser-draft.v1': JSON.stringify({ version: 1, name: 'Chloe draft', parameters: plaque, id: null }), 'formbox.active-generator.v1': 'name-organiser' });
  await expect(field(page, 'Design name')).toHaveValue('Chloe draft');
  await goTo(page, 'Front');
  await expect(page.getByRole('radio', { name: 'Plaque', exact: true })).toBeChecked();
});
test('the library opens, saves and imports offline', async ({ page, context }) => {
  await openBox(page, oldItems);
  await context.setOffline(true);
  await page.reload();
  await ready(page);
  await page.getByRole('button', { name: /My designs/ }).click();
  await library(page).locator('.saved-design-open').filter({ hasText: 'Parts tray' }).click();
  await ready(page);
  await page.getByRole('button', { name: 'Save design' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Design saved to your local library.' })).toBeVisible();
  await context.setOffline(false);
});
```

`e2e/box-files.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import boxFixtures from '../validation/stl/manifest.json';
import organiserFixtures from '../validation/organiser-stl/manifest.json';
import nameFixtures from '../validation/name-organiser-stl/manifest.json';
import { download, field, goTo, importFile, openBox, ready } from './box-helpers';

const v1 = (format: string, parameters: unknown) => JSON.stringify({ format, version: 1, units: 'mm', design: { name: 'Old file', parameters } });
const review = (page: Page) => page.getByRole('dialog', { name: 'Review imported design.' });

for (const [format, parameters, source, width] of [
  ['formbox-design', boxFixtures[8].parameters, 'Storage Box file (older format, converted)', String(boxFixtures[8].parameters.width)],
  ['formbox-organiser', organiserFixtures[5].parameters, 'Storage Organiser file (older format, converted)', String(organiserFixtures[5].parameters.length)],
  ['formbox-name-organiser', nameFixtures[0].parameters, 'Name Organiser file (older format, converted)', null],
] as const) {
  test(`imports an old ${format} file`, async ({ page }) => {
    await openBox(page);
    await importFile(page, v1(format, parameters));
    await expect(review(page)).toContainText(source);
    await review(page).getByRole('button', { name: 'Import design' }).click();
    await ready(page);
    await expect(field(page, 'Design name')).toHaveValue('Old file');
    if (width) await expect(field(page, 'Width')).toHaveValue(width);
  });
}
test('Export design JSON writes formbox-box version 2 and imports back exactly', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Download');
  const file = await download(page, 'Export design JSON');
  const json = JSON.parse(file.bytes.toString());
  expect(json).toMatchObject({ format: 'formbox-box', version: 2, units: 'mm' });
  await importFile(page, file.bytes.toString());
  await review(page).getByRole('button', { name: 'Import design' }).click();
  await ready(page);
});
const impossible = {   // schema-valid, but an 80 mm wall leaves no inside: the CAD preflight rejects it
  origin: 'box', shape: { outline: 'rectangle', cornerRadius: 12, polygonSides: 6 }, width: 180, depth: 120, height: 35, wallThickness: 80, floorThickness: 2.4,
  spaces: { kind: 'space' }, dividers: { thickness: 1.8, height: 25, heightMode: 'tray' }, label: { text: '', mode: 'raised', size: 10, depth: 0.8 }, front: { style: 'none' },
};
for (const [label, contents, message] of [
  ['malformed JSON', '{', 'The design file contains invalid JSON.'],
  ['an unknown format', JSON.stringify({ format: 'other', version: 1 }), 'is not a'],
  ['a future formbox format', JSON.stringify({ format: 'formbox-lid', version: 1 }), 'different version'],
  ['a formbox-box version 1 file', JSON.stringify({ format: 'formbox-box', version: 1, units: 'mm', design: {} }), 'This app supports version 2.'],
  ['geometry that cannot be built', JSON.stringify({ format: 'formbox-box', version: 2, units: 'mm', design: { name: 'Broken', parameters: impossible } }), 'Design not imported.'],
] as const) {
  test(`importing ${label} keeps the current design`, async ({ page }) => {
    await openBox(page);
    await edit(page, 'Width', '150');
    await importFile(page, contents);
    await expect(page.getByRole('status').filter({ hasText: message })).toBeVisible();
    await expect(review(page)).toHaveCount(0);
    await expect(field(page, 'Width')).toHaveValue('150');
  });
}
test('a file over 64 KiB is refused before it is read', async ({ page }) => {
  await openBox(page);
  await importFile(page, ' '.repeat(64 * 1024 + 1));
  await expect(page.getByRole('status').filter({ hasText: 'Design files must be 64 KiB or smaller.' })).toBeVisible();
});
test('the import review can be cancelled with Escape and changes nothing', async ({ page }) => {
  await openBox(page);
  await importFile(page, v1('formbox-design', boxFixtures[8].parameters));
  await expect(review(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(review(page)).toHaveCount(0);
  await expect(field(page, 'Width')).toHaveValue('180');
});
```
(When writing the file, drop the unused `readFile` import and add `edit` to the `box-helpers` import.)

- [ ] **Step 2: Run** `npm.cmd run build; npx.cmd playwright test e2e/box-library.spec.ts e2e/box-files.spec.ts` — FAIL (the default is still the old studio).
- [ ] **Step 3: Implement** the switch in `App.tsx` and the copy changes; set `BOX_URL = '/'`; delete the superseded specs; port the six kept specs.
- [ ] **Step 4: Run** `npx.cmd tsc -b`; `npm.cmd run build; npx.cmd playwright test` (full) — PASS; full `npx.cmd vitest run` (background, ≥ 15 min) — PASS; `npm.cmd run verify:stl` — PASS, no fixture changes.
- [ ] **Step 5: Commit** two commits: `feat: make the one box maker the only design type` (App, DesignStudio copy) and `test: rewrite browser tests for the box steps` (e2e).

---

### Task 13: Remove the old editors and the container model

**Files:**
- Delete: `src/generators/storage-box/StorageBoxEditor.tsx`, `NumberField.tsx`, `studio.tsx`; `src/generators/storage-organiser/OrganiserEditor.tsx`, `OrganiserLayout.tsx`, `studio.tsx`, `viewport-editing.ts`, `organiser.css`; `src/generators/name-organiser/NameOrganiserEditor.tsx`, `studio.tsx`, `name-organiser.css`; `src/generators/container/` (all three files); `tests/container.test.ts`
- Create: `src/generators/name-organiser/print-notes.ts` (move `blockPrintInstructions` and `plaquePrintInstructions` from `NameOrganiserEditor.tsx` unchanged)
- Modify: `src/generators/box/DownloadPanel.tsx` (import print notes from the new file); delete `src/generators/storage-box/ShapeIcon.tsx` and `src/generators/storage-box/help.ts` only if nothing imports them any more (`TRAY_HELP` in `storage-organiser/help.ts` stays: `name-organiser/help.ts` uses it); `ARCHITECTURE.md` module table rows for deleted files (full docs pass is Task 14)
- Modify tests: `tests/workspace.test.ts` and `tests/export-state.test.ts` (use `boxStudioModule`), `tests/organiser.test.ts` and `tests/name-organiser.test.ts` (drop the studio-module and organiser-surface cases only; geometry cases stay), `tests/drag-precision.test.ts`, `tests/organiser-live-actions.test.ts`, `tests/viewport-editing.test.ts` (drop organiser-surface cases; keep the generic `surfaceAtPoint`/`dividerDragPlane`/precision cases; the same behaviours are covered for the box in `tests/box-viewport-editing.test.ts` and `e2e/box-compartments.spec.ts`)

**Interfaces:**
- No new API. The headless generators `storage-box`, `storage-organiser` and `name-organiser` stay registered: fixture scripts (`scripts/*-fixtures.mjs`) and the Box dispatcher use them.

- [ ] **Step 1: Prove each file is unused:** `npx.cmd tsc -b` after deleting, and `rg` for every deleted export name across `src`, `tests`, `e2e`, `scripts` — no references left.
- [ ] **Step 2: Run** the modified test files plus `tests/box-*.test.ts` — PASS; `npx.cmd tsc -b` — PASS; `npm.cmd run verify:stl` — PASS; `npm.cmd run build; npx.cmd playwright test` — PASS.
- [ ] **Step 3: Commit** `refactor: remove the old design-type editors and the container model`

---

### Task 14: Black-and-white theme, the Script's Boxes name, and docs

**Files:**
- Modify (theme): `src/styles/tokens.css` (light palette on `:root`; dark palette under `@media (prefers-color-scheme: dark)`; tokens `--background --surface --surface-raised --input --border --border-soft --text --text-secondary --text-muted --primary --primary-text --primary-hover --focus --track --viewport-background --preview-box --preview-plate --preview-letters --danger --danger-border --danger-wash`; remove every `--accent*` and `--ready`), `src/styles/studio.css`, `src/studio/ExportPanel.css`, `src/components/ui/PrecisionControl.css`, `src/components/ui/InfoTip.css`, `src/generators/box/box.css` (every hard-coded colour becomes a token), `src/components/Viewport.tsx` (white lights, neutral grid, neutral material), `src/components/viewport-rendering.ts` (`NEUTRAL_PALETTE`; `partColours` paints pieces in order with greys and ignores `piece.colour`), `public/favicon.svg`, `src-tauri/icons/source.svg` (black and white), `index.html` (`theme-color` per scheme)
- Modify (name): `index.html` (`<title>Script's Boxes</title>`, description), `public/manifest.webmanifest` (`name`/`short_name`/`description`), `src-tauri/tauri.conf.json` (`productName: "Script's Boxes"`, window `title: "Script's Boxes"`, `shortDescription`; `identifier` unchanged), `src/studio/DesignStudio.tsx` (brand text and `aria-label` "Script's Boxes home", help button "How to use Script's Boxes", footer), `src/main.tsx` (failure screen), `src/design-io.ts` (picker label, save-dialog filter name), `src/studio/workspace.ts` (error messages), `src/generators/box/studio.tsx` (help title/eyebrow)
- Modify (docs): `README.md`, `ARCHITECTURE.md`, `DESIGN_FILES.md` (v2 format, old-format import, link sharing), `DESIGN_SYSTEM.md` (tokens, both schemes), `ORGANISERS.md` and `NAME_ORGANISERS.md` (now steps of one box maker), `validation/README.md` (name only); `AUDIT.md` and `GIT_BACKUP.md` stay as historical records
- Test: `tests/theme.test.ts`, `tests/app-name.test.ts`, `e2e/theme.spec.ts`; update `tests/viewport-rendering.test.ts` (`partColours` cases)

**Interfaces:**
- Produces: `NEUTRAL_PALETTE: readonly Colour[]` (box `[0.80, 0.80, 0.80]`, plate `[0.62, 0.62, 0.62]`, letters `[0.30, 0.30, 0.30]`). `partColours` paints every preview run in order — each `previewPieces` entry is a run, a part without pieces is one run — with `NEUTRAL_PALETTE[run % 3]`, so box, plate slab and letters (or tray and letters) get distinct greys. `PART_PALETTE` is removed.

- [ ] **Step 1: Write failing tests.** `tests/theme.test.ts`:

```ts
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NEUTRAL_PALETTE, partColours } from '../src/components/viewport-rendering';

const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => statSync(join(dir, name)).isDirectory() ? files(join(dir, name)) : [join(dir, name)]);
const css = files('src').filter((file) => file.endsWith('.css'));
const saturation = (hex: string) => {
  const full = hex.length <= 5 ? [...hex.slice(1, 4)].map((c) => c + c).join('') : hex.slice(1, 7);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  return max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
};

describe('black-and-white theme', () => {
  it('uses only neutral colours, apart from the error red', () => {
    for (const file of css) for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      if (/--danger/.test(line)) continue;
      for (const hex of line.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []) expect(saturation(hex), `${file}: ${line.trim()}`).toBeLessThanOrEqual(0.08);
    }
  });
  it('has no accent tokens left', () => {
    for (const file of css) expect(readFileSync(file, 'utf8'), file).not.toMatch(/--accent/);
  });
  it('defines a dark variant that follows the system setting', () => {
    const tokens = readFileSync('src/styles/tokens.css', 'utf8');
    const dark = tokens.slice(tokens.indexOf('@media (prefers-color-scheme: dark)'));
    for (const token of ['--background', '--surface', '--text', '--primary', '--primary-text']) expect(dark).toContain(token);
  });
  it('previews parts in neutral greys, plate and letters in two different greys', () => {
    for (const [r, g, b] of NEUTRAL_PALETTE) expect(r === g && g === b).toBe(true);
    // a two-piece plate part with coloured pieces is still painted grey
    const mesh = { positions: new Float32Array(18), indices: Uint32Array.from([0, 1, 2, 3, 4, 5]), parts: [{ previewTriangles: 2, previewPieces: [{ triangles: 1, colour: [1, 0, 0] }, { triangles: 1, colour: [0, 1, 0] }] }] } as never;
    const colours = partColours(mesh)!;
    expect(colours[0]).toBe(colours[1]);
    expect(colours[0]).not.toBe(colours[9]);
  });
});
```

`tests/app-name.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe("Script's Boxes name", () => {
  it('names the page, the web app and the desktop app', () => {
    expect(readFileSync('index.html', 'utf8')).toContain("<title>Script's Boxes</title>");
    expect(JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))).toMatchObject({ name: "Script's Boxes", short_name: "Script's Boxes" });
    const tauri = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'));
    expect(tauri.productName).toBe("Script's Boxes");
    expect(tauri.app.windows[0].title).toBe("Script's Boxes");
    expect(tauri.identifier).toBe('studio.formbox.designer');
  });
  it('keeps the STL header that every fixture contains', () => {
    expect(readFileSync('src/geometry/stl.ts', 'utf8')).toContain('FORMBOX binary STL | coordinates in millimetres | Z up');
  });
  it('leaves no user-facing Formbox text in the app or docs', () => {
    for (const file of ['src/studio/DesignStudio.tsx', 'src/main.tsx', 'src/design-io.ts', 'src/studio/workspace.ts', 'README.md', 'DESIGN_FILES.md', 'ARCHITECTURE.md'])
      expect(readFileSync(file, 'utf8').replace(/formbox[.-][\w.-]+|\.formbox\.json|FORMBOX binary STL/g, ''), file).not.toMatch(/formbox/i);
  });
});
```

`e2e/theme.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { openBox } from './box-helpers';

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the ${colorScheme} theme is black and white with readable text`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await openBox(page);
    await expect(page).toHaveTitle("Script's Boxes");
    await expect(page.getByRole('link', { name: "Script's Boxes home" })).toBeVisible();
    const [background, text, primary] = await page.evaluate(() => {
      const style = getComputedStyle(document.body);
      const button = getComputedStyle(document.querySelector('.button-primary')!);
      return [style.backgroundColor, style.color, button.backgroundColor];
    });
    const rgb = (colour: string) => colour.match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number);
    for (const colour of [background, text, primary]) {
      const [r, g, b] = rgb(colour);
      expect(Math.max(r, g, b) - Math.min(r, g, b), colour).toBeLessThanOrEqual(8);
    }
    const luminance = (colour: string) => {
      const [r, g, b] = rgb(colour).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const [light, dark] = [luminance(background), luminance(text)].sort((a, b) => b - a);
    expect((light + 0.05) / (dark + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
}
```
(If `.button-primary` is not visible on the Size step, read it from the **Next** button.)

- [ ] **Step 2: Run** `npx.cmd vitest run tests/theme.test.ts tests/app-name.test.ts tests/viewport-rendering.test.ts` — FAIL; `npm.cmd run build; npx.cmd playwright test e2e/theme.spec.ts` — FAIL.
- [ ] **Step 3: Implement** the theme (check contrast ≥ 4.5:1 for text and ≥ 3:1 for borders of controls in both schemes; disabled controls stay readable), the name changes and the docs. Run `npx.cmd tauri icon src-tauri/icons/source.svg` to regenerate the desktop icons from the new black-and-white source; if the command cannot run here, keep the old PNGs, say so, and add "regenerate desktop icons" to **Later**.
- [ ] **Step 4: Run** full `npx.cmd vitest run` (background, ≥ 15 min) — PASS; `npx.cmd tsc -b`; `npm.cmd run verify:stl` — PASS; `npm.cmd run build; npx.cmd playwright test` (full) — PASS. Take light and dark screenshots of each step for the owner.
- [ ] **Step 5: Commit** three commits: `feat: switch to a black-and-white theme with a dark variant`, `feat: rename the app to Script's Boxes`, `docs: describe the one box maker, its steps and the version 2 file`.

---

## Later (not in this plan)

- One-tap item presets for spaces (pen, makeup brush, phone, cards).
- 3MF export with the plate and letters as separate coloured objects for the AMS, alongside STL.
- Exploded view of the parts in the Download step.
- Free (non-grid) compartment layouts behind a name front, and more than 20 rows/columns with a front (needs a walls input on the name organiser box builder).
- Side holder (Part 3, its own plan; adds the optional `sideHolder` key).
