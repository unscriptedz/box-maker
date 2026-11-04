# Name Organiser Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the `name-organiser` design type: a compartment tray whose front carries a name in bulky 3D letters, exported as two support-free STL parts (tray with letter pockets, letters laid face down).

**Architecture:** A new generator folder mirrors `storage-organiser` and reuses its tray CAD, grid layout, top-down layout and 3D divider editing through a `toTray`/`withLayout` adapter. Text rendering is generalised to bundled fonts with per-character placement. `GeometryMesh` gains optional `parts` so the worker, export panel and viewport can carry multi-part designs without changing box or organiser output.

**Tech Stack:** TypeScript, React 19, three.js `FontLoader` typeface JSON, Manifold CAD WASM, Vitest, Playwright, `opentype.js` (dev only, font conversion).

**Spec:** `docs/superpowers/specs/2026-11-04-name-organiser-design.md`

## Global Constraints

- All 21 existing STL fixtures (`validation/stl`, `validation/organiser-stl`) stay byte-identical; `npm run verify:stl` and the fixture-hash unit tests must pass unchanged.
- Box and organiser storage keys, file formats, parameter schemas and UI copy asserted by existing e2e specs are unchanged except where a test counts design types.
- Coordinates: millimetres, Z up, exterior bottom at Z = 0, tray centred on the origin, X along the name, front at negative Y.
- Defaults from the spec: name "Chloe", font `archivo-black`, letterHeight 60, letterDepth 20, letterSpacing 2, trayDepth 80, trayHeight 60, wallThickness 3, floorThickness 3, lengthMode `fit`, endMargin 0, pocketDepth 1, pocketClearance 0.15, layout `{ kind: 'grid', rows: 1, columns: 3, dividerThickness: 2, dividerHeight: 57, heightMode: 'tray' }`.
- Ranges: letterHeight 10–200, letterDepth 2–100, letterSpacing −20–100, trayDepth 10–500, trayHeight 5–500, wallThickness 0.6–100 and ≥ pocketDepth + 0.6, floorThickness 0.6–100, trayLength 10–500, endMargin 0–100, pocketDepth 0–10, pocketClearance 0–1, name 1–24 characters.
- Storage keys `formbox.name-organisers.v1` / `formbox.name-organiser-draft.v1`; file format `formbox-name-organiser`, version 1, units `mm`.
- Fonts: Archivo Black, Sniglet ExtraBold, Lilita One, SIL OFL 1.1, licence texts in `public/licenses/` and in the offline precache list.
- Commits use Conventional Commits and end with `Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>`. Run the relevant tests before each commit.

## Review Focus

1. A name of only spaces or punctuation the font lacks must give a clear error, not an empty or crashing CAD call (Task 5 and Task 6 tests).
2. A dot or mark that floats above the tray (lowercase "i" with a tall letterHeight and a short tray) must be rejected with a message naming the fix (Task 5 test, Task 6 test).
3. Negative letter spacing that merges letters must still produce valid, disjoint-from-tray geometry and the right island count (Task 6 test).
4. Switching to a custom length shorter than the name must keep exporting while every island still touches the tray face, and must reject lengths that leave an island beyond the ends (Task 5 and Task 6 tests).
5. Importing a name-organiser file while a box is open must switch types through the existing review and keep the box draft (Task 8 e2e test).

---

### Task 1: Bundled display fonts and name rendering

**Files:**
- Create: `scripts/convert-fonts.mjs`, `src/fonts/index.ts`, `src/fonts/archivo-black.typeface.json`, `src/fonts/sniglet.typeface.json`, `src/fonts/lilita-one.typeface.json`, `public/licenses/archivo-black.txt`, `public/licenses/sniglet.txt`, `public/licenses/lilita-one.txt`, `src/geometry/name-text.ts`
- Modify: `package.json` (devDependency `opentype.js`, script `fonts:convert`), `vite.config.ts:9` (publicAssets list)
- Test: `tests/name-text.test.ts`

**Interfaces:**
- Produces: `FONT_IDS: readonly ['archivo-black', 'sniglet', 'lilita-one']`, `type FontId`, `FONT_LABELS: Record<FontId, string>` ("Archivo Black", "Sniglet", "Lilita One"), `getFont(id: FontId): Font` (three `Font`, parsed once and cached) in `src/fonts/index.ts`.
- Produces: in `src/geometry/name-text.ts`: `unsupportedNameCharacters(name: string, font: FontId): string[]` (unique characters without a glyph, spaces allowed), `renderName(name: string, font: FontId, letterHeight: number, letterSpacing: number): RenderedName | null` where `interface RenderedName { polygons: Point2[][]; islands: { minX: number; maxX: number; minY: number; maxY: number }[]; width: number; height: number }`. Polygons are outer CCW / holes CW, scaled so the bounding-box height equals `letterHeight`, centred on X = 0 with minimum Y = 0. `islands` is one bounding box per outer contour. Returns `null` when no glyph produces an outline.

- [ ] **Step 1: Add the conversion script and run it**

`npm install -D opentype.js@2.0.0`. Write `scripts/convert-fonts.mjs`: for each of `[['archivo-black', 'ofl/archivoblack/ArchivoBlack-Regular.ttf'], ['sniglet', 'ofl/sniglet/Sniglet-ExtraBold.ttf'], ['lilita-one', 'ofl/lilitaone/LilitaOne-Regular.ttf']]` download the TTF and its sibling `OFL.txt` from `https://raw.githubusercontent.com/google/fonts/main/`, parse with `opentype.parse`, and write `src/fonts/<id>.typeface.json` with `{ glyphs, familyName, resolution: unitsPerEm, boundingBox, ascender, descender, underlinePosition, underlineThickness, lineHeight, cssFontWeight, cssFontStyle, original_font_information: { copyright, license: 'SIL Open Font License 1.1' } }`. Include characters U+0020–U+007E and U+00C0–U+00FF that have a glyph. Each glyph is `{ ha: advanceWidth, x_min, x_max, o }` where `o` is the path commands in font units, space separated, using three.js order: `m x y`, `l x y`, `q endX endY cx cy`, `b endX endY c1x c1y c2x c2y`, `z` dropped. Write the licence text to `public/licenses/<id>.txt`. Add `"fonts:convert": "node scripts/convert-fonts.mjs"` to `package.json`. Run it and commit the generated JSON and licences.

