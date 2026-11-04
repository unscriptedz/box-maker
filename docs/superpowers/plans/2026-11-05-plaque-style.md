# Plaque Style Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the Plaque front style (one-piece plate + raised letters, glued to the box), rounded-end boxes, per-side cloud rims and two new fonts to the Name Organiser.

**Architecture:** New pure modules under `src/generators/name-organiser/`: `plate-outline.ts` (2D outline), `plate.ts` (plate solid), `box.ts` (square/rounded box with clipped dividers and rim bumps). `generate.ts` dispatches by `frontStyle`; block style keeps today's code path byte-identically. `GeometryPart` gains optional `previewPieces` so one exported part can be tinted in several colours.

**Tech Stack:** TypeScript, React 19, Manifold CAD WASM (CrossSection offset/union/intersect/decompose/hull/simplify, extrude, rotate), Vitest, Playwright, opentype.js (font conversion).

**Spec:** `docs/superpowers/specs/2026-11-05-plaque-style-design.md`

## Global Constraints

- Existing 33 STL fixtures stay byte-identical, including all 12 name organiser fixtures (block style).
- Files without `frontStyle` parse as block style with identical geometry; new fields are optional in the schema and strictly typed when present.
- Capitals only; no supports in any printed part; plate bottom at `letterLift`; never a rim on the front.
- Defaults (new designs): `frontStyle 'plaque'`, `plateOutline 'follow'`, `plateBorder 7`, `bumpSize 10`, `plateThickness 2.4`, `letterRelief 1.2`, `plateEdgeRadius 1`, `boxShape 'rounded'`, `trayHeightMode 'plate'`, `rimCloud { back: true, left: true, right: true }`, `rimBumpSize 5`.
- Numbers from the spec: closing `g = 0.55 × letterHeight`; cloud spacing ≈1.5 × bumpSize, ≥ 8 bumps; final closing `0.3 × bumpSize` (cloud) or 0.5 mm; chamfer 0.4 mm; letter bevel 0.4 mm when relief ≥ 0.8; step height 0.2 mm, Z overlap 0.01 mm; rim centre `rim − 0.25 r`, spacing ≈1.7 r; simplify 0.001.
- Every new control has a plain-language hover explanation (`NAME_HELP`).
- Conventional Commits ending with the session's Co-Authored-By line; tests before each commit.

## Review Focus

1. A plate outline that leaves a sliver or hole between letters (wide spacing, narrow letters like "I I") must still be one clean piece (Task 2 test).
2. Plate edge rounding larger than the border, or thicker than the slab, must be rejected with a message, never produce broken geometry (Task 3 and Task 6 tests).
3. Rim bumps on a short side (rounded ends on a short box, tiny depth) must not collapse at Float32 or cut into dividers (Task 5 fuzz).
4. Switching style back and forth must keep each style's own values (Task 6 e2e).
5. Old saved/imported name organiser files must open unchanged as block style (Task 1 test).

---

### Task 1: Fonts, neutral names and plaque parameters

**Files:** `scripts/convert-fonts.mjs`, `src/fonts/index.ts`, `src/fonts/{titan-one,bowlby-one}.typeface.json`, `public/licenses/{titan-one,bowlby-one}.txt`, `vite.config.ts`, `src/generators/name-organiser/{parameters,schema,help}.ts`, tests `tests/name-text.test.ts`, `tests/name-organiser.test.ts`.

**Produces:** `FONT_IDS` adds `'titan-one'`, `'bowlby-one'`; `FONT_LABELS` = Chunky block, Rounded, Playful, Bubble, Extra block; typeface `familyName` = the menu name. Parameter fields and defaults from Global Constraints; `RimSides = { back: boolean; left: boolean; right: boolean }`; `PLAQUE_DEFAULTS` (values for missing fields when reading old files: block style, `trayHeightMode 'custom'`, `rimCloud` all false).

- [ ] Tests: new fonts parse and contain A–Z; labels are the style names; `parseNameOrganiserParameters(oldV1Object)` returns `frontStyle: 'block'` with `PLAQUE_DEFAULTS`; the 12 existing fixture parameter objects still regenerate byte-identically (existing hash test); new fields reject wrong types/enums; defaults match Global Constraints.
- [ ] Run, watch fail; implement (converter list + `familyName` override; schema optional keys with defaults); run green; commit `feat: add bubble and extra block fonts and plaque parameters`.

### Task 2: Plate outline

**Files:** create `src/generators/name-organiser/plate-outline.ts`; test `tests/plate-outline.test.ts`.

**Produces:** `plateOutline(module, p: NameOrganiserParameters, own): { outline: CrossSection; letters: CrossSection; width: number; height: number }` in plate coordinates (letters standing on `v = plateBorder`, outline bottom on `v = 0`, centred on u).

