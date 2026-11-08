# Part 3 — Side holder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a box carry an optional **side holder** — a round or polygon (3–12 sides) cup fused to the outside of its left or right end, as tall as that end by default — a pen or brush holder on the side of the caddy. It is set in step ② Compartments (Side holder: None / Left / Right; shape; sides; size). Standalone polygon boxes stay as they are, and every design saved without a holder opens and prints exactly as before.

**Architecture:** The Box model gains one optional key, `sideHolder`, with no file-format version bump. A UI-safe module `src/generators/box/side-holder.ts` owns every holder rule as plain maths: where the holder may sit on an end, its 2D outline, its height, the largest size that fits, its validation messages and the overall size with the holder. A small CAD module `src/generators/box/side-holder-solid.ts` extrudes that outline into a cup with a floor and fuses it to the box solid of the proven builders — the organiser tray (`trayWithWallsSolid`), the rounded tray (`roundedTraySolid`, split out of `buildRoundedTray` unchanged), and the name organiser's exported solids (`buildNameOrganiserSolids`, `buildPlaqueSolids`, `plateSolid`) — as one closed part. Designs without a holder never reach that code, so every existing fixture keeps its bytes. The Compartments panel and the top-down plan show and edit the holder; the 3D view, Download sizes, bed fit and grams come from the fused mesh.

**Tech Stack:** TypeScript, React 19, Vite, three.js, manifold-3d (CrossSection/Manifold), Vitest (node), Playwright, Tauri 2 desktop.

**Spec:** `docs/superpowers/specs/2026-11-08-scripts-boxes-redesign-design.md` — "Part 3 — Side holder". Part 2 plan: `docs/superpowers/plans/2026-11-08-part2-one-box-maker.md` (its ruling "Part 3 room": an optional `sideHolder` key on `Box` and in the v2 schema, without a version bump).

**Start condition:** Part 2 is committed on `feature/scripts-boxes`. Other agents are finishing Part 2's last tasks at the same time (the box maker becomes the only design type, the old Storage Box / Organiser / Name Organiser editors are deleted, the black-and-white theme and the Script's Boxes name). Treat the box module APIs below as stable and expect the old editors to be gone. Before Task 1, re-read and use as they are: `Box`, `boxSize`, `boxInner`, `boxMeasurements`, `boxBuilder`, `hasFront`, `hasLabel`, `frontParameters`, `editBox`, `setShape`, `setBoxHeight` (`model.ts`); `parseBoxParameters` (`schema.ts`); `boxFiles` (`file.ts`); `validateBox`, `buildBoxDesign` (`generate.ts`); `buildRoundedTray` (`rounded-tray.ts`); `boxWalls`, `toTrayDimensions`, `toNameOrganiserParameters` (`convert.ts`); `CompartmentsPanel`, `SpacePlan`, `boxStudioModule`, `boxLabels`, `BOX_HELP`; and from the legacy generators only their exported functions `trayWithWallsSolid` (`storage-organiser/generate.ts`), `buildNameOrganiserSolids`, `buildPlaqueSolids` (`name-organiser/generate.ts`), `plateSolid` (`name-organiser/plate.ts`), `effectiveCornerRadius` (`name-organiser/layout.ts`). Never import from an old editor file (`*Editor.tsx`).

## Global Constraints

Hard constraints:

- **Old designs are unchanged.** A Box without `sideHolder` takes exactly the code path it takes today. The Storage Box, Storage Organiser and Name Organiser STL fixtures (`validation/stl`, `validation/organiser-stl`, `validation/name-organiser-stl`) stay byte-identical: `npm.cmd run verify:stl` passes and `git status validation/` shows no change outside the new `validation/box-stl/` folder. The byte-identity tests in `tests/box-generate.test.ts` stay green unchanged.
- **No file-format version bump.** `formbox-box` stays version 2. `sideHolder` is the only new optional key at the top level of `design.parameters`; inside it every key is required (strict, like the rest of the schema). Files, the library, drafts and `#design=` links without the key read back without it.
- **One part.** The holder and the box are one closed, consistently oriented, single-component Float32 STL part (`inspectStl` with `components: 1`). A name front's other part (letters or plate) is byte-identical to the same design without a holder.
- **Do not change** `src/generators/storage-box/*`, `src/generators/storage-organiser/*` or `src/generators/name-organiser/*`. Import their exported functions. `rounded-tray.ts` (box module) may be split into a solid function and a wrapper, keeping its operations in the same order.
- **Seeded sweep, 0 failures:** the Vitest sweep and `npm.cmd run sweep:box -- --count 1000 --seed 1` both finish with no failures before Task 3 is committed.
- Polygon boxes (Shape: Polygon) stay available and have no holder; choosing Polygon removes the holder (Undo brings it back).
- Files are CRLF — implementers use the Edit tool or node scripts.
- Full vitest takes 10+ minutes.

Project rules for this plan:

- Conventional Commits, each ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never push; never rewrite history. Commands run from `D:\stl box maker` in PowerShell (`npx.cmd`, `npm.cmd`).
- Before each commit: the task's own Vitest files, `npx.cmd tsc -b`, and the task's Playwright specs (after `npm.cmd run build`, because Playwright serves `dist` through `vite preview`). Run the **full** `npx.cmd vitest run` (background, 15-minute timeout) at Tasks 3 and 5, and `npm.cmd run verify:stl` at Tasks 2, 3 and 5. Report any check that could not be run; never claim an unrun check passed.
- Every task keeps the app working. Until Task 4 there is no control to add a holder, so only files and tests can carry one.
- Tauri cannot be built on this machine (no local Rust); nothing in this plan touches `src-tauri/`.

## Review Focus

1. **Fusion robustness.** The holder's flat back sits in the middle of the end wall (no face of the holder lies on a face of the box except the shared bed plane and, at the default height, the rim plane). The union is simplified with Manifold's tolerance (`SIMPLIFY = 0.001`, as in `rounded-tray.ts`) before Float32 export. Coplanar rim tops are the likeliest source of slivers: the sweep must cover heights equal to, 0.05 mm around, above and below the end's height. Tests in Tasks 2 and 3.
2. **Clear of everything else on the box.** The holder stays on the straight part of the end: clear of rounded corners (all four on a rounded box, the back two on a rounded plaque box), behind a block-letter pocket, and inside the box's own front-to-back span so it never meets a plaque plate, a sunk plate's pocket frame or standing letters. Tests in Tasks 1 and 2.
3. **Byte identity.** No-holder designs keep their builder and bytes; adding then removing a holder gives back an equal Box and identical STL. The letters/plate part of a name front is unchanged by a holder. Tests in Tasks 1–3.
4. **Builder routing.** A box with a holder never goes to the Storage Box builder (it cannot be fused there): one-space square boxes go to the tray, one-space rounded boxes to the rounded tray, and a floor label with a holder is a validation message. Tests in Tasks 1 and 2.
5. **Overall size everywhere.** My designs size, summary, Download part size, bed fit and grams all include the holder; the plan draws it; Size-step handles still resize the box itself. Tests in Tasks 2, 4 and 5.