- [ ] **Step 2: Write the failing tests**

```ts
// tests/name-text.test.ts
import { describe, expect, it } from 'vitest';
import { FONT_IDS, getFont } from '../src/fonts';
import { renderName, unsupportedNameCharacters } from '../src/geometry/name-text';

describe('bundled fonts', () => {
  it.each(FONT_IDS)('%s parses and has capital, lowercase and digit glyphs', (id) => {
    const font = getFont(id);
    for (const character of 'AZaz09') expect(font.data.glyphs[character]).toBeDefined();
    expect(getFont(id)).toBe(font);
  });
  it('lists unsupported characters once and allows spaces', () => {
    expect(unsupportedNameCharacters('Zoë ★★', 'archivo-black')).toEqual(['★']);
    expect(unsupportedNameCharacters('a b', 'sniglet')).toEqual([]);
  });
});

describe('renderName', () => {
  it('scales the name to the requested height and centres it', () => {
    const rendered = renderName('Chloe', 'archivo-black', 60, 2)!;
    const ys = rendered.polygons.flat().map(([, y]) => y), xs = rendered.polygons.flat().map(([x]) => x);
    expect(Math.min(...ys)).toBeCloseTo(0, 6);
    expect(Math.max(...ys)).toBeCloseTo(60, 6);
    expect(Math.min(...xs) + Math.max(...xs)).toBeCloseTo(0, 6);
    expect(rendered.height).toBeCloseTo(60, 6);
    expect(rendered.width).toBeCloseTo(Math.max(...xs) - Math.min(...xs), 6);
  });
  it('adds letter spacing between characters only', () => {
    const tight = renderName('HH', 'lilita-one', 40, 0)!, loose = renderName('HH', 'lilita-one', 40, 5)!;
    expect(loose.width - tight.width).toBeCloseTo(5, 6);
    expect(renderName('H', 'lilita-one', 40, 5)!.width).toBeCloseTo(renderName('H', 'lilita-one', 40, 0)!.width, 6);
  });
  it('reports one island per outer contour with holes wound clockwise', () => {
    const rendered = renderName('io', 'sniglet', 30, 1)!;
    expect(rendered.islands).toHaveLength(3);
    const signedArea = (polygon: [number, number][]) => polygon.reduce((sum, [x, y], i) => { const [nx, ny] = polygon[(i + 1) % polygon.length]; return sum + x * ny - nx * y; }, 0) / 2;
    expect(rendered.polygons.filter((polygon) => signedArea(polygon) < 0)).toHaveLength(1);
  });
  it('returns null for names without outlines', () => {
    expect(renderName('   ', 'archivo-black', 60, 2)).toBeNull();
    expect(renderName('', 'archivo-black', 60, 2)).toBeNull();
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx.cmd vitest run tests/name-text.test.ts`
Expected: FAIL, modules `../src/fonts` and `../src/geometry/name-text` not found.

- [ ] **Step 4: Implement `src/fonts/index.ts` and `src/geometry/name-text.ts`**

