# Part 1 — Name front shapes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Name organisers that look like the owner's reference photos: block letters that are the box front, and a thick plaque that is the full, flush front of a plain rounded-back box. All cloud work removed.

**Architecture:** Work inside `src/generators/name-organiser/` (plus `src/geometry/name-text.ts`). Delete cloud code forward, add three optional parameters (`spacingMode`, `letterOverlap`, `cornerRadius`) using the existing optional-key pattern so old files keep loading, then rebuild block height/joining, the plaque box footprint and the plate outline. Part 2 (one box maker, step UI) is a separate plan; the editor only gets the minimum changes here.

**Tech Stack:** TypeScript, manifold-3d (CrossSection/Manifold), opentype-derived typeface JSON, Vitest (node), Playwright, Vite SSR scripts.

**Spec:** `docs/superpowers/specs/2026-11-08-scripts-boxes-redesign-design.md` (Part 1).

## Global Constraints

- Capitals only; glue only; two parts; no supports; plate printed flat with one filament change at `plateThickness`.
- Defaults (new designs): plate 6 mm, letter relief 4 mm, plate border 5 mm, letter overlap 1.5 mm, block letter depth 15 mm, corner radius 15 mm, letter lift 0, pocket depth 0, letter height 42 mm.
- Old saved designs must open: unknown legacy keys `rimCloud`, `bumpSize`, `rimBumpSize` are accepted and dropped; `plateOutline: 'cloud'` → `'follow'`; `boxShape: 'cloud'` → `'rounded'`.
- Block fixtures `01`–`06` in `validation/name-organiser-stl` stay byte-identical (their legacy parameters have no new keys, so they take the legacy branch everywhere). Storage Box and Organiser fixtures stay byte-identical.
- Every exported part passes `tests/helpers/inspect-stl.ts` (closed, oriented, non-degenerate Float32, expected component count).
- Conventional Commits, each ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never push. Run `npx.cmd vitest run` before each commit; files are CRLF — write multi-line edits with the Edit tool or a node script that normalises CRLF, not sed.
- Commands run from `D:\stl box maker` (PowerShell: `npx.cmd`).

## Review Focus

1. Names with a space ("ANN MARIE") in block join mode — words join internally, the gap between words stays; each word is one piece glued to the box. Test in Task 2/3.
2. One- to three-letter names ("A", "JO", "ELI") with defaults in both styles — valid and printable. Test in Task 5 (plaque) and Task 3 (block).
3. Letters whose closest point is a single tip (e.g. "AV", "TY", "LT") in join mode — still overlap by ≥ `letterOverlap` at the closest row, giving one piece. Test in Task 2.
4. Very wide/very long settings that push the plaque past the box (custom length shorter than letters + border) — a clear error, not a broken mesh. Test in Task 5.
5. Many compartments on the rounded-back box (dividers meeting the back corner arcs) — single-piece manifold box. Covered by the sweep in Task 6 and a fixed case in Task 4.

---

### Task 1: Remove cloud rims, cloud outline and cloud box

**Files:**
- Modify: `src/generators/name-organiser/parameters.ts`, `schema.ts`, `layout.ts`, `box.ts`, `plate-outline.ts`, `generate.ts`, `NameOrganiserEditor.tsx`, `studio.tsx`, `help.ts`
- Delete: `tests/name-organiser-cloud-box.test.ts`
- Modify tests: `tests/name-organiser-box.test.ts`, `tests/plate-outline.test.ts`, `tests/plate.test.ts`, `tests/name-organiser.test.ts`, `tests/helpers/name-organiser.ts`
- Modify: `scripts/name-organiser-fixtures.mjs` (drop case 08 and `rimCloud` override in 09), delete `validation/name-organiser-stl/08-*`

**Interfaces:**
- Produces: `PlateOutline = 'follow' | 'rounded'`; `BoxShape = 'rounded' | 'square'`; `PLAQUE_KEYS` without `bumpSize`, `rimCloud`, `rimBumpSize`; `PlateOutlineResult` without `bumps`; `DEFAULT_NAME_ORGANISER.boxShape === 'rounded'`; `isCloudBox`, `RimSides`, `RIM_SIDES`, `cloudBox`, `cloudFootprint`, `rimPaths`, `rimBumps`, `bumpCentres`, `withEndBumps` no longer exist.
- `LEGACY_KEYS = ['bumpSize', 'rimCloud', 'rimBumpSize'] as const` exported from `schema.ts`.

