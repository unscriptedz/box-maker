# Name Organiser design

Date: 2026-11-04. Status: approved in principle by the owner (block letters first, two-part printing for colour without AMS purge waste, print without supports).

## Goal

Add a third design type, **Name Organiser**, that produces the personalised desk caddies shown in the reference photos: a child's or adult's name in bulky 3D block letters forming the front of a compartment tray. The owner sells printed caddies, so the output must print reliably on a Bambu printer **without supports** and allow **two colours without AMS purge waste**.

Reference products (photos supplied by the owner):

- **Block letters (phase 1).** "CHLOE": thick uppercase letters standing in front of a plain tray with three compartments. Letters roughly 60 mm tall and 20 mm deep; the tray about 80 mm deep and 60 mm high; length varies by name.
- **Plaque (phase 2).** "Melanie": a white tray whose front plate rises above the tray in a cloud outline that follows the letters, with pink letters raised on it.

## Printing strategy

The design is always **two printable parts**:

1. **Tray.** The compartment tray, printed upright exactly like a Storage Organiser. Its front face carries shallow **letter-shaped pockets** (default 1 mm deep, open at the bottom) that locate the letters. Printed upright there are no overhangs: the pockets' ceilings are at most 1 mm deep, which every slicer bridges without supports.
2. **Letters.** Every letter is a separate island, printed **face down** on the build plate. Face-down letters have no overhangs at all and get the smoothest front finish. The exported letters STL is already laid face down, ready to slice; the preview shows the letters assembled on the tray.

Letters are glued into their pockets. A pocket clearance (default 0.15 mm per side) keeps the fit printable. The tray and letters print in different colours on separate plates (or the same colour), so no filament is purged. A later phase may add a one-piece export for single-colour printing with supports.

Why not one piece printed upright: cantilevered strokes (E, F, T, crossbars) and large counters (O, C) need supports and finish poorly. Why not one piece printed on its back: the tray's back wall becomes a 60 × 80 mm roof over each compartment, bridging poorly. Two parts avoid both.

## Geometry

Coordinates follow the organiser: millimetres, Z up, exterior bottom at Z = 0, tray centred on the origin. X runs along the name (left to right), Y from front (negative) to back (positive).

### Tray

The tray is the organiser's proven shell: `buildTrayWithWalls` with `TrayDimensions { length, width: trayDepth, height: trayHeight, wallThickness, floorThickness }` and `resolveGrid` for the compartments. Side-height overrides are not used. The tray's length is either **fit** (name width plus an end margin on each side) or a **custom** value.

Pockets: the union of the letter outlines offset outward by `pocketClearance` (round joins), extruded `pocketDepth` into the tray's front face (Y from `-trayDepth/2 - overlap` to `-trayDepth/2 + pocketDepth`). Pockets exist only where the tray has material, so a letter rising above the tray or beyond its ends simply has no pocket there. `pocketDepth = 0` disables pockets (plain front face, glue only).

### Letters

The name is rendered with the selected bundled font. Each character's contours are generated individually at font size 1, advanced by the glyph's advance width plus `letterSpacing`, then uniformly scaled so the rendered name's bounding-box height equals `letterHeight`. The name is centred on X = 0. The lowest point of the rendered name sits at Z = 0, so every letter stands on the desk with the tray. Round letters therefore touch the desk; flat-bottomed letters sit at most the font's overshoot above it.

Letters are extruded `letterDepth` along Y and placed so they penetrate the pocket: Y from `-trayDepth/2 - letterDepth + pocketDepth` to `-trayDepth/2 + pocketDepth`. Between the letter and the pocket wall there is exactly `pocketClearance` of air on every side.

Islands: `CrossSection.decompose()` of the unioned letter outlines. Overlapping characters (negative spacing) merge into one island, which is fine. Dots and separate marks (i, j, !, ?) are their own islands.

### Assembly, preview and export

The worker returns one `GeometryMesh` for the preview (the concatenation of both parts) plus `parts`: the tray mesh and the letters mesh, each a complete `GeometryMesh` with its own volume, triangle count and bounds. The letters part is rotated for printing (front face down on Z = 0) inside the worker, so the exported STL needs no slicer rotation. Each part passes the existing Float32 extraction checks individually.

The export panel shows one **Export STL** button per part ("Export tray STL", "Export letters STL") when parts exist, and the single existing button otherwise. "Printable parts" reports the part count. Box and organiser output is unchanged: their meshes have no `parts`.

The viewport colours each part differently (tray in the existing material colour, letters in an accent) using a per-vertex colour attribute on the preview mesh. Meshes without parts render exactly as today.

## Parameters