`getFont` parses each JSON with `new FontLoader().parse(data)` on first use. `renderName`: for each character, `font.generateShapes(character, 1)` → `extractPoints(16)` → contours via the same closing/winding rule as `textContours` in `src/geometry/text.ts` (extract that rule into an exported `shapeContours(shape): Point2[][]` helper in `text.ts` and reuse it). Advance per character is `glyph.ha / font.data.resolution` at size 1; spaces advance without outlines. First pass collects contours at size 1 and the overall min/max Y; `scale = letterHeight / (maxY − minY)`; second pass positions character `i` at `x = Σ advances_before × scale + i × letterSpacing`, scales, then shifts all points so min Y = 0 and the X centre is 0. `islands` are bounding boxes of positive-area polygons.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx.cmd vitest run tests/name-text.test.ts tests/geometry.test.ts`
Expected: PASS, including the unchanged box label tests.

- [ ] **Step 6: Add licences to the offline precache and commit**

Add `'licenses/archivo-black.txt', 'licenses/sniglet.txt', 'licenses/lilita-one.txt'` to `publicAssets` in `vite.config.ts`. Run `npm.cmd run build` and confirm `dist/sw.js` lists them.

```bash
git add package.json package-lock.json scripts/convert-fonts.mjs src/fonts public/licenses src/geometry/name-text.ts src/geometry/text.ts tests/name-text.test.ts vite.config.ts
git commit -m "feat: bundle display fonts and per-character name rendering"
```

---

### Task 2: Multi-part geometry meshes and per-part STL export

**Files:**
- Modify: `src/geometry/types.ts`, `src/geometry/mesh.ts`, `src/geometry.worker.ts:18`, `src/export.ts:10`, `src/studio/ExportPanel.tsx`, `src/studio/DesignStudio.tsx:291` (exportStl)
- Test: `tests/mesh.test.ts`, `tests/export-state.test.ts` (unchanged), `e2e/export-panel.spec.ts` (unchanged, must still pass)

**Interfaces:**
- Produces: in `src/geometry/types.ts`:
  ```ts
  export interface GeometryPart { id: string; label: string; filename: string; mesh: GeometryMesh; /** Triangles this part contributes to the preview mesh, in part order. */ previewTriangles: number; }
  export interface GeometryMesh { …existing fields; parts?: readonly GeometryPart[]; }
  ```
- Produces: `composeParts(parts: readonly { id: string; label: string; filename: string; preview: GeometryMesh; mesh: GeometryMesh }[]): GeometryMesh` in `src/geometry/mesh.ts`: concatenates the `preview` meshes (indices offset), sums volume, surface area and triangle count from the previews, merges bounds, and sets `parts` with `previewTriangles = preview.triangleCount`.
- Produces: `downloadStl(mesh: GeometryMesh, name: string, suffix?: string): Promise<boolean>` writing `<stem>-<suffix>.stl` when a suffix is given.
- Produces: `ExportPanel` prop `onExportPart: (part: GeometryPart) => void`; when `currentMesh.parts` exists it renders one primary button per part with text `Export ${label} STL` (aria-label the same) instead of the single `Export STL` button, and "Printable parts" shows `parts.length`.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/mesh.test.ts (append)
describe('composeParts', () => {
  const cube = (offset: number): GeometryMesh => ({ positions: new Float32Array([0 + offset, 0, 0, 1 + offset, 0, 0, 0 + offset, 1, 0, 0 + offset, 0, 1]), indices: new Uint32Array([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]), volume: 1 / 6, surfaceArea: 2, triangleCount: 4, bounds: { min: [offset, 0, 0], max: [1 + offset, 1, 1] } });
  it('concatenates previews, keeps part meshes and records preview ranges', () => {
    const composed = composeParts([{ id: 'a', label: 'A', filename: 'a', preview: cube(0), mesh: cube(10) }, { id: 'b', label: 'B', filename: 'b', preview: cube(5), mesh: cube(20) }]);
    expect(composed.triangleCount).toBe(8);
    expect(composed.positions).toHaveLength(24);
    expect(Array.from(composed.indices.slice(12))).toEqual([4, 6, 5, 4, 5, 7, 4, 7, 6, 5, 6, 7]);
    expect(composed.volume).toBeCloseTo(1 / 3, 12);
    expect(composed.bounds).toEqual({ min: [0, 0, 0], max: [6, 1, 1] });
    expect(composed.parts!.map((part) => [part.id, part.previewTriangles, part.mesh.bounds.min[0]])).toEqual([['a', 4, 10], ['b', 4, 20]]);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx.cmd vitest run tests/mesh.test.ts`
Expected: FAIL, `composeParts` is not exported.

- [ ] **Step 3: Implement the types, `composeParts`, worker transfer, `downloadStl` suffix, `ExportPanel` and `DesignStudio`**