- [ ] **Step 1: Write failing tests** in `tests/name-organiser.test.ts`:

```ts
it('opens designs saved with cloud settings as plain ones', () => {
  const saved = { ...legacyBlockFile, frontStyle: 'plaque', plateOutline: 'cloud', boxShape: 'cloud', bumpSize: 14, rimCloud: { back: true, left: true, right: false }, rimBumpSize: 8 };
  const p = parseNameOrganiserParameters(saved);
  expect(p.plateOutline).toBe('follow');
  expect(p.boxShape).toBe('rounded');
  expect(p).not.toHaveProperty('rimCloud');
  expect(p).not.toHaveProperty('bumpSize');
  expect(p).not.toHaveProperty('rimBumpSize');
});
it('has no cloud defaults', () => {
  expect(DEFAULT_NAME_ORGANISER.boxShape).toBe('rounded');
  expect(Object.keys(DEFAULT_NAME_ORGANISER)).not.toContain('rimCloud');
});
```
(`legacyBlockFile` = the parameters of fixture `01-default-tray.stl` from `validation/name-organiser-stl/manifest.json`; add a helper if none exists.)

- [ ] **Step 2: Run** `npx.cmd vitest run tests/name-organiser.test.ts` — expect FAIL.
- [ ] **Step 3: Delete the cloud code** listed under Interfaces from every source file, the cloud radio/Bump size/Cloud rim fieldset/Rim bump size from the editor, cloud rows from `studio.tsx`, cloud help text; in `schema.ts` add `LEGACY_KEYS` to the allowed keys of `plainRecord` and ignore their values; map `'cloud'` as stated. Delete cloud tests and fixture 08 (keep 07/09 cases in the script for now).
- [ ] **Step 4: Run** `npx.cmd vitest run` — expect PASS (all files). Run `npm.cmd run fixtures:name-organiser` then `npm.cmd run verify:stl` — 01–06 hashes unchanged (`git diff --stat validation/` shows only 07/09/08 and manifest).
- [ ] **Step 5: Commit** `refactor: remove cloud rims, cloud outline and cloud box`

---

### Task 2: Joined letter spacing

**Files:**
- Modify: `src/geometry/name-text.ts`, `src/generators/name-organiser/parameters.ts`, `schema.ts`, `layout.ts` (`renderedName`, `NAME_RANGES`)
- Test: `tests/name-text.test.ts`, `tests/name-organiser.test.ts`

**Interfaces:**
- Produces: `renderName(name, fontId, letterHeight, letterSpacing, options?: { overlap?: number }): RenderedName | null` — when `options.overlap` is set, `letterSpacing` is ignored between letters of a word and each glyph is placed so the smallest horizontal gap to the previous glyph, measured along horizontal rows every `letterHeight / 200` mm, equals `-overlap`; a space character advances by its own advance plus `letterSpacing` (word gap kept).
- Parameters: `spacingMode: 'join' | 'custom'` and `letterOverlap: number` added to `PLAQUE_KEYS`; `PLAQUE_DEFAULTS.spacingMode = 'custom'` (old files unchanged), `PLAQUE_DEFAULTS.letterOverlap = 1.5`; `DEFAULT_NAME_ORGANISER.spacingMode = 'join'`. `NAME_RANGES.letterOverlap = ['Letter overlap', 0.5, 10]`.
- `renderedName(p)` passes `{ overlap: p.letterOverlap }` only when `p.frontStyle === 'block' && p.spacingMode === 'join'` (cache key includes both).

- [ ] **Step 1: Write failing tests** in `tests/name-text.test.ts`:

```ts
it.each(['CHLOE', 'AV', 'TY', 'LT', 'OO'])('joins %s into one piece', (name) => {
  const r = renderName(name, 'archivo-black', 42, 0, { overlap: 1.5 })!;
  expect(unionIslandCount(r)).toBe(1); // helper: CrossSection(r.polygons,'Positive').decompose().length
});
it('keeps the gap between words', () => {
  const r = renderName('ANN MARIE', 'archivo-black', 42, 0, { overlap: 1.5 })!;
  expect(unionIslandCount(r)).toBe(2);
});
it('overlaps neighbours by the requested amount', () => {
  const r = renderName('OO', 'archivo-black', 42, 0, { overlap: 2 })!;
  const [a, b] = r.shapes.map((s) => bounds(s.flat()));
  expect(a.maxX - b.minX).toBeGreaterThanOrEqual(2 - 0.05);
});
```
- [ ] **Step 2: Run** `npx.cmd vitest run tests/name-text.test.ts` — expect FAIL.
- [ ] **Step 3: Implement** the `overlap` option. Row gap: for each row y, rightmost crossing of the previous glyph's outline and leftmost crossing of the next glyph's outline (edge/line intersections); only rows where both glyphs have material count; shift = −(min gap) − overlap. Add the parameters, parser entries (optional keys) and the range.
- [ ] **Step 4: Run** `npx.cmd vitest run` — PASS; `npm.cmd run verify:stl` unchanged for 01–06.
- [ ] **Step 5: Commit** `feat: join block letters by a set overlap`

---

### Task 3: Block letters as tall as the box, one front piece

**Files:**
- Modify: `src/generators/name-organiser/layout.ts` (`trayHeight`, `nameMetrics`, `validateNameOrganiser` messages), `parameters.ts` (defaults), `generate.ts` (letters part component count), `NameOrganiserEditor.tsx` (show "Match the letters" toggle and Letter overlap for block; hide Pocket fields unless pocketDepth > 0 is already set), `help.ts`
- Test: `tests/name-organiser-geometry.test.ts`

**Interfaces:**
- Consumes: Task 2 `spacingMode`, `letterOverlap`.
- Produces: `trayHeight(p)` for block with `trayHeightMode === 'plate'` returns `p.letterLift + renderedName(p).height`; `DEFAULT_NAME_ORGANISER` gains `letterLift: 0`, `pocketDepth: 0`, `letterDepth: 15`, `trayHeightMode: 'plate'`.
- Validation copy in match mode: "Part of the name falls beyond the box ends. Increase the box length or reduce the letter size." (never "increase the tray height" when the height follows the letters).

- [ ] **Step 1: Write failing tests**:

```ts
const block = (o = {}) => ({ ...DEFAULT_NAME_ORGANISER, frontStyle: 'block' as const, ...o });
it('makes the box exactly as tall as the letters', () => {
  const p = block();
  expect(trayHeight(p)).toBeCloseTo(renderedName(p)!.height, 6);
});
it.each(['CHLOE', 'JO', 'A', 'ELI'])('prints %s as one front piece and one box', (name) => {
  const mesh = nameOrganiserGenerator.generate(module, block({ name }));
  const [tray, letters] = mesh.parts;
  inspectStl(encodeBinaryStl(tray.mesh));
  inspectStl(encodeBinaryStl(letters.mesh), { components: 1 });
  expect(tray.mesh.bounds.max[2] - tray.mesh.bounds.min[2]).toBeCloseTo(trayHeight(block({ name })), 3);
});
it('prints one piece per word', () => {
  const [, letters] = nameOrganiserGenerator.generate(module, block({ name: 'ANN MARIE' })).parts;
  inspectStl(encodeBinaryStl(letters.mesh), { components: 2 });
});
```
- [ ] **Step 2: Run** `npx.cmd vitest run tests/name-organiser-geometry.test.ts` — FAIL.
- [ ] **Step 3: Implement** the height rule, defaults, messages and editor/help changes.
- [ ] **Step 4: Run** `npx.cmd vitest run` — PASS; `verify:stl` 01–06 unchanged.
- [ ] **Step 5: Commit** `feat: make block letters the full-height front of the box`

---

### Task 4: Rounded-back plaque box