## Rulings on spec ambiguities

Owner review 2026-11-08: holder centred front to back (no position setting); default new holder is a 50 mm round cup at box height; a side holder cannot be combined with a floor label. All three confirmed.

These are decided here so tasks agree; the final report lists them for the owner. Items marked **(owner to confirm)** change what the owner sees.

- **Size means "across".** `size` is the holder's outside size across, in mm: a round cup's diameter; for a polygon, the diameter of the circle through its corners (as polygon sides are counted on the Size step). Limits 10–250 mm.
- **Orientation.** A polygon holder has one flat side against the box end. A round cup is drawn as a fine polygon (chord error ≤ 0.025 mm, segment count a multiple of 4) whose flats touch the nominal circle, so a 50 mm cup measures exactly 50 mm across; it gets a flat back half its size where it meets the box (the convex hull of the cup and two points on the end wall), so the joint is a strong flat band rather than a tangent line.
- **Placement (owner to confirm).** Centred front-to-back on the **straight part** of the end, with 0.5 mm clear at each end of it: the whole end on a square box; between the corner arcs on a rounded box (`cornerRadius` from each end); in front of the rounded back corners on a rounded plaque box (`effectiveCornerRadius`); behind the letter pocket on a block-letter box (`pocketDepth` from the front). There is no position setting; a holder that does not fit gets a message with the largest size that does.
- **Shared wall.** The holder has its own full wall all round. Its flat back lies in the middle of the box's end wall (half a wall of overlap), so the wall between the box's inside and the cup's inside is 1.5 walls thick and no faces coincide.
- **Wall and floor (owner to confirm).** The holder uses the box's wall thickness and floor thickness; there are no separate settings. Its floor is the box floor's thickness, standing on the bed.
- **Height.** By default the holder matches the height of the end it is on: the box height, that side's height with different wall heights, or the fitted height with a name front. Under More settings it can be given its own height (5–500 mm), lower or taller than the box; it must leave at least 0.6 mm above its floor. Changing the box height moves a matching holder with it.
- **Combinations.** A holder works with square and rounded boxes, any compartments, different wall heights, block letters, and flat or sunk plaques on square or rounded-back boxes. Ruled out with messages: **polygon boxes** (`'Polygon boxes have no side holder.'` — also why Compartments is skipped for them) and **a floor label (owner to confirm)** (`'A floor label cannot be combined with a side holder.'` — the label is only built by the Storage Box builder, whose source this plan does not change).
- **Overall limits.** The box and holder together are at most 500 mm wide (`'The box and side holder together must be at most 500 mm wide.'`). Bed fit is checked on the fused part as for any part.
- **Builder routing.** With a holder, a one-space square box is built by the organiser tray and a one-space rounded box by the rounded tray (the same solids the Storage Box builds, made through builders that return a solid). Without a holder nothing changes.
- **Adding, switching, removing.** Choosing Left or Right on a box without a holder adds a round cup of 50 mm (or the largest whole millimetre that fits, if less) matching the box height. Switching between Left and Right keeps every holder setting. None removes the key entirely. Undo restores each step. Choosing Polygon on the Size step removes the holder, like walls and the front.
- **Where it shows.** Compartments panel: the Side holder choice, shape, sides and size below Divider thickness; holder height under More settings. Top-down plan: the holder's outline and inside drawn beside the end, with its size. 3D view and Download: the fused mesh (part size, bed fit and grams include the holder). My designs and the summary: overall size including the holder, and a "Side holder" row. Size step: edge handles still resize the box around its centre; the depth label moves to the end without the holder.
- **Fixtures.** New `validation/box-stl/` set (plain, rounded, stepped, precision, block-letter tray, sunk-plaque box) checked by `verify:stl --box`. Only the part that carries the holder is saved; letters and plates are covered by the name organiser fixtures and by the byte-identity test.

---

### Task 1: Side holder model, schema and rules

**Files:**
- Create: `src/generators/box/side-holder.ts`
- Modify: `src/generators/box/model.ts` (types, `boxBuilder`, `setShape`), `src/generators/box/schema.ts` (optional `sideHolder`), `src/generators/box/generate.ts` (combination and holder issues in `validateBox`)
- Test: `tests/box-side-holder.test.ts` (new), `tests/box-schema.test.ts`, `tests/box-file.test.ts`

**Interfaces:**
- Consumes: `Box`, `boxSize`, `boxMeasurements`, `hasFront`, `hasLabel`, `frontParameters`, `editBox` (`model.ts`); `effectiveCornerRadius` (`name-organiser/layout.ts`); `insetPoints` (`src/geometry/convex.ts`); `formatMm` (`storage-organiser/layout.ts`); `Point2` (`src/geometry/types.ts`); `plainRecord`, `finiteNumber`, `enumChoice` (`src/designs/validation.ts`).
- Produces (`model.ts`, UI-safe):
  ```ts
  export type HolderSide = 'left' | 'right';
  export interface SideHolder {
    side: HolderSide;
    outline: 'round' | 'polygon';
    sides: number;                 // 3–12; kept while round so switching back restores it
    size: number;                  // mm across: a round cup's diameter, or the circle through a polygon's corners
    heightMode: 'box' | 'custom';  // 'box': as tall as the end it is on
    height: number;                // used when 'custom'
  }
  // Box gains:  sideHolder?: SideHolder;   (absent = no holder; old designs never have it)
  export type HeldBox = Box & { sideHolder: SideHolder };
  ```
  `boxBuilder`: after the front check, `if (box.sideHolder && box.shape.outline !== 'polygon') return box.shape.outline === 'rounded' ? 'rounded-tray' : 'tray';` — everything else unchanged. `setShape(box, 'polygon')` also drops `sideHolder`; other shapes keep it.
- Produces (`side-holder.ts`, UI-safe — no Manifold import):
  ```ts
  export const HOLDER_SIZE_MIN = 10;
  export const HOLDER_SIZE_MAX = 250;
  export const HOLDER_SIDES_MIN = 3;
  export const HOLDER_SIDES_MAX = 12;
  export const HOLDER_CLEARANCE = 0.5;     // mm kept clear at each end of the straight part
  export const DEFAULT_HOLDER_SIZE = 50;
  export const POLYGON_HOLDER = 'Polygon boxes have no side holder.';
  export const LABEL_HOLDER = 'A floor label cannot be combined with a side holder.';
  export function hasSideHolder(box: Box): box is HeldBox;
  export function holderSpan(box: Box): { y0: number; y1: number };          // straight part of an end, world Y (box centred)
  export function maxHolderSize(box: Box, shape?: Pick<SideHolder, 'outline' | 'sides'>): number; // floor to 0.001 mm; shape defaults to the box's holder, else round
  export function holderEndHeight(box: Box, side: HolderSide): number;      // sideHeights?.[side] ?? boxSize(box).height
  export function holderHeight(box: HeldBox): number;                       // 'box' → holderEndHeight, else height
  export function holderOutline(box: HeldBox): Point2[];                    // world mm, convex, counter-clockwise
  export function overallMeasurements(box: Box): readonly [number, number, number]; // boxMeasurements plus the holder
  export function holderBlocker(box: Box): string | null;                   // why Left/Right cannot be chosen
  export function holderIssues(box: Box): string[];                         // [] without a holder
  export function setSideHolder(box: Box, side: HolderSide | 'none'): Box;
  export function editSideHolder(box: Box, patch: Partial<SideHolder>): Box;
  export function holderSummary(box: HeldBox): string;                      // 'Round · 50 mm across · right end' (+ ' · 60 mm tall' when custom)
  export function holderPlanLabel(box: HeldBox): string;                    // 'Side holder on the right: round, 50 mm across'
  ```