Worker: add every part's `positions.buffer` and `indices.buffer` to the transfer list. `DesignStudio.exportStl(part?: GeometryPart)` passes `part.mesh` and `part.filename`; the success toast is unchanged. `ExportPanel` keeps the existing single-button markup when `parts` is absent so `e2e/export-panel.spec.ts` passes unchanged.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx.cmd vitest run tests/mesh.test.ts tests/export-state.test.ts && npx.cmd playwright test e2e/export-panel.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/geometry/types.ts src/geometry/mesh.ts src/geometry.worker.ts src/export.ts src/studio/ExportPanel.tsx src/studio/DesignStudio.tsx tests/mesh.test.ts
git commit -m "feat: carry multi-part meshes through the worker and export one STL per part"
```

---

### Task 3: Per-part colours in the viewport

**Files:**
- Modify: `src/components/Viewport.tsx:121,226-235`
- Test: `tests/viewport-rendering.test.ts` (add a pure helper test), `e2e/ui-polish.spec.ts` (unchanged)

**Interfaces:**
- Produces: `partColours(mesh: GeometryMesh): Float32Array | null` in `src/components/viewport-rendering.ts`: `null` without parts; otherwise one RGB triple per vertex, vertices owned by the triangles of part `i` taking palette colour `i` from `PART_PALETTE = [[0.902, 0.722, 0.604], [0.882, 0.478, 0.573], [0.60, 0.72, 0.86]]` (cycled).

- [ ] **Step 1: Write the failing test**

```ts
// tests/viewport-rendering.test.ts (append)
it('colours vertices by part and returns null for single meshes', () => {
  const single: GeometryMesh = { positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]), volume: 1, surfaceArea: 1, triangleCount: 1, bounds: { min: [0, 0, 0], max: [1, 1, 1] } };
  expect(partColours(single)).toBeNull();
  const two: GeometryMesh = { ...single, positions: new Float32Array(18), indices: new Uint32Array([0, 1, 2, 3, 4, 5]), triangleCount: 2, parts: [
    { id: 'a', label: 'A', filename: 'a', mesh: single, previewTriangles: 1 }, { id: 'b', label: 'B', filename: 'b', mesh: single, previewTriangles: 1 }] };
  const colours = partColours(two)!;
  expect(Array.from(colours.slice(0, 3))).toEqual(PART_PALETTE[0]);
  expect(Array.from(colours.slice(9, 12))).toEqual(PART_PALETTE[1]);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx.cmd vitest run tests/viewport-rendering.test.ts`
Expected: FAIL, `partColours` not exported.

- [ ] **Step 3: Implement `partColours` and use it in `Viewport.tsx`**

In the mesh effect: when `partColours(mesh)` returns an array, set a `color` attribute, `material.vertexColors = true` and `material.color.set(0xffffff)`; otherwise remove the attribute, `vertexColors = false`, `material.color.set(0xe6b89a)`; set `material.needsUpdate = true` when the flag changes.

- [ ] **Step 4: Run tests**

Run: `npx.cmd vitest run tests/viewport-rendering.test.ts && npx.cmd playwright test e2e/ui-polish.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/Viewport.tsx src/components/viewport-rendering.ts tests/viewport-rendering.test.ts
git commit -m "feat: colour multi-part previews by part"
```

---

### Task 4: Name organiser parameters, schema and persistence

**Files:**
- Create: `src/generators/name-organiser/parameters.ts`, `src/generators/name-organiser/schema.ts`, `src/generators/name-organiser/persistence.ts`
- Test: `tests/name-organiser.test.ts`

**Interfaces:**
- Produces: `interface NameOrganiserParameters` exactly as the spec, `DEFAULT_NAME_ORGANISER`, `nameOrganiserDescriptor = { id: 'name-organiser', createDefaultParameters }`, `parseNameOrganiserParameters(value: unknown): NameOrganiserParameters` (strict: exact keys, `trayLength` present if and only if `lengthMode === 'custom'`, `font` an enum of `FONT_IDS`, layout parsed by the organiser's rules), `parseStoredNameOrganiser(value: unknown): NameOrganiserParameters | null`, `nameOrganiserStorage`, `nameOrganiserFiles` (format `formbox-name-organiser`, invalid-format message "This is not a Formbox name organiser file.").

- [ ] **Step 1: Write the failing tests**

```ts
// tests/name-organiser.test.ts
describe('name organiser schema and persistence', () => {
  it('round-trips defaults through the strict parser and the JSON codec', () => {
    const p = nameOrganiserDescriptor.createDefaultParameters();
    expect(parseNameOrganiserParameters(JSON.parse(JSON.stringify(p)))).toEqual(p);
    const file = nameOrganiserFiles.encode({ name: 'Chloe caddy', parameters: p });
    expect(JSON.parse(file)).toMatchObject({ format: 'formbox-name-organiser', version: 1, units: 'mm' });
    expect(nameOrganiserFiles.decode(file)).toEqual({ name: 'Chloe caddy', parameters: p });
  });
  it.each([
    ['extra field', { extra: 1 }], ['custom length without mode', { trayLength: 200 }], ['custom mode without length', { lengthMode: 'custom' }],
    ['unknown font', { font: 'comic' }], ['multi-line name', { name: 'a\nb' }], ['non-numeric depth', { letterDepth: '20' }],
  ])('rejects %s', (_, overrides) => {
    expect(() => parseNameOrganiserParameters({ ...DEFAULT_NAME_ORGANISER, ...overrides })).toThrow();
    expect(parseStoredNameOrganiser({ ...DEFAULT_NAME_ORGANISER, ...overrides })).toBeNull();
  });
  it('accepts a custom length and arranged dividers', () => {
    const p = { ...DEFAULT_NAME_ORGANISER, lengthMode: 'custom' as const, trayLength: 250, layout: { ...DEFAULT_NAME_ORGANISER.layout, columnPositions: [80, 160] } };
    expect(parseNameOrganiserParameters(p)).toEqual(p);
  });
  it('uses its own storage keys', () => {
    expect(nameOrganiserStorage.loadDesigns()).toEqual([]);
    nameOrganiserStorage.saveDesign({ id: 'n1', name: 'Chloe', parameters: DEFAULT_NAME_ORGANISER, updatedAt: '2026-11-04T00:00:00.000Z' });
    expect(JSON.parse(localStorage.getItem('formbox.name-organisers.v1')!).designs).toHaveLength(1);
    expect(localStorage.getItem('formbox.organisers.v1')).toBeNull();
  });
});
```

Use the same localStorage stub pattern as `tests/storage.test.ts`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx.cmd vitest run tests/name-organiser.test.ts`
Expected: FAIL, modules missing.

- [ ] **Step 3: Implement the three modules**

`schema.ts` reuses `plainRecord`, `finiteNumber`, `enumChoice`, and the organiser's layout parsing by exporting `parseGridLayout(value: unknown): GridLayout` from `src/generators/storage-organiser/schema.ts` (extracted from `parseOrganiserParameters`, which keeps using it; organiser tests must still pass). Name validation in the parser: string, no `\r\n\t`, length ≤ 24 (geometry rules live in Task 5).

- [ ] **Step 4: Run tests**

Run: `npx.cmd vitest run tests/name-organiser.test.ts tests/organiser.test.ts tests/design-file.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/generators/name-organiser src/generators/storage-organiser/schema.ts tests/name-organiser.test.ts
git commit -m "feat: add name organiser parameters, strict schema and persistence"
```

---

### Task 5: Derived tray, measurements, validation and warnings

**Files:**
- Create: `src/generators/name-organiser/layout.ts`
- Test: `tests/name-organiser.test.ts` (append)

**Interfaces:**
- Consumes: `renderName`, `unsupportedNameCharacters` (Task 1); `validateOrganiser`, `gridMeasurements` from the organiser layout.
- Produces:
  ```ts
  export function trayLength(p: NameOrganiserParameters): number;          // custom → trayLength; fit → name width + 2·endMargin, or 10 when the name has no outline
  export function toTray(p: NameOrganiserParameters): OrganiserParameters;  // { length: trayLength(p), width: trayDepth, height: trayHeight, wallThickness, floorThickness, layout }
  export function withLayout(p: NameOrganiserParameters, tray: OrganiserParameters): NameOrganiserParameters; // copies tray.layout only
  export function nameMetrics(p): { width: number; height: number; length: number; overallDepth: number; overallHeight: number } | null;
  export function validateNameOrganiser(p: NameOrganiserParameters): string[];
  export function nameOrganiserWarnings(p: NameOrganiserParameters): string[];
  export function editNameOrganiserNumber(p, key: NumericKey, value: number): NameOrganiserParameters; // layout keys delegate to editOrganiserNumber through toTray/withLayout so arranged dividers rescale when the length changes
  ```
  `overallDepth = trayDepth + letterDepth − pocketDepth`, `overallHeight = max(trayHeight, letterHeight)`.