**Files:**
- Modify: `src/generators/name-organiser/box.ts` (replace stadium `roundedBox`), `parameters.ts`, `schema.ts`, `layout.ts` (range + checks), `NameOrganiserEditor.tsx` (Corner radius field when Rounded), `help.ts`
- Test: `tests/name-organiser-box.test.ts`

**Interfaces:**
- Produces: `cornerRadius: number` in `PLAQUE_KEYS`, `PLAQUE_DEFAULTS.cornerRadius = 15`; `NAME_RANGES.cornerRadius = ['Corner radius', 1, 60]`.
- `roundedBackFootprint(module, length, depth, radius, own): CrossSection` — centred rectangle, front corners (−Y side) square, back corners rounded with `radius`; the inner cavity is the footprint inset by `wallThickness` (back inner radius `max(0.5, radius − wall)`), dividers from `resolveGrid` clipped to the cavity.
- Validation: `cornerRadius ≤ min(trayDepth, trayLength) / 2 − wallThickness` with message "Corner radius must be at most N mm for this box."

- [ ] **Step 1: Write failing tests**:

```ts
it('has square front corners and rounded back corners', () => {
  const fp = withOwn((own) => roundedBackFootprint(module, 200, 80, 15, own).toPolygons()[0]);
  expect(fp.some(([x, y]) => near(x, -100) && near(y, -40))).toBe(true);   // front-left corner present
  expect(fp.some(([x, y]) => near(x, -100) && near(y, 40))).toBe(false);   // back-left corner cut
});
it.each([[1, 3], [2, 4], [1, 6]])('builds a single-piece box with %i×%i spaces', (rows, columns) => {
  const p = { ...DEFAULT_NAME_ORGANISER, layout: { ...DEFAULT_NAME_ORGANISER.layout, rows, columns } };
  inspectStl(encodeBinaryStl(withOwn((own) => extractMesh(boxSolid(module, p, own)))));
});
it('rejects a corner radius larger than the box allows', () => {
  expect(validateNameOrganiser({ ...DEFAULT_NAME_ORGANISER, cornerRadius: 60 })).toContainEqual(expect.stringMatching(/Corner radius must be at most/));
});
```
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** `npx.cmd vitest run` — PASS.
- [ ] **Step 5: Commit** `feat: give plaque boxes square front and rounded back corners`

---

### Task 5: Thick, flush plaque plate

**Files:**
- Modify: `src/generators/name-organiser/plate-outline.ts`, `layout.ts` (`plateWidth`, `plateHeight`, `trayLength`, `trayHeight`, `validatePlaque`, remove `MIN_GLUE_SHARE`), `parameters.ts` (defaults), `generate.ts` (plate stands at `letterLift`, flush with box front), `NameOrganiserEditor.tsx` / `help.ts` copy ("Match the plate" → "Rim at the letters' middle")
- Test: `tests/plate-outline.test.ts`, `tests/plate.test.ts`, `tests/name-organiser.test.ts`

**Interfaces:**
- Produces: `RIM_SHARE = 0.55` (exported from `layout.ts`); for plaques `trayLength(p)` (fit) = `rendered.width + 2 * (p.plateBorder + p.endMargin)`; `plateWidth(p) === trayLength(p)`; plaque `trayHeight(p)` with mode `'plate'` = `p.letterLift + p.plateBorder + RIM_SHARE * p.letterHeight`; `plateHeight(p)` = `max(trayHeight(p) − p.letterLift, lettersTop + p.plateBorder)` where `lettersTop` is the letters' highest v.
- `plateOutline(module, p, own)` returns `{ outline, letters, width, height }`: outline = union of rectangle `[-W/2, W/2] × [0, trayHeight − letterLift]` and (`follow`) the merged letters offset by `plateBorder` or (`rounded`) the letters' bounding box offset by `plateBorder` with `'Round'` joins; closed with radius `plateBorder` so the step to the rectangle is a soft curve; intersected with `[-W/2, W/2] × [0, ∞)`; holes filled. Letters' lowest point at `v = plateBorder`. `W = trayLength(p)`.
- Defaults: `plateThickness: 6`, `letterRelief: 4`, `plateBorder: 5`, `letterLift: 0`, `trayHeightMode: 'plate'`.
- Validation: plate wider than letters + border check becomes "The box must be at least N mm long to fit the name and border." for custom length; glue-share rule removed.