- Geometry (exact, so tests and CAD agree): `W = boxSize(box).width`, `w = box.wallThickness`, `dir = side === 'right' ? 1 : -1`, `flatX = dir * (W / 2 - w / 2)`, `cy = (span.y0 + span.y1) / 2`.
  - Polygon: `n = sides`, `R = size / 2`, `cx = flatX + dir * R * cos(π / n)`, vertices `θk = (side === 'right' ? π : 0) + π / n + 2πk / n`, `[cx + R cos θk, cy + R sin θk]` for k = 0…n−1.
  - Round: `n = 4 * ceil(max(16, π / acos(1 − min(0.025 / (size / 2), 1))) / 4)`, circumradius `R = (size / 2) / cos(π / n)`, `cx = flatX + dir * size / 2`, same vertex angles; then the convex hull of those vertices and `[flatX, cy ± size / 4]`. The hull (monotone chain, in `side-holder.ts`) drops points whose turn is within `1e-9` of straight, so the result is strictly convex.
  - `holderSpan`: start from `[-D/2, D/2]` (`D = boxSize(box).depth`); with a front: block letters `y0 += front.pocketDepth`, plaque `y1 -= effectiveCornerRadius(frontParameters(box))`; without a front and `outline === 'rounded'`: `y0 += cornerRadius`, `y1 -= cornerRadius`.
  - `maxHolderSize = floor3((y1 − y0 − 2 * HOLDER_CLEARANCE) / across)`, where `across` is the outline's Y extent per mm of size (1 for round; `(max sin θk − min sin θk) / 2` for a polygon).
  - `overallMeasurements`: X = `boxMeasurements[0]` + (far X of the outline − W/2, measured outward); Y = `boxMeasurements[1]` (the holder lies inside the box's Y span); Z = `max(boxMeasurements[2], holderHeight)`.
- `holderIssues` messages (exact, in this order; stop after the first group that has any): `'Side holder sides must be a whole number between 3 and 12.'` (polygon only), `'Side holder size must be between 10 and 250 mm.'`, `'Side holder height must be between 5 and 500 mm.'` (custom only); then `'The side holder floor must leave at least 0.6 mm of inside height.'`; then `'This end of the box is too short for a side holder. Reduce the corner radius or make the box deeper.'` (max < 10) or `` `The side holder is too big for this end of the box. Make it ${formatMm(max)} mm or smaller.` ``; then `'The side holder is too small for its walls. Make it bigger or the walls thinner.'` (`insetPoints(outline, w + 0.3).length < 3`) and `'The box and side holder together must be at most 500 mm wide.'`. If any box size is not finite and positive, return only the first group.
- `validateBox` (`generate.ts`): `combinationIssues` adds `POLYGON_HOLDER` (holder on a polygon) and `LABEL_HOLDER` (holder with a non-blank label); the final list becomes `[...new Set([...spaces, ...builderIssues(box), ...holderIssues(box)])]`.
- `holderBlocker`: polygon → `POLYGON_HOLDER`; label → `LABEL_HOLDER`; `maxHolderSize(box, { outline: 'round', sides: 6 }) < 10` → the "too short" message; else `null`.
- `setSideHolder`: `'none'` → the box without the key (same object shape as before it was added). A side on a box with a holder → `{ ...holder, side }`. A side on a box without one adds a holder only when `holderBlocker(box)` is null (otherwise the box comes back unchanged): `{ side, outline: 'round', sides: 6, size: min(50, floor(maxHolderSize(box))), heightMode: 'box', height: holderEndHeight(box, side) }`.
- `editSideHolder`: merges the patch; switching `heightMode` to `'custom'` without a `height` in the patch starts from `holderHeight(box)` (so the control shows the height the holder had).
- Schema: `parseBoxParameters` accepts `sideHolder` only when present (same `has()` pattern as `sideHeights`), keys exactly `['side', 'outline', 'sides', 'size', 'heightMode', 'height']`; `sides` must be an integer (`` `${path}.sides must be an integer.` ``). Update the doc comment's list of optional keys.

- [ ] **Step 1: Write failing tests.** `tests/box-side-holder.test.ts`:

```ts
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
/** Block letters on a square box with a 4 mm letter pocket. */
const block = fromNameOrganiser({ ...DEFAULT_NAME_ORGANISER, frontStyle: 'block', boxShape: 'square', pocketDepth: 4 });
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
```

Append to `tests/box-schema.test.ts` (add `import { setSideHolder } from '../src/generators/box/side-holder';`):

```ts
describe('Box schema: side holder', () => {
  const holder = setSideHolder(DEFAULT_BOX, 'right').sideHolder!;
  it('reads a side holder back exactly and leaves it out when absent', () => {
    const box = setSideHolder(DEFAULT_BOX, 'right');
    expect(parseBoxParameters(json(box))).toEqual(box);
    expect(parseBoxParameters(json(DEFAULT_BOX))).not.toHaveProperty('sideHolder');
  });
  it.each([
    ['an unknown field', { colour: 'red' }, 'design.parameters.sideHolder contains an unsupported field: colour.'],
    ['a fractional side count', { sides: 6.5 }, 'design.parameters.sideHolder.sides must be an integer.'],
    ['an end that is not left or right', { side: 'front' }, 'design.parameters.sideHolder.side must be one of: left, right.'],
    ['an unknown height mode', { heightMode: 'tray' }, 'design.parameters.sideHolder.heightMode must be one of: box, custom.'],
  ])('rejects a side holder with %s', (_case, patch, message) => {
    expect(() => parseBoxParameters(json({ ...DEFAULT_BOX, sideHolder: { ...holder, ...patch } }))).toThrow(message);
  });
  it('requires every side holder setting', () => {
    const { size: _size, ...missing } = holder;
    expect(() => parseBoxParameters(json({ ...DEFAULT_BOX, sideHolder: missing }))).toThrow('design.parameters.sideHolder.size');
  });
});
```

Append to `tests/box-file.test.ts` (add `import { setSideHolder } from '../src/generators/box/side-holder';`):

```ts
describe('formbox-box version 2 files: side holder', () => {
  it('saves a side holder in a version 2 file and opens it again', () => {
    const design = { name: 'Pens', parameters: setSideHolder(DEFAULT_BOX, 'left') };
    const text = boxFiles.encode(design);
    expect(JSON.parse(text)).toMatchObject({ format: 'formbox-box', version: 2, units: 'mm' });
    expect(boxFiles.decode(text)).toEqual(design);
  });
  it('writes no sideHolder key for boxes without one', () => {
    expect(boxFiles.encode({ name: 'Plain', parameters: DEFAULT_BOX })).not.toContain('sideHolder');
  });
});
```

- [ ] **Step 2: Run** `npx.cmd vitest run tests/box-side-holder.test.ts tests/box-schema.test.ts tests/box-file.test.ts` — expect FAIL (module missing).
- [ ] **Step 3: Implement** the types in `model.ts`, `side-holder.ts`, the schema key and the `validateBox` additions as specified under Interfaces. `boxMeasurements` stays as it is (box and front only); `overallMeasurements` builds on it. Keep `side-holder.ts` free of Manifold imports (the editor and plan import it).
- [ ] **Step 4: Run** `npx.cmd vitest run tests/box-side-holder.test.ts tests/box-schema.test.ts tests/box-file.test.ts tests/box-convert.test.ts tests/box-steps.test.ts` — PASS; `npx.cmd tsc -b` — PASS.
- [ ] **Step 5: Commit** `feat: add the optional side holder to the box model and file`

---

### Task 2: Fuse the holder to the box in CAD

**Files:**
- Create: `src/generators/box/side-holder-solid.ts`
- Modify: `src/generators/box/rounded-tray.ts` (split out `roundedTraySolid`), `src/generators/box/generate.ts` (`buildBoxDesign` sends held boxes to `buildHeldBox`)
- Test: `tests/box-side-holder.test.ts` (new `describe('side holder CAD')`)

**Interfaces:**
- Consumes: Task 1; `trayWithWallsSolid` (`storage-organiser/generate.ts`); `buildNameOrganiserSolids`, `buildPlaqueSolids` (`name-organiser/generate.ts`); `plateSolid` (`name-organiser/plate.ts`); `boxWalls`, `toTrayDimensions`, `toNameOrganiserParameters` (`convert.ts`); `extractMesh`, `composeParts` (`src/geometry/mesh.ts`).
- Produces:
  ```ts
  // rounded-tray.ts
  export type Own = <T extends { delete(): void }>(value: T) => T;
  export function roundedTraySolid(module: ManifoldModule, box: Box, own: Own): Manifold; // today's body of buildRoundedTray, same operations in the same order, returning the simplified solid
  export function buildRoundedTray(module: ManifoldModule, box: Box): GeometryMesh;       // allocate, extractMesh(roundedTraySolid(...)), free — unchanged output
  // side-holder-solid.ts
  export function holderSolid(module: ManifoldModule, box: HeldBox, own: Own): Manifold;
  export function fuseHolder(module: ManifoldModule, box: HeldBox, solid: Manifold, own: Own): Manifold;
  export function buildHeldBox(module: ManifoldModule, box: HeldBox): GeometryMesh;
  ```
- `holderSolid`: `section = own(own(new module.CrossSection([holderOutline(box)], 'Positive')).simplify(SIMPLIFY))`; `cavity = own(section.offset(-box.wallThickness, 'Miter', 10))`; `h = holderHeight(box)`; result `section.extrude(h)` minus `cavity.extrude(h)` raised by `box.floorThickness` (the cavity passes through the top, as in `buildBox`). Floor on Z = 0, in the box's world frame (box centred on X/Y).
- `fuseHolder`: `own(own(module.Manifold.union([solid, holderSolid(module, box, own)])).simplify(SIMPLIFY))`, `SIMPLIFY = 0.001` (same reason as `rounded-tray.ts`: drop near-duplicate points and sliver triangles before Float32 export).
- `buildHeldBox` (registers every object with one `own`, frees in `finally`), by `boxBuilder(box)`:
  - `'tray'`: `extractMesh(fuseHolder(…, trayWithWallsSolid(module, toTrayDimensions(box), boxWalls(box), own)))`.
  - `'rounded-tray'`: `extractMesh(fuseHolder(…, roundedTraySolid(module, box, own)))`.
  - `'name-organiser'`, block letters: `{ tray, letters } = buildNameOrganiserSolids(module, p, own)` with `p = toNameOrganiserParameters(box)`; the letters' print-flat mesh exactly as `buildNameOrganiser` makes it (`rotated = letters.rotate([90, 0, 0])`, `b = rotated.boundingBox()`, `flat = rotated.translate([0, -(b.min[1] + b.max[1]) / 2, -b.min[2]])`); `composeParts([{ id: 'tray', label: 'tray', filename: 'tray', preview: trayMesh, mesh: trayMesh }, { id: 'letters', label: 'letters', filename: 'letters', preview: extractMesh(letters), mesh: extractMesh(flat) }])` with `trayMesh = extractMesh(fuseHolder(…, tray))`.
  - `'name-organiser'`, plaque: `{ box: solid, slab, letters, pieces } = buildPlaqueSolids(module, p, own)`; parts `box` (fused, preview = mesh) and `plate` (preview `[{ mesh: extractMesh(slab), colour: PLATE_PREVIEW }, { mesh: extractMesh(letters), colour: LETTER_PREVIEW }]`, mesh `extractMesh(plateSolid(module, p, own, pieces))`), with `PLATE_PREVIEW = [0.95, 0.95, 0.93]`, `LETTER_PREVIEW = [0.93, 0.45, 0.62]` copied from the name organiser (the viewport paints neutral greys anyway).
  - `'storage-box'`: throw `new Error(POLYGON_HOLDER)` (validation already prevents it).
- `buildBoxDesign`: after `validateBox`, `if (hasSideHolder(box)) return buildHeldBox(module, box);` then the existing switch, untouched.

- [ ] **Step 1: Write failing tests.** Append to `tests/box-side-holder.test.ts`; move the new imports to the top of the file (merge `beforeAll` into the existing `vitest` import):

```ts
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { beforeAll } from 'vitest';
import { initManifold, type ManifoldModule } from '../src/geometry/manifold';
import { encodeBinaryStl } from '../src/geometry/stl';
import { insetPoints } from '../src/geometry/convex';
import type { GeometryMesh } from '../src/geometry/types';
import { boxGenerator } from '../src/generators/box/definition';
import { BED_PRESETS, bedFit, filamentGrams, partSize } from '../src/studio/print-info';
import { inspectStl } from './helpers/inspect-stl';

let module: ManifoldModule;
beforeAll(async () => { module = await initManifold({ wasmBinary: await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url)) }); }, 20_000);
const sha = (mesh: GeometryMesh) => createHash('sha256').update(Buffer.from(encodeBinaryStl(mesh))).digest('hex');
const part = (mesh: GeometryMesh, id: string) => mesh.parts!.find((p) => p.id === id)!.mesh;
const area = (points: readonly (readonly [number, number])[]) => points.reduce((sum, [x, y], i) => { const [u, v] = points[(i + 1) % points.length]; return sum + (x * v - u * y) / 2; }, 0);

describe('side holder CAD', () => {
  it('fuses a round holder with a floor to the right end as one closed piece', () => {
    const box = held(DEFAULT_BOX);
    const mesh = boxGenerator.generate(module, box);
    inspectStl(encodeBinaryStl(mesh));
    expect(mesh.bounds.min[0]).toBeCloseTo(-90, 3);
    expect(mesh.bounds.max[0]).toBeCloseTo(138.8, 3);
    expect(mesh.bounds.min[2]).toBeCloseTo(0, 6);
    expect(mesh.bounds.max[2]).toBeCloseTo(35, 4);
    const outline = holderOutline(box);
    const alone = area(outline) * 35 - area(insetPoints(outline, 2.4)) * (35 - 2.4);
    const added = mesh.volume - boxGenerator.generate(module, DEFAULT_BOX).volume;
    // The holder adds its own volume less the half wall it shares with the box end (at most 1.2 × 50 × 35 mm³).
    expect(added).toBeLessThan(alone);
    expect(added).toBeGreaterThan(alone - 1.2 * 50 * 35);
  });
  it.each([3, 4, 5, 6, 7, 8, 9, 10, 11, 12].flatMap((sides) => (['left', 'right'] as const).map((side) => [sides, side] as const)))('fuses a %i-sided holder to the %s end', (sides, side) => {
    inspectStl(encodeBinaryStl(boxGenerator.generate(module, held(DEFAULT_BOX, { side, outline: 'polygon', sides, size: 40 }))));
  });
  it('fuses holders to a rounded box with compartments and to a rounded box with one space', () => {
    for (const box of [rounded, { ...rounded, spaces: LEAF }]) inspectStl(encodeBinaryStl(boxGenerator.generate(module, held(box, { size: maxHolderSize(box) }))));
  });
  it('fuses a holder at the height of its end on a box with different wall heights, and a taller one', () => {
    inspectStl(encodeBinaryStl(boxGenerator.generate(module, held(stepped))));
    const tall = boxGenerator.generate(module, held(stepped, { outline: 'polygon', sides: 8, heightMode: 'custom', height: 60 }));
    inspectStl(encodeBinaryStl(tall));
    expect(tall.bounds.max[2]).toBeCloseTo(60, 4);
  });
  it('adds a holder to the block-letter tray and leaves the letters byte-identical', () => {
    const box = held(block);
    const mesh = boxGenerator.generate(module, box);
    expect(mesh.parts!.map(({ id }) => id)).toEqual(['tray', 'letters']);
    inspectStl(encodeBinaryStl(part(mesh, 'tray')));
    expect(part(mesh, 'tray').bounds.max[0]).toBeCloseTo(overallMeasurements(box)[0] - block.width / 2, 3);
    expect(sha(part(mesh, 'letters'))).toBe(sha(part(boxGenerator.generate(module, block), 'letters')));
  }, 60_000);
  it('adds a holder to a sunk plaque box and leaves the plate byte-identical', () => {
    const box = held(plaque, { side: 'left', outline: 'polygon', sides: 12 });
    const mesh = boxGenerator.generate(module, box);
    expect(mesh.parts!.map(({ id }) => id)).toEqual(['box', 'plate']);
    inspectStl(encodeBinaryStl(part(mesh, 'box')));
    expect(part(mesh, 'box').bounds.min[0]).toBeCloseTo(-(overallMeasurements(box)[0] - plaque.width / 2), 3);
    expect(sha(part(mesh, 'plate'))).toBe(sha(part(boxGenerator.generate(module, plaque), 'plate')));
  }, 60_000);
  it('builds the same bytes after a holder is added and removed', () => {
    for (const box of [DEFAULT_BOX, rounded, { ...DEFAULT_BOX, origin: 'storage-box' as const, spaces: LEAF }]) {
      const again = setSideHolder(setSideHolder(box, 'right'), 'none');
      expect(again).toEqual(box);
      expect(sha(boxGenerator.generate(module, again))).toBe(sha(boxGenerator.generate(module, box)));
    }
  });
  it('shows the holder in the Download size, bed fit and grams', () => {
    const plain = boxGenerator.generate(module, DEFAULT_BOX), withHolder = boxGenerator.generate(module, held(DEFAULT_BOX));
    expect(partSize(withHolder)[0]).toBeCloseTo(228.8, 3);
    const mini = BED_PRESETS.find(({ id }) => id === 'a1-mini')!;
    expect(bedFit(partSize(plain), mini).fits).toBe(true);
    expect(bedFit(partSize(withHolder), mini).fits).toBe(false);
    expect(filamentGrams(withHolder.volume)).toBeGreaterThan(filamentGrams(plain.volume));
  });
});
```

- [ ] **Step 2: Run** `npx.cmd vitest run tests/box-side-holder.test.ts` — FAIL (the holder is ignored: bounds and parts are those of the plain box).
- [ ] **Step 3: Implement** `roundedTraySolid` (move the body; `buildRoundedTray` keeps its signature and output), `side-holder-solid.ts` and the one-line dispatch in `buildBoxDesign`. If a test finds slivers at the joint, fix it in `side-holder-solid.ts` / `side-holder.ts` only (for example a larger simplify on the 2D outline, or stopping the part of the holder inside the end wall 0.05 mm below the rim) — never in the legacy builders — and pin the case as a test.
- [ ] **Step 4: Run** `npx.cmd vitest run tests/box-side-holder.test.ts tests/box-generate.test.ts` — PASS (the existing byte-identity, rounded sweep and regression-seed tests unchanged). `npm.cmd run verify:stl` — PASS and `git status validation/` shows no changes. `npx.cmd tsc -b` — PASS.
- [ ] **Step 5: Commit** `feat: fuse the side holder to square, rounded and name-front boxes`

---

### Task 3: Seeded sweep, side holder fixtures and verify:stl

**Files:**
- Create: `tests/helpers/side-holder-random.ts`, `scripts/box-sweep.mjs`, `scripts/box-fixtures.mjs`, `validation/box-stl/` (STL files, `manifest.json`, `checks.json` — generated)
- Modify: `scripts/verify-stl.mjs` (`--box` folder), `package.json` (`fixtures:box`, `sweep:box`, `verify:stl` gains `&& node scripts/verify-stl.mjs --box`)
- Test: `tests/box-side-holder.test.ts` (sweep, pinned seeds, fixture bytes)

**Interfaces:**
- Consumes: Tasks 1–2; `random` (`tests/helpers/legacy-random.ts`); `inspectStl`; `DEFAULT_BOX`, `fromNameOrganiser`, `parseNameOrganiserParameters`, `DEFAULT_NAME_ORGANISER`, `FONT_IDS`, `gridToSpaces`, `splitSpace`, `spaceLeaves`.
- Produces (`tests/helpers/side-holder-random.ts`):
  ```ts
  export type HeldKind = 'square' | 'rounded' | 'block' | 'plaque';
  export const HELD_KINDS: readonly HeldKind[];                     // ['square', 'square', 'rounded', 'rounded', 'block', 'plaque'] — name fronts are slower
  export function randomHeldBox(seed: number, kinds?: readonly HeldKind[]): Box & { sideHolder: SideHolder };
  export function heldKind(box: Box): HeldKind;
  export function checkHeldBox(module: ManifoldModule, box: HeldBox): void; // throws with the reason
  ```
- `randomHeldBox` (deterministic per seed; keep it unchanged once seeds are pinned):
  - `square`: width/depth 30–300, height 10–150, wall 0.8–6, floor 0.8–5, divider thickness 0.6–4; 0–4 columns and rows at even, random or near-wall positions, 0–2 extra splits (as `randomRoundedBox` in `tests/box-generate.test.ts`); in 30 % of designs `sideHeights` with each side 5…height and one side equal to height.
  - `rounded`: as square without side heights, `cornerRadius` picked from `[0, r.decimal(0.1, 2), r.decimal(0.1, max), max]`, `max = min(width, depth) / 2`.
  - `block` / `plaque`: `fromNameOrganiser(parseNameOrganiserParameters({ ...DEFAULT_NAME_ORGANISER, … }))` with a name from `['CHLOE', 'AB', 'MAX', 'ÉLODIE', 'JO-JO', 'PENS']`, a font from `FONT_IDS`, letter height 20–60, tray depth 30–150, wall 1.6–4, 1–3 rows and 1–6 columns; block: `boxShape: 'square'`, `pocketDepth` picked from `[0, r.decimal(0.5, 5)]`, spacing join/custom; plaque: `boxShape` rounded/square, `cornerRadius` 5–30, `plateInset` 60 %, `pocketClearance` 0–1; both `trayHeightMode` plate (75 %) or custom.
  - Holder: side left/right; outline round/polygon; sides 3–12; size picked from `[10, max, r.decimal(10, max), Math.floor(max * 1000 - 1) / 1000, r.decimal(10, 250)]` with `max = maxHolderSize(box, shape)`; height mode box (60 %) or custom with height picked from `[end, end + 0.05, end - 0.05, r.decimal(5, 2 * end), floor + 0.6]`, `end = holderEndHeight(box, side)`.
- `checkHeldBox`: build with `boxGenerator.generate`; the part that carries the holder is `mesh.parts?.find(({ id }) => id === 'tray' || id === 'box')?.mesh ?? mesh`; `inspectStl(encodeBinaryStl(part), { components: 1 })`; its X size equals `overallMeasurements(box)[0]` within 1e-3 mm; its Z size equals `overallMeasurements(box)[2]` within 1e-3 mm for boxes without a front.
- `scripts/box-sweep.mjs`: the worker pattern of `scripts/name-organiser-sweep.mjs` (one design per worker job, `--count`, `--seed`, `--timeout`, a timed-out or crashed job counts as a failure). Design *i* uses seed `seed + i` of `randomHeldBox`; invalid designs (`validateBox(box).length > 0`) are skipped and counted; it prints `N designs, F failures (seed S, K invalid designs skipped, T s timeout; <kind counts>)` with counts for square/rounded/block/plaque, round/polygon, left/right, custom-height, and failing seeds as JSON lines; exit code 1 on any failure.
- `scripts/box-fixtures.mjs` writes `validation/box-stl/` (as `scripts/organiser-fixtures.mjs`, through `server.ssrLoadModule`). Cases (all built from the box module, so they track its defaults at generation time):
  1. `01-round-right` — `setSideHolder(DEFAULT_BOX, 'right')`
  2. `02-hexagon-left` — `DEFAULT_BOX` + `{ side: 'left', outline: 'polygon', sides: 6, size: 60, heightMode: 'box', height: 35 }`
  3. `03-rounded-triangle` — `DEFAULT_BOX` rounded, `cornerRadius: 20`, + right triangle, size 70
  4. `04-stepped-octagon-tall` — `DEFAULT_BOX` with `height: 50, sideHeights: { front: 20, back: 50, left: 35, right: 50 }` + right octagon 45 mm, custom height 80
  5. `05-precision` — width 183.456789, depth 117.123456, height 37.55555, wall 1.23456, floor 2.34567 + left round 47.654321 mm, custom height 41.234567
  6. `06-block-letters-tray` — the `block` box of Task 1 + right round 50 mm (tray part only)
  7. `07-sunk-plaque-box` — the default plaque + left 12-sided 50 mm (box part only)

  Each manifest entry: `{ file, design, part, parameters /* the Box */, sizeMm /* from inspectStl(...).size */, volumeMm3: mesh.volume, volumeSource: 'cad', components: 1, triangles, bytes, sha256, bambuStudioStatus: 'Not tested' }`, `part` being `'box'` for single-part designs and the part id otherwise.
- `scripts/verify-stl.mjs`: folder `'box-stl'` when `process.argv.includes('--box')` (checked first); nothing else changes.

- [ ] **Step 1: Write failing tests.** Append to `tests/box-side-holder.test.ts` (move the two imports to the top of the file):

```ts
import { checkHeldBox, randomHeldBox } from './helpers/side-holder-random';
import boxStlFixtures from '../validation/box-stl/manifest.json';

/** Valid random boxes with holders built per run; the script sweep runs 1000 (npm run sweep:box). */
const HOLDER_SWEEP = Number(process.env.HOLDER_SWEEP ?? 120);

describe('side holder sweep and fixtures', () => {
  it('builds seeded random boxes with side holders as one closed piece', () => {
    let built = 0;
    for (let seed = 1; built < HOLDER_SWEEP; seed++) {
      if (seed > HOLDER_SWEEP * 20) throw new Error(`Only ${built} of ${HOLDER_SWEEP} random designs were valid.`);
      const box = randomHeldBox(seed);
      if (validateBox(box).length) continue;
      try { checkHeldBox(module, box); } catch (error) { throw new Error(`seed ${seed}: ${String(error)}`); }
      built++;
    }
  }, 600_000);
  it('builds every side holder fixture byte-identically', () => {
    for (const f of boxStlFixtures) {
      const mesh = boxGenerator.generate(module, f.parameters as unknown as Box);
      expect(sha(f.part === 'box' && !mesh.parts ? mesh : part(mesh, f.part)), f.file).toBe(f.sha256);
    }
  }, 120_000);
});
```

For every seed the sweep fails on while this task is built, pin it after the sweep test, as the rounded sweep does (and leave the test out if there are none — never an empty table):

```ts
  // Seeds of randomHeldBox (keep it unchanged) whose meshes once failed: <one line on what was wrong>.
  it.each([/* failing seeds */])('builds boxes with holders the sweep once failed on: seed %i', (seed) => {
    const box = randomHeldBox(seed);
    expect(validateBox(box)).toEqual([]);
    checkHeldBox(module, box);
  });
```

- [ ] **Step 2: Run** `npx.cmd vitest run tests/box-side-holder.test.ts` — FAIL (helper and manifest missing).
- [ ] **Step 3: Implement** the helper, the two scripts and the `package.json` / `verify-stl.mjs` changes. Run `npm.cmd run sweep:box -- --count 1000 --seed 1`. For each failure: reproduce it with its seed in the Vitest sweep, fix it in `side-holder.ts` / `side-holder-solid.ts` only, add the seed to the pinned list, and rerun the whole sweep until it reports `0 failures`. Then run `npm.cmd run fixtures:box` once to write `validation/box-stl/`.
- [ ] **Step 4: Run** `npx.cmd vitest run tests/box-side-holder.test.ts tests/box-generate.test.ts` — PASS. `npm.cmd run sweep:box -- --count 1000 --seed 1` — `0 failures` (copy the summary line into the completion summary). `npm.cmd run verify:stl` — PASS for all four folders; `git status validation/` shows only the new `validation/box-stl/`. Full `npx.cmd vitest run` (background, ≥ 15 min) — PASS. `npx.cmd tsc -b` — PASS.
- [ ] **Step 5: Commit** `test: sweep random side holders and check their STL fixtures in verify:stl` (helper, both scripts, `validation/box-stl/`, `verify-stl.mjs`, `package.json`, the new tests — one commit, because the fixture test imports the manifest).

---

### Task 4: Compartments step, plan, labels and wording

**Files:**
- Modify: `src/generators/box/CompartmentsPanel.tsx`, `src/generators/box/SpacePlan.tsx`, `src/generators/box/SizePanel.tsx` (`floorLabelBlocker`, clear holder validity when choosing Polygon), `src/generators/box/studio.tsx`, `src/generators/box/help.ts`, `src/generators/box/viewport-editing.ts` (`boxLabels`), `src/generators/box/box.css`
- Test: `tests/box-steps.test.ts`, `tests/box-viewport-editing.test.ts`

**Interfaces:**
- Consumes: Task 1 (`setSideHolder`, `editSideHolder`, `holderBlocker`, `holderOutline`, `holderHeight`, `holderSummary`, `holderPlanLabel`, `overallMeasurements`, `HOLDER_SIZE_MIN/MAX`, `HOLDER_SIDES_MIN/MAX`, `LABEL_HOLDER`); `insetPoints`; `PrecisionControl`, `InfoTip`, `MoreSettings`.
- Compartments panel, below Divider thickness (`fieldset.box-side-holder`, `data-setting="sideHolder"`):
  - Radio group `aria-label="Side holder"` with radios **None**, **Left**, **Right**. Left/Right are disabled with the `holderBlocker` reason shown as a `role="note"` hint when the box has no holder and a blocker applies. Choosing None clears the validity of `holderSides`, `holderSize`, `holderHeight`.
  - With a holder: radio group `aria-label="Holder shape"` (**Round**, **Polygon**); with Polygon, `PrecisionControl` **Holder sides** (integer, 3–12, unit `sides`, key `holderSides`); `PrecisionControl` **Holder size** (0.1 mm steps, 10–250 mm, key `holderSize`). The size control's limits are the fixed 10–250 mm; the size that fits this end is explained by the validation message (which names it).
  - Under More settings, with a holder: checkbox **Match the box height** (`heightMode === 'box'`, small text "The holder is as tall as its end of the box." / "The holder uses the height below."), and when unticked `PrecisionControl` **Holder height** (5–500 mm, key `holderHeight`). `MoreSettings` counts an invalid `holderHeight`.
  - Every new control gets a `BOX_HELP` text: `sideHolder`, `holderShape`, `holderSides`, `holderSize`, `matchHolderHeight`, `holderHeight` (plain words: "A cup fused to the outside of the left or right end, for pens or brushes.", "Round, or a polygon with one flat side against the box.", "How many straight sides the holder has, from 3 to 12.", "The holder's outside size across: the diameter of a round holder, or of the circle through a polygon's corners.", "Make the holder as tall as its end of the box.", "How tall the holder is, from the bottom up to its rim.").
- Plan (`SpacePlan`): with a holder, draw (before the shell, so the box wall covers the overlap) a `<g data-testid="side-holder-plan" role="img" aria-label={holderPlanLabel(box)}>` holding the outline (`className="space-plan-holder"`), its inside (`insetPoints(outline, wallThickness)`, `className="space-plan-holder-inside"`) and a size text `` `${formatMm(size)} mm` ``. World → plan: `px = x + W / 2`, `py = D / 2 - y`. The `viewBox` widens on X to `min(0, holder px min) − pad … max(W, holder px max) + pad`; the Width label stays centred on the box.
- `studio.tsx`: `measurements: overallMeasurements`; the first summary row uses `overallMeasurements`; a `{ label: 'Side holder', value: holderSummary(box) }` row when present; `describeBox` appends `' · side holder'` for boxes with one; `COMPARTMENT_FIELDS` gains `holderSides`, `holderSize`, `holderHeight`, and "including under More settings" also applies to `holderHeight`. The step-02 help text adds: "Add a side holder — a round or polygon cup fused to the left or right end — for pens or brushes."
- `SizePanel.floorLabelBlocker`: after the side-heights rule, `if (box.sideHolder) return LABEL_HOLDER;`.
- `boxLabels`: the depth label sits at `[box.sideHolder?.side === 'right' ? -width / 2 : width / 2, 0, 0]`.

- [ ] **Step 1: Write failing tests.** Add to `tests/box-steps.test.ts` inside `describe('box studio wording')` (imports: `setSideHolder`, `editSideHolder` from `side-holder`; `floorLabelBlocker` from `../src/generators/box/SizePanel`; `LEAF` is already imported):

```ts
  it('names and sums up a box with a side holder', () => {
    const box = setSideHolder(DEFAULT_BOX, 'right');
    expect(describeBox(box)).toBe('Box · 6 spaces · side holder');
    expect(boxStudioModule.measurements(box)[0]).toBeCloseTo(228.8, 9);
    const rows = boxStudioModule.summaryRows(box);
    expect(rows[0]).toEqual({ label: 'Width × depth × height', value: '228.8 × 120 × 35 mm' });
    expect(rows).toContainEqual({ label: 'Side holder', value: 'Round · 50 mm across · right end' });
    expect(boxStudioModule.summaryRows(editSideHolder(box, { side: 'left', outline: 'polygon', sides: 8, heightMode: 'custom', height: 60 })))
      .toContainEqual({ label: 'Side holder', value: '8 sides · 50 mm across · left end · 60 mm tall' });
    expect(boxStudioModule.summaryRows(DEFAULT_BOX).map(({ label }) => label)).not.toContain('Side holder');
  });
  it('points unfinished side holder entries to the Compartments step', () => {
    const message = (fields: string[]) => boxStudioModule.formatFieldError(new Set(fields));
    expect(message(['holderSize'])).toBe('Finish the highlighted settings on the Compartments step. All sizes are in millimetres.');
    expect(message(['holderSides'])).toBe('Finish the highlighted settings on the Compartments step. All sizes are in millimetres.');
    expect(message(['holderHeight'])).toBe('Finish the highlighted settings on the Compartments step, including under More settings. All sizes are in millimetres.');
  });
  it('blocks a floor label on a box with a side holder', () => {
    expect(floorLabelBlocker(setSideHolder({ ...DEFAULT_BOX, spaces: LEAF }, 'right'))).toBe('A floor label cannot be combined with a side holder.');
    expect(floorLabelBlocker({ ...DEFAULT_BOX, spaces: LEAF })).toBeNull();
  });
```

Add to `tests/box-viewport-editing.test.ts` inside `describe('Size step editing')` (import `setSideHolder`):

```ts
  it('puts the depth label on the end without a side holder', () => {
    const depth = (box: Box) => boxLabels(box, 'size').find(({ id }) => id === 'depth')!.position;
    expect(depth(DEFAULT_BOX)).toEqual([90, 0, 0]);
    expect(depth(setSideHolder(DEFAULT_BOX, 'right'))).toEqual([-90, 0, 0]);
    expect(depth(setSideHolder(DEFAULT_BOX, 'left'))).toEqual([90, 0, 0]);
  });
```

- [ ] **Step 2: Run** `npx.cmd vitest run tests/box-steps.test.ts tests/box-viewport-editing.test.ts` — FAIL.
- [ ] **Step 3: Implement** the panel, plan, wording, help, label and CSS (`.space-plan-holder` uses the shell's fill and stroke tokens; `.space-plan-holder-inside` the cell fill; no new colours — the black-and-white theme tokens only).
- [ ] **Step 4: Run** `npx.cmd vitest run tests/box-steps.test.ts tests/box-viewport-editing.test.ts tests/box-side-holder.test.ts` — PASS; `npx.cmd tsc -b` — PASS; `npm.cmd run build; npx.cmd playwright test e2e/box-compartments.spec.ts e2e/box-steps.spec.ts e2e/setting-help.spec.ts` — PASS (if `setting-help.spec.ts` has been removed by the Part 2 clean-up, say so and run the box specs only).
- [ ] **Step 5: Commit** `feat: add a side holder in the Compartments step and show it on the plan`

---

### Task 5: Browser test, docs and final checks

**Files:**
- Create: `e2e/box-side-holder.spec.ts`
- Modify: `DESIGN_FILES.md` (the optional `sideHolder` key of `formbox-box` version 2)
- Test: `e2e/box-side-holder.spec.ts`

**Interfaces:**
- Consumes: Task 4's controls and test ids; `openBox`, `goTo`, `field`, `edit`, `ready`, `moreSettings` (`e2e/box-helpers.ts`).
- `DESIGN_FILES.md`: one paragraph in the `formbox-box` section (add the section heading if it is not there yet): "Version 2 files may carry an optional `sideHolder: { side: 'left' | 'right', outline: 'round' | 'polygon', sides, size, heightMode: 'box' | 'custom', height }`. Without it the box has no side holder; files written before side holders existed open unchanged, so the version stays 2. Inside it every field is required; `sides` is a whole number 3–12, sizes are millimetres."

- [ ] **Step 1: Write the failing spec** `e2e/box-side-holder.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { edit, field, goTo, openBox, ready } from './box-helpers';

const holderChoice = (page: Page, name: string) => page.getByRole('radiogroup', { name: 'Side holder' }).getByRole('radio', { name, exact: true });
const parts = (page: Page) => page.getByRole('list', { name: 'Parts' });

test('adds a round side holder on the right, shows it on the plan and in the Download size, keeps it after a reload, then removes it', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Compartments');
  await holderChoice(page, 'Right').check();
  await ready(page);
  await expect(page.getByTestId('side-holder-plan')).toHaveAttribute('aria-label', 'Side holder on the right: round, 50 mm across');
  await expect(field(page, 'Holder size')).toHaveValue('50');
  await goTo(page, 'Download');
  await expect(parts(page).getByRole('listitem')).toHaveCount(1);
  await expect(parts(page)).toContainText('228.8 × 120 × 35 mm');
  await page.reload();
  await ready(page);
  await goTo(page, 'Compartments');
  await expect(holderChoice(page, 'Right')).toBeChecked();
  await holderChoice(page, 'None').check();
  await ready(page);
  await expect(page.getByTestId('side-holder-plan')).toHaveCount(0);
  await goTo(page, 'Download');
  await expect(parts(page)).toContainText('180 × 120 × 35 mm');
});

test('a polygon holder on the left takes its sides and size, explains a size that does not fit, and Undo steps back', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Compartments');
  await holderChoice(page, 'Left').check();
  await ready(page);
  await page.getByRole('radiogroup', { name: 'Holder shape' }).getByRole('radio', { name: 'Polygon', exact: true }).check();
  await ready(page);
  await edit(page, 'Holder sides', '8');
  await edit(page, 'Holder size', '60');
  await expect(page.getByTestId('side-holder-plan')).toHaveAttribute('aria-label', 'Side holder on the left: 8 sides, 60 mm across');
  await field(page, 'Holder size').fill('200');
  await field(page, 'Holder size').press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'The side holder is too big for this end of the box. Make it 119 mm or smaller.' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await ready(page);
  await expect(field(page, 'Holder size')).toHaveValue('60');
});

test('a polygon box offers no side holder', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Compartments');
  await holderChoice(page, 'Right').check();
  await ready(page);
  await goTo(page, 'Size');
  await page.getByRole('radiogroup', { name: 'Shape' }).getByRole('radio', { name: 'Polygon' }).check();
  await ready(page);
  await goTo(page, 'Download');
  await expect(parts(page)).not.toContainText('228.8');
});
```

- [ ] **Step 2: Run** `npm.cmd run build; npx.cmd playwright test e2e/box-side-holder.spec.ts` — expect PASS for the behaviour built in Task 4; if any assertion fails, fix the app (not the spec) unless the spec contradicts this plan's rulings.
- [ ] **Step 3: Write** the `DESIGN_FILES.md` paragraph. Take light and dark screenshots of the Compartments step (plan with a holder) and the Download step (3D view with a holder) for the owner; keep them outside the repository (session scratchpad) and list their paths in the completion summary.
- [ ] **Step 4: Run** full `npx.cmd vitest run` (background, ≥ 15 min) — PASS; `npx.cmd tsc -b` — PASS; `npm.cmd run verify:stl` — PASS, `git status validation/` clean; `npm.cmd run build; npx.cmd playwright test` (full) — PASS.
- [ ] **Step 5: Commit** two commits: `test: add browser tests for adding and removing a side holder` (spec) and `docs: describe the side holder in the version 2 design file`.

---

## Later (not in this plan)

- A front-to-back position setting for the holder (it is centred on the straight part of the end).
- Separate wall and floor thickness for the holder.
- A floor label together with a side holder (needs a label builder that returns a solid instead of the Storage Box mesh).
- Holders on the front or back, or more than one holder.