- [ ] **Step 1: Write the failing tests**

```ts
describe('name organiser layout', () => {
  const p = DEFAULT_NAME_ORGANISER;
  it('fits the tray to the name and derives the organiser tray', () => {
    const metrics = nameMetrics(p)!;
    expect(trayLength(p)).toBeCloseTo(metrics.width, 9);
    expect(trayLength({ ...p, endMargin: 5 })).toBeCloseTo(metrics.width + 10, 9);
    expect(trayLength({ ...p, lengthMode: 'custom', trayLength: 300 })).toBe(300);
    expect(toTray(p)).toEqual({ length: trayLength(p), width: 80, height: 60, wallThickness: 3, floorThickness: 3, layout: p.layout });
    expect(withLayout(p, { ...toTray(p), length: 999, layout: { ...p.layout, columns: 4 } })).toEqual({ ...p, layout: { ...p.layout, columns: 4 } });
    expect(metrics.overallDepth).toBeCloseTo(99, 9);
    expect(metrics.overallHeight).toBe(60);
  });
  it('validates ranges, names and pockets', () => {
    expect(validateNameOrganiser(p)).toEqual([]);
    expect(validateNameOrganiser({ ...p, name: '   ' })).toEqual(['Type a name with at least one letter.']);
    expect(validateNameOrganiser({ ...p, name: 'Zo★' })[0]).toContain('does not contain: ★');
    expect(validateNameOrganiser({ ...p, wallThickness: 1.4 })).toContain('Wall thickness must be at least 1.6 mm so the 1 mm pockets leave 0.6 mm of wall.');
    expect(validateNameOrganiser({ ...p, letterHeight: 5 })).toContain('Letter height must be between 10 and 200 mm.');
    expect(validateNameOrganiser({ ...p, name: 'i', trayHeight: 20, letterHeight: 60 })).toContain('Part of the name sits above the tray with nothing behind it. Increase the tray height or reduce the letter height.');
    expect(validateNameOrganiser({ ...p, lengthMode: 'custom', trayLength: 60 })).toContain('Part of the name falls beyond the tray ends. Increase the tray length or reduce the letter size.');
    expect(validateNameOrganiser({ ...p, lengthMode: 'custom', trayLength: trayLength(p) - 10 })).toEqual([]);
    expect(validateNameOrganiser({ ...p, layout: { ...p.layout, columns: 200 } })).not.toEqual([]);
  });
  it('warns about build plates', () => {
    expect(nameOrganiserWarnings(p)).toEqual([`Overall length ${formatMm(trayLength(p))} mm exceeds a 180 mm bed (A1 mini).`]);
    expect(nameOrganiserWarnings({ ...p, name: 'Jo' })).toEqual([]);
    expect(nameOrganiserWarnings({ ...p, name: 'Melanie Rose' })).toEqual([expect.stringContaining('exceeds a 256 mm bed')]);
  });
  it('rescales arranged dividers when the name changes the length', () => {
    const arranged = { ...p, layout: { ...p.layout, columnPositions: [50, 150] } };
    const longer = editNameOrganiserNumber(arranged, 'letterSpacing', 10);
    expect(longer.layout.columnPositions![0] / (trayLength(longer) - 6)).toBeCloseTo(50 / (trayLength(arranged) - 6), 9);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx.cmd vitest run tests/name-organiser.test.ts -t "layout"`
Expected: FAIL, module missing.

- [ ] **Step 3: Implement `layout.ts`**

Island overlap test: with `metrics` from `renderName`, the tray face spans X ∈ [−length/2, length/2], Z ∈ [0, trayHeight]; an island fails when `minY ≥ trayHeight` ("sits above") or `maxX ≤ −length/2 || minX ≥ length/2` ("beyond the ends"). Warnings use thresholds 180 and 256 on `trayLength(p)`, reporting only the largest exceeded bed. `editNameOrganiserNumber` for `letterHeight`, `letterSpacing`, `endMargin`, `trayLength` and `wallThickness` must rescale arranged positions: call `editOrganiserNumber(toTray(before), 'length', trayLength(after))` and copy its layout.

- [ ] **Step 4: Run tests**

Run: `npx.cmd vitest run tests/name-organiser.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/generators/name-organiser/layout.ts tests/name-organiser.test.ts
git commit -m "feat: derive the name organiser tray and validate names, pockets and plates"
```

---

### Task 6: CAD construction of the two parts

**Files:**
- Modify: `src/generators/storage-organiser/generate.ts` (split `buildTrayWithWalls` into `trayWithWallsSolid` + extraction)
- Create: `src/generators/name-organiser/generate.ts`, `src/generators/name-organiser/definition.ts`
- Modify: `src/generators/index.ts`
- Test: `tests/name-organiser-geometry.test.ts`, `tests/generators.test.ts` (fixture hashes unchanged)