- [ ] Tests (real Manifold, each mode × 3 fonts × names `CHLOE`, `I I`, `MIA`, `ÉVA`): one outer contour and zero holes (`decompose().length === 1`, area equals area of outer contour); `bounds().min[1] === 0`; every letter point lies inside `outline.offset(-(plateBorder - 0.5))`; cloud mode has ≥ 8 bumps (count local maxima of distance from the follow outline) and differs from follow; rounded mode equals a rounded rectangle (area within 1% of analytic).
- [ ] Implement per spec steps 1–3; commit `feat: build smooth plate outlines around names`.

### Task 3: Plate solid and multi-colour preview

**Files:** create `src/generators/name-organiser/plate.ts`; modify `src/geometry/types.ts`, `src/geometry/mesh.ts`, `src/components/viewport-rendering.ts`; tests `tests/plate.test.ts`, `tests/mesh.test.ts`, `tests/viewport-rendering.test.ts`.

**Produces:** `plateSolids(module, p, own): { slab: Manifold; letters: Manifold }` in print orientation (back on Z = 0); `GeometryPart.previewPieces?: readonly number[]` (triangle counts per piece; colours advance per piece); `PartInput.preview` may be `GeometryMesh[]`.

- [ ] Tests: slab max Z = plateThickness, letters max Z = plateThickness + letterRelief, letters min Z ≤ plateThickness (fused); union is one connected closed STL; Z = 0 footprint equals outline inset 0.4 (area check); top rounding keeps slab inside outline and its top face inset by plateEdgeRadius; relief < 0.8 skips the bevel; `composeParts` with piece arrays reports `previewPieces`; `partColours` colours three pieces with three palette entries (palette: box sage `0.62,0.76,0.62`, plate white `0.95,0.95,0.93`, letters pink `0.93,0.6,0.7` for plaque; existing two-part palette unchanged).
- [ ] Implement stacked-step construction; commit `feat: build the one-piece plate with raised letters`.

### Task 4: Rounded box with clipped dividers

**Files:** create `src/generators/name-organiser/box.ts`; modify `src/generators/storage-organiser/OrganiserLayout.tsx` (optional `shellRadius` prop), `src/generators/name-organiser/layout.ts` (plaque length/height, validation); tests `tests/name-organiser-box.test.ts`, `tests/name-organiser.test.ts`.

**Produces:** `boxSolid(module, p, own): Manifold` for square (delegates to `trayWithWallsSolid`) and rounded shapes; `trayLength`/`trayHeight` helpers honour plaque fit and `trayHeightMode`; validation messages from the spec.

- [ ] Tests: rounded box bounds L × D × H, closed single STL, volume within 0.5% of analytic stadium shell + clipped dividers; dividers never exceed the inner outline (intersection with outside-of-cavity = walls only); square plaque box equals today's tray bytes; length < depth rejected; plate-mode height = lift + outline height; layout SVG uses `rx` when rounded.
- [ ] Implement; commit `feat: add rounded-end boxes for plaque name organisers`.

### Task 5: Cloud rims per side

**Files:** modify `src/generators/name-organiser/box.ts`; tests `tests/name-organiser-box.test.ts`.

**Produces:** rim bumps unioned into `boxSolid` for `rimCloud` sides, both shapes, both styles.

- [ ] Tests: chosen sides raise max Z to rim + 0.75 r only above those walls (sample probes); front wall top stays at rim; bumps stay within wall thickness (no intrusion into cavity: intersect with cavity prism above floor = dividers only); symmetric counts per side; all-off equals the plain box bytes; sweep shapes × sizes × r and a 300-design fuzz with zero Float32 failures (fuzz not committed).
- [ ] Implement; commit `feat: add cloud bumps to chosen box rims`.

### Task 6: Generate, studio, editor and browser tests

**Files:** `src/generators/name-organiser/{generate,NameOrganiserEditor,studio,help}.ts(x)`, `name-organiser.css`, `e2e/name-organiser.spec.ts`, `e2e/setting-help.spec.ts`.

**Produces:** plaque parts `box` + `plate` (`<design>-box.stl`, `-plate.stl`), assembled preview with three tints; editor controls per spec with hover help; per-style `exportSummary.partLabels`.

- [ ] E2E (write first): new design defaults to plaque with Export box STL / Export plate STL; plate STL lies flat with max Z = 3.6 mm; switching to Block letters shows tray/letters exports and back keeps plaque values; cloud side checkboxes change the box STL height; outline radio changes the plate STL; every new control has a hover tip; old block JSON imports as block.
- [ ] Implement; full unit + e2e; commit `feat: add the plaque style to the name organiser editor`.

### Task 7: Fixtures, docs and validation

**Files:** `scripts/name-organiser-fixtures.mjs` (append plaque cases `07-plaque-follow`, `08-plaque-cloud-square`, `09-plaque-rounded-rect-no-rims`), `validation/name-organiser-stl/`, `NAME_ORGANISERS.md`, `README.md`, `ARCHITECTURE.md`, `DESIGN_FILES.md`.

- [ ] Regenerate; confirm the first 12 fixtures are byte-identical (git diff shows only additions); `npm run verify:stl`; docs: plaque printing guide (colour change at plate thickness, 0.2/0.12 mm layers, glue, no supports), font credits; full build, unit, e2e; commit `docs: describe the plaque style and cloud rims`.