```ts
interface NameOrganiserParameters {
  name: string;                 // 1–24 characters, one line, at least one printable glyph
  font: 'archivo-black' | 'sniglet' | 'lilita-one';
  letterHeight: number;         // 10–200 mm, rendered name's bounding-box height
  letterDepth: number;          // 2–100 mm
  letterSpacing: number;        // −20–100 mm added between characters
  trayDepth: number;            // 10–500 mm (front to back)
  trayHeight: number;           // 5–500 mm
  wallThickness: number;        // 0.6–100 mm, and at least pocketDepth + 0.6
  floorThickness: number;       // 0.6–100 mm
  lengthMode: 'fit' | 'custom';
  trayLength?: number;          // 10–500 mm, present only when custom
  endMargin: number;            // 0–100 mm each side when fit
  pocketDepth: number;          // 0–10 mm; 0 disables pockets
  pocketClearance: number;      // 0–1 mm per side
  layout: GridLayout;           // the organiser's grid, unchanged
}
```

Defaults: name "Chloe", font Archivo Black, letter height 60, depth 20, spacing 2, tray depth 80, height 60, wall 3, floor 3, fit length with 0 margin, pocket 1 mm, clearance 0.15, layout 1 row × 3 columns, 2 mm dividers, height matched to the tray.

Validation errors (export disabled, reason shown):

- Any number outside its range, or a wall thinner than `pocketDepth + 0.6`.
- Name empty, longer than 24 characters, multi-line, or using characters the chosen font lacks (listed).
- A letter island that does not overlap the tray's front face by at least 1 mm² when pockets are enabled ("sits above the tray" or "falls beyond the tray ends"). Without pockets, the same test applies so that every piece has something to glue to.
- The grid's own validation (via the organiser's `validateOrganiser` on the derived tray).

Warnings (hints, export still allowed): overall length above 180 mm (A1 mini) and above 256 mm (P1/X1/A1 plates).

## Fonts

Three fonts bundled as three.js typeface JSON, generated from the Google Fonts static TTFs by a committed script (`scripts/convert-fonts.mjs`, using `opentype.js` as a dev dependency):

| ID | Family | Style | Licence |
| --- | --- | --- | --- |
| `archivo-black` | Archivo Black | Chunky block capitals (CHLOE) | SIL OFL 1.1 |
| `sniglet` | Sniglet ExtraBold | Rounded bubble letters (Melanie) | SIL OFL 1.1 |
| `lilita-one` | Lilita One | Playful rounded | SIL OFL 1.1 |

Each font's OFL text ships in `public/licenses/` and is added to the offline precache list. The Open Font License permits bundling and selling physical goods made with the fonts. The existing Helvetiker font and box label behaviour are untouched; `src/geometry/text.ts` is generalised to accept a font and to return per-character placement.

## Studio integration

- New folder `src/generators/name-organiser/` mirroring the organiser: `parameters.ts`, `schema.ts` (strict parser, exact key sets, optional `trayLength` only in custom mode), `layout.ts` (derived tray, text measurement, validation, warnings), `generate.ts` (CAD), `definition.ts`, `persistence.ts`, `NameOrganiserEditor.tsx`, `studio.tsx`.
- Storage keys `formbox.name-organisers.v1` and `formbox.name-organiser-draft.v1`; file format `formbox-name-organiser`, version 1, units mm.
- The top-down layout and 3D divider editing are reused through an adapter that converts to and from the organiser's parameter shape (`toTray`/`withLayout`). Only divider surfaces are exposed in phase 1; outer-side handles are filtered out because length is derived from the name.
- Editor sections: **Name** (text, font, letter height, depth, spacing), **Tray** (depth, height, length mode and custom length, end margin), **Compartments** (rows, columns, divider thickness, match tray height, divider height), **Walls, floor and fit** (wall, floor, pocket depth, pocket clearance). Live hints show the name width, overall length, build-plate warnings and the printing instructions.
- Registered in `src/generators/index.ts` and `App.tsx`. The New design chooser, My designs, import review and format detection pick it up automatically.
- `GeometryMesh` gains optional `parts`; the worker transfers part buffers; `ExportPanel` and `Viewport` handle parts as described above.

## Testing

- Unit: text measurement and placement per font, validation messages, schema strictness (extra fields, custom length rules, positions), storage and file round trips, warnings.
- Geometry: both parts build through real Manifold for defaults, each font, lowercase names with dots and descenders, negative spacing, letters taller than the tray, custom lengths shorter and longer than the name, pockets off, minimum and maximum sizes. Checks: closed consistently wound STL for each part, letters part lies on Z = 0 with its front face down, pocket clearance (letters never intersect the tray; the tray's volume equals the plain tray minus the pocket volume within tolerance), island count equals the expected number of pieces.
- Fixtures: `validation/name-organiser-stl/` with a manifest and SHA-256 per part, verified by `npm run verify:stl` and regenerated by `npm run fixtures:name-organiser`. Existing 21 fixtures stay byte-identical.
- Browser: new `e2e/name-organiser.spec.ts` covering the editor, font switch, both exports, save/load, JSON export/import review, the New design chooser listing three types, and divider editing through the reused layout. Existing specs that count design types are updated.
- Docs: `NAME_ORGANISERS.md` (how to design, print and assemble, manual Bambu checks), README, ARCHITECTURE and DESIGN_FILES updates.

## Out of scope for phase 1

Plaque style and letter-following outlines (phase 2), one-piece export, rounded tray corners, symbols, variable fonts, outer-side 3D handles for the name tray, and any change to the unified container model.