**Interfaces:**
- Produces: `trayWithWallsSolid(module, p: TrayDimensions, walls, own): Manifold` in the organiser's `generate.ts`, returning the un-simplified solid; `buildTrayWithWalls` becomes `extractMesh(p.sideHeights ? own(solid.simplify()) : solid)` on that result (byte-identical output).
- Produces: `buildNameOrganiser(module: ManifoldModule, p: NameOrganiserParameters): GeometryMesh` returning `composeParts([{ id: 'tray', label: 'tray', filename: 'tray', … }, { id: 'letters', label: 'letters', filename: 'letters', … }])`; `nameOrganiserGenerator` via `defineGenerator`; registered in `generators`.
- Letters part mesh: the assembled letters rotated `[90, 0, 0]` and translated so min Z = 0 and the Y centre is 0 (face down). Tray part mesh: the pocketed tray as assembled.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/name-organiser-geometry.test.ts
const build = (overrides: Partial<NameOrganiserParameters> = {}) => generateGeometry(module, 'name-organiser', { ...DEFAULT_NAME_ORGANISER, ...overrides });
it('builds a tray with pockets and face-down letters as two closed parts', () => {
  const mesh = build();
  expect(mesh.parts!.map((part) => part.id)).toEqual(['tray', 'letters']);
  const [tray, letters] = mesh.parts!;
  for (const part of [tray, letters]) { const metrics = inspectStl(encodeBinaryStl(part.mesh)); expect(metrics.volume).toBeCloseTo(part.mesh.volume, 1); }
  expect(inspectStl(encodeBinaryStl(letters.mesh)).components).toBe(5);
  expect(letters.mesh.bounds.min[2]).toBeCloseTo(0, 5);
  expect(letters.mesh.bounds.max[2]).toBeCloseTo(20, 5);
  expect(letters.mesh.bounds.max[1] - letters.mesh.bounds.min[1]).toBeCloseTo(60, 5);
  const plain = generateGeometry(module, 'storage-organiser', toTray(DEFAULT_NAME_ORGANISER));
  expect(tray.mesh.volume).toBeLessThan(plain.volume);
  expect(plain.volume - tray.mesh.volume).toBeLessThan(renderName('Chloe', 'archivo-black', 60, 2)!.width * 60 * 1 * 1.2);
  expect(mesh.triangleCount).toBe(tray.previewTriangles + letters.previewTriangles);
  expect(mesh.bounds.min[1]).toBeCloseTo(-40 - 19, 5);
});
it('keeps letters clear of the tray by the pocket clearance', () => {
  const allocated: { delete(): void }[] = [];
  const own = <T extends { delete(): void }>(value: T): T => { allocated.push(value); return value; };
  try {
    const { tray, letters } = buildNameOrganiserSolids(module, DEFAULT_NAME_ORGANISER, own);
    expect(own(tray.intersect(letters)).volume()).toBe(0);
    // Clearance widens the pockets: a zero-clearance tray keeps more material.
    const tight = buildNameOrganiserSolids(module, { ...DEFAULT_NAME_ORGANISER, pocketClearance: 0 }, own).tray;
    expect(tight.volume()).toBeGreaterThan(tray.volume());
    expect(own(tight.intersect(letters)).volume()).toBeCloseTo(0, 6);
  } finally { for (const value of allocated.reverse()) value.delete(); }
});
it('island count follows the name and merged letters', () => {
  expect(inspectStl(encodeBinaryStl(build({ name: 'io', font: 'sniglet' }).parts![1].mesh)).components).toBe(3);
  expect(inspectStl(encodeBinaryStl(build({ name: 'HH', letterSpacing: -8 }).parts![1].mesh)).components).toBe(1);
});
it.each(FONT_IDS)('builds every font with lowercase, dots and descenders', (font) => {
  const mesh = build({ font, name: 'Jiggly pj' });
  expect(mesh.parts).toHaveLength(2);
});
it('rejects floating marks and unsupported characters from the worker contract', () => {
  expect(() => build({ name: 'i', trayHeight: 20 })).toThrow(/above the tray/);
  expect(() => build({ name: '★' })).toThrow(/does not contain/);
  expect(() => build({ name: '  ' })).toThrow(/at least one letter/);
});
it('builds without pockets and with custom lengths', () => {
  const noPockets = build({ pocketDepth: 0 });
  expect(noPockets.parts![0].mesh.volume).toBeCloseTo(generateGeometry(module, 'storage-organiser', toTray({ ...DEFAULT_NAME_ORGANISER, pocketDepth: 0 })).volume, 6);
  expect(build({ lengthMode: 'custom', trayLength: 300 }).parts![0].mesh.bounds.max[0]).toBeCloseTo(150, 5);
  expect(build({ lengthMode: 'custom', trayLength: trayLength(DEFAULT_NAME_ORGANISER) - 10 }).parts).toHaveLength(2);
});
```

Add `components` (connected component count) to the return value of `tests/helpers/inspect-stl.ts` and relax its single-component assertion to a returned number (existing callers assert `connected`/components as they do now; check each call site). Replace the pseudo-test "keeps letters clear" with: export `pocketOutline(module, p, own): CrossSection` and assert `trayTotal.intersect(lettersAssembled).volume()` is 0 using an exported `buildNameOrganiserSolids(module, p, own)` that returns `{ tray, letters }` Manifolds.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx.cmd vitest run tests/name-organiser-geometry.test.ts`
Expected: FAIL, unsupported generator.

- [ ] **Step 3: Implement the organiser split and `generate.ts`**

Construction (all objects registered with `own`):
1. `errors = validateNameOrganiser(p)`; throw joined.
2. `tray = trayWithWallsSolid(module, toTray(p), resolveGrid(toTray(p)), own)`.
3. `rendered = renderName(...)`; `letters2D = new CrossSection(rendered.polygons, 'Positive')`.
4. If `pocketDepth > 0`: `pocket2D = pocketClearance > 0 ? letters2D.offset(pocketClearance, 'Round', 2, 16) : letters2D`; `pocket = pocket2D.extrude(pocketDepth + 0.05).rotate([90, 0, 0]).translate([0, -trayDepth/2 + pocketDepth, 0])`; `tray = tray.subtract(pocket)`. Then assert `tray.intersect(lettersAssembled).volume() === 0` is not needed; the test covers it.
5. `lettersAssembled = letters2D.extrude(letterDepth).rotate([90, 0, 0]).translate([0, -trayDepth/2 + pocketDepth, 0])`.
6. `lettersFlat = lettersAssembled.rotate([90, 0, 0])` then translate by `[0, letterHeight/2, trayDepth/2 + letterDepth - pocketDepth]` so min Z = 0; verify with `boundingBox()` and correct with a final translate if the computed offset differs by more than 1e-9.
7. `return composeParts([{ id: 'tray', label: 'tray', filename: 'tray', preview: extractMesh(tray), mesh: extractMesh(tray) }, { id: 'letters', label: 'letters', filename: 'letters', preview: extractMesh(lettersAssembled), mesh: extractMesh(lettersFlat) }])` (extract the tray once and reuse the object).