- [ ] **Step 1: Write failing tests**:

```ts
it.each(['A', 'JO', 'ELI', 'CHLOE', 'MELANIE'])('accepts %s with the default plaque', (name) => {
  expect(validateNameOrganiser({ ...DEFAULT_NAME_ORGANISER, name })).toEqual([]);
});
it('makes the plate exactly as wide as the box, bottom on the desk', () => {
  const p = DEFAULT_NAME_ORGANISER;
  const r = withOwn((own) => plateOutline(module, p, own));
  expect(r.width).toBeCloseTo(trayLength(p), 3);
  expect(r.outline.bounds().min[1]).toBeCloseTo(0, 6);
  expect(r.outline.toPolygons()).toHaveLength(1);
});
it('rises above the rim only over the letters', () => {
  const p = DEFAULT_NAME_ORGANISER;
  const r = withOwn((own) => ({ h: plateOutline(module, p, own).height }));
  expect(r.h).toBeGreaterThan(trayHeight(p) - p.letterLift);
});
it('rejects a custom box too short for the name', () => {
  const p = { ...DEFAULT_NAME_ORGANISER, lengthMode: 'custom' as const, trayLength: 50 };
  expect(validateNameOrganiser(p)).toContainEqual(expect.stringMatching(/at least .* mm long to fit the name/));
});
it('exports a printable plate and box for MELANIE in Bubble', () => {
  const mesh = nameOrganiserGenerator.generate(module, { ...DEFAULT_NAME_ORGANISER, name: 'MELANIE', font: 'titan-one' });
  for (const part of mesh.parts) inspectStl(encodeBinaryStl(part.mesh));
});
```
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** `npx.cmd vitest run` — PASS.
- [ ] **Step 5: Commit** `feat: make the plaque a thick plate flush with the box front`

---

### Task 6: Sweep, fixtures, docs, e2e

**Files:**
- Create: `scripts/name-organiser-sweep.mjs` (Vite SSR like `scripts/name-organiser-fixtures.mjs`; args `--count 300 --seed 1`; random name 1–10 capitals from fonts' supported set incl. spaces, random font, style, outline, box shape, letter height 20–80, border 3–12, rows 1–3, columns 1–6, wall 1.6–4, corner radius 5–30; skip designs `validateNameOrganiser` rejects; run every part through `tests/helpers/inspect-stl.ts` with the expected components; print failures as JSON and exit 1 if any)
- Modify: `package.json` (`"sweep:name-organiser": "node scripts/name-organiser-sweep.mjs"`)
- Modify: `scripts/name-organiser-fixtures.mjs` cases 07–09 → `07-plaque-default`, `08-block-joined` (default block CHLOE), `09-plaque-rounded-2x2` (NOAH, bowlby-one, rounded outline, 2×2); regenerate
- Modify: `NAME_ORGANISERS.md`, `README.md`, `docs/superpowers/specs/2026-11-05-plaque-style-design.md` (one line at top: "Cloud parts superseded by 2026-11-08 spec")
- Modify: `e2e/name-organiser.spec.ts` (remove cloud tests; assert default plaque shows plate 6 mm, relief 4 mm, Corner radius; block shows Match the letters)

- [ ] **Step 1: Run** `npm.cmd run sweep:name-organiser -- --count 300 --seed 1` and `--seed 2`. Expected: `0 failures`. For any failure: add the exact design as a regression test in the owning task's test file, fix, re-run until both seeds give 0.
- [ ] **Step 2: Regenerate fixtures** `npm.cmd run fixtures:name-organiser`; `npm.cmd run verify:stl` PASS; `git diff --stat validation/` touches only 07–09 and manifest entries for them.
- [ ] **Step 3: Update docs and e2e;** run `npm.cmd run build`, `npx.cmd vitest run`, `npx.cmd playwright test` — all PASS.
- [ ] **Step 4: Commit** `test: sweep name organiser shapes and refresh fixtures` and `docs: describe the new block and plaque fronts` (separate commits).