- [ ] **Step 4: Run tests**

Run: `npx.cmd vitest run tests/name-organiser-geometry.test.ts tests/organiser.test.ts tests/generators.test.ts tests/container.test.ts`
Expected: PASS; organiser fixture hashes unchanged.

- [ ] **Step 5: Commit**

```bash
git add src/generators/storage-organiser/generate.ts src/generators/name-organiser/generate.ts src/generators/name-organiser/definition.ts src/generators/index.ts tests/name-organiser-geometry.test.ts tests/helpers/inspect-stl.ts
git commit -m "feat: build name organiser trays with letter pockets and face-down letters"
```

---

### Task 7: STL fixtures and independent verification

**Files:**
- Create: `scripts/name-organiser-fixtures.mjs`, `validation/name-organiser-stl/` (STLs + `manifest.json`)
- Modify: `scripts/verify-stl.mjs:5,60-61`, `package.json` scripts, `.github/workflows/verify.yml` (artifact upload of the new folder next to the existing ones), `tests/generators.test.ts` (hash comparison for the new manifest)

**Interfaces:**
- Manifest entries gain `part: 'tray' | 'letters'` and `components: number`; `verify-stl.mjs` accepts `--name-organiser`, asserts the component count equals `fixture.components ?? 1`, and `npm run verify:stl` runs all three.

- [ ] **Step 1: Write the fixture script**

Cases: `01-default`, `02-sniglet-lowercase` (`{ font: 'sniglet', name: 'Melanie' }`), `03-lilita-tall-letters` (`{ font: 'lilita-one', name: 'Noah', letterHeight: 80, trayHeight: 50 }`), `04-custom-length-arranged` (`{ lengthMode: 'custom', trayLength: 300, layout: { …, rows: 2, columns: 3, columnPositions: [90, 200], rowPositions: [30] } }`), `05-no-pockets` (`{ pocketDepth: 0 }`), `06-precision` (`{ name: 'Ava', letterHeight: 55.123456, letterDepth: 17.654321, letterSpacing: 1.234567, trayDepth: 83.456789, trayHeight: 61.234567, wallThickness: 2.345678, floorThickness: 2.456789, pocketDepth: 0.876543, pocketClearance: 0.123456 }`). Each case writes `<case>-tray.stl` and `<case>-letters.stl`; `volumeMm3` is the part mesh volume from Manifold (documented as such in the manifest, `volumeSource: 'cad'`).

- [ ] **Step 2: Generate, verify and add the hash test**

Run: `npm.cmd run fixtures:name-organiser && npm.cmd run verify:stl`
Expected: 10 + 11 + 12 files checked. Add to `tests/generators.test.ts` a case that regenerates each name-organiser fixture and compares SHA-256 with the manifest, like the organiser cases.

- [ ] **Step 3: Run the unit suite**

Run: `npx.cmd vitest run`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add scripts/name-organiser-fixtures.mjs scripts/verify-stl.mjs validation/name-organiser-stl package.json .github/workflows/verify.yml tests/generators.test.ts
git commit -m "test: add name organiser STL fixtures and verification"
```

---

### Task 8: Editor, studio module, registration and browser tests

**Files:**
- Create: `src/generators/name-organiser/NameOrganiserEditor.tsx`, `src/generators/name-organiser/studio.tsx`, `src/generators/name-organiser/name-organiser.css`, `e2e/name-organiser.spec.ts`
- Modify: `src/App.tsx:9` (module list and stored-selection fallback), `e2e/library.spec.ts:47-51,160-190` (three types), `src/components/ui/precision.ts` only if a formatting helper is needed

**Interfaces:**
- Consumes: `OrganiserLayout`, `organiserSurfaces`, `moveOrganiserSurface`, `actOnOrganiserSurface`, `toTray`, `withLayout`, `editNameOrganiserNumber`, `nameMetrics`, `validateNameOrganiser`, `nameOrganiserWarnings`, `FONT_IDS`, `FONT_LABELS`.
- Produces: `nameOrganiserStudioModule: StudioModule<NameOrganiserParameters>` with `label: 'Name Organiser'`, `description: 'A compartment tray fronted by a name in bulky 3D letters, printed as two parts.'`, `defaultName: 'Name caddy'`, `untitledName: 'Untitled name organiser'`, `filename: 'name-organiser'`, `backToEditorLabel: 'Back to your name organiser'`, `history: true`, `Layout` adapter, `viewportEditing` limited to ids starting with `column-` or `row-`, `measurements: (p) => [length, overallDepth, overallHeight]`, `exportSummary.partCount: 2`.
- Editor accessible names: textbox "Name", combobox "Font", textboxes "Letter height", "Letter depth", "Letter spacing", "Tray depth", "Tray height", "End margin", "Tray length" (custom only), "Rows", "Columns", "Divider thickness", "Divider height", "Wall thickness", "Floor thickness", "Pocket depth", "Pocket clearance"; radio group "Tray length" with options "Fit the name" / "Custom". Hints: `data-testid="name-width"` showing `Name width × height: … × … mm`, `data-testid="overall-size"`, warnings in `role="note"` elements with class `plate-warning`, and a fixed "How to print" paragraph: "Print the tray upright and the letters face down, each in its own colour. Glue the letters into their pockets."

- [ ] **Step 1: Write the failing browser tests**

```ts
// e2e/name-organiser.spec.ts (helpers copied from e2e/organiser.spec.ts; open() selects 'name-organiser')
test('default name organiser exports two parts and shows live name metrics', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('button', { name: 'Export tray STL', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Export letters STL', exact: true })).toBeEnabled();
  await expect(page.getByText('Printable parts').locator('..')).toContainText('2');
  const tray = inspectStl(await download(page, 'Export tray STL'));
  expect(tray.size[1]).toBeCloseTo(80, 3); expect(tray.size[2]).toBeCloseTo(60, 3);
  const letters = inspectStl(await download(page, 'Export letters STL'));
  expect(letters.components).toBe(5); expect(letters.size[2]).toBeCloseTo(20, 3);
  await expect(page.getByTestId('name-width')).toContainText('× 60 mm');
});
test('changing the name, font and spacing updates length, and a floating dot is reported', async ({ page }) => {
  await open(page);
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Noah');
  await page.getByRole('combobox', { name: 'Font', exact: true }).selectOption('sniglet');
  await edit(page, 'Letter spacing', '10');
  await expect(page.getByRole('button', { name: 'Export tray STL', exact: true })).toBeEnabled();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('i');
  await edit(page, 'Tray height', '20');
  await expect(page.locator('#export-message')).toContainText('sits above the tray');
  await expect(page.getByRole('button', { name: 'Export tray STL', exact: true })).toBeDisabled();
});
test('custom length, dividers and build-plate warnings', async ({ page }) => {
  await open(page);
  await page.getByRole('radio', { name: 'Custom', exact: true }).check();
  await edit(page, 'Tray length', '300');
  await expect(page.locator('.plate-warning')).toContainText('256 mm');
  await edit(page, 'Columns', '4');
  await expect(page.locator('[data-compartment]')).toHaveCount(4);
  const tray = inspectStl(await download(page, 'Export tray STL'));
  expect(tray.size[0]).toBeCloseTo(300, 3);
});
test('save, reload, JSON round trip and import review from Storage Box', async ({ page }) => {
  await open(page);
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Ava');
  await page.getByRole('textbox', { name: 'Design name' }).fill('Ava caddy');   // use the existing design-name field's accessible name from designer.spec.ts
  await page.getByRole('button', { name: /Save design/ }).click();
  const json = await download(page, 'Export design JSON');
  expect(JSON.parse(json.toString())).toMatchObject({ format: 'formbox-name-organiser', design: { parameters: { name: 'Ava' } } });
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Ava');
  await page.getByRole('combobox', { name: 'Design type' }).selectOption('storage-box');
  await importJson(page, json.toString());
  const review = page.getByRole('dialog');
  await expect(review).toContainText('Formbox will switch to Name Organiser to open it.');
  await review.getByRole('button', { name: 'Import design', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Design type' })).toHaveValue('name-organiser');
});
```

Update `e2e/library.spec.ts` so the New design chooser expects three entries including "Name Organiser".

- [ ] **Step 2: Run the browser tests to verify they fail**

Run: `npx.cmd playwright test e2e/name-organiser.spec.ts`
Expected: FAIL, no `name-organiser` option.

- [ ] **Step 3: Implement the editor, studio module and registration**

Editor layout mirrors `OrganiserEditor`: `ControlSection`s **Name** (icon `Type`), **Tray** (`Ruler`), **Compartments** (`Grid2X2`), **Walls, floor and fit** (`Layers3`). Numeric fields use `PrecisionControl` with `editNameOrganiserNumber`. The name input uses `maxLength={24}` and calls `onChange({ ...p, name })`. The font `<select>` lists `FONT_IDS` with `FONT_LABELS`. The Compartments section reuses the organiser's "Match tray height" checkbox semantics on `p.layout`. `App.tsx`: add the module and map stored selection `'name-organiser'`.

- [ ] **Step 4: Run all browser and unit tests**

Run: `npx.cmd vitest run && npx.cmd playwright test`
Expected: PASS (existing specs plus the new file).

- [ ] **Step 5: Commit**

```bash
git add src/generators/name-organiser src/App.tsx e2e/name-organiser.spec.ts e2e/library.spec.ts
git commit -m "feat: add the Name Organiser design type to the studio"
```

---

### Task 9: Documentation and full validation

**Files:**
- Create: `NAME_ORGANISERS.md`
- Modify: `README.md` (generators paragraph, parameter table reference, fonts and licences), `ARCHITECTURE.md` (module table rows, parts in the geometry contract), `DESIGN_FILES.md` (new format), `validation/README.md` (manual Bambu checks for two parts)

- [ ] **Step 1: Write `NAME_ORGANISERS.md`**

Sections: Design a name organiser (each control, ranges, fit vs custom length, warnings), Printing (tray upright, letters face down, colours per plate, glue, clearance tuning), Files and export (two STLs, naming `<design>-tray.stl` / `<design>-letters.stl`, JSON format), Fonts and licences, Architecture notes (adapter reuse, parts contract), Manual Bambu Studio checks.

- [ ] **Step 2: Update the other documents**

- [ ] **Step 3: Full validation**

Run: `npm.cmd run build && npx.cmd vitest run && npx.cmd playwright test && npm.cmd run verify:stl`
Expected: all pass; record counts for the completion summary.

- [ ] **Step 4: Commit**

```bash
git add NAME_ORGANISERS.md README.md ARCHITECTURE.md DESIGN_FILES.md validation/README.md
git commit -m "docs: describe the Name Organiser design type and two-part printing"
```
