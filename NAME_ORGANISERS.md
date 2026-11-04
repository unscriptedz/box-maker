# Name Organiser

Choose **Name Organiser** in **Design type**, or under **New design**. It makes a personalised compartment caddy with a name in capital letters across the front. Every design prints as **two parts** with no supports, so you can use two or three colours without AMS purge waste.

There are two **front styles**:

| Style | Parts | Look |
| --- | --- | --- |
| **Plaque** (new designs) | A **box**, and a **plate with raised letters** printed flat as one piece | A cloud-shaped plate with raised letters in front of a box with rounded ends and cloud rims |
| **Block letters** | A **tray**, and the **letters** printed face down | Thick block letters forming the front of the tray |

## Name and letters

- **Name.** Up to 24 characters. The field turns everything into capitals, which suit both styles and keep every letter on one flat line.
- **Font.** **Chunky block**, **Rounded**, **Playful**, **Bubble** or **Extra block**. Unsupported characters are listed in the export panel.
- **Letter height** (10–200 mm, default 42 mm). The height of the tallest letter above the line the letters stand on.
- **Letter spacing** (−20 to 100 mm). Space added between characters. Negative values tighten the name until letters merge.
- **Letter lift** (0–20 mm, default 2 mm). Raises the letters (block) or the plate (plaque) above the desk, so only the box or tray bottom touches it.
- **Letter depth.** Block letters only: the thickness of each letter.

Hover over any setting name for a short explanation. On a touch screen or with the keyboard, the explanation appears while the field is selected.

## Plaque

**Plate**

- **Plate outline.**
  - **Follow the letters** (default): hugs the merged letters.
  - **Cloud bumps:** evenly spaced rounded bumps.
  - **Rounded rectangle:** a plain outline with rounded corners.

  Gaps between letters and their counters are always filled, and the bottom edge is cut straight with softened corners.
- **Plate border** (2–40 mm, default 7 mm). How much plate shows around the letters.
- **Bump size** (3–40 mm, default 14 mm). The cloud bump radius.
- **Plate thickness** (default 2.4 mm). This is also the height of the filament change.
- **Letter relief** (default 1.2 mm). How far the letters stand up from the plate. The letter tops get a 0.4 mm bevel when the relief is at least 0.8 mm.
- **Plate edge rounding** (0–3 mm, default 1 mm). Rounds the plate's top edge. The bottom edge always has a 0.4 mm 45° chamfer against first-layer flare.

**Box**

- **Box shape.** **Rounded ends** (default) are full half-circles that let the box flow into the plate. **Square** gives straight corners.
- **Tray length.** **Fit the plate** makes the box as long as the plate's largest possible width, plus **End margin** at each end. **Custom** can be longer, never shorter.
- **Match the plate** (default). The rim lines up with the plate top. Untick it to set the height yourself.

The plate glues to the flat part of the box front. At least a quarter of its area must sit against that flat part.

## Block letters

- The tray fits the name, or a custom length that is never shorter than the name.
- **Pocket depth** (0–10 mm, default 1 mm) cuts letter-shaped pockets into the tray front.
- **Pocket clearance** (0–1 mm, default 0.15 mm) is the gap around each letter.
- Every piece of the name needs at least 1 mm² of its outline in front of the tray face. Anything above the rim or past the ends is reported.
- Letters that hang below the line cannot stand flat and are reported. Capital J in Bubble and capital Q in Chunky block and Playful hang below; a plaque carries them fine.

## Shared settings

- **Cloud rim.** Choose any of **Back**, **Left** and **Right**, in either style. Their rims get rounded bumps; the front never does.
  - **Rim bump size**: 3–20 mm, default 8 mm.
  - Bumps stay within the wall thickness.
  - Each square corner belongs to one bump.
- **Compartments** work exactly like the Storage Organiser: rows, columns, divider thickness and **Match tray height**.
  - Drag a divider in the top-down layout or the 3D view, or select it for **+ / −**.
  - On a rounded box the end compartments follow the curve.
  - Full-height dividers stop 0.05 mm below the rim, which is invisible in print.
- **Build plates.** A note appears when the length exceeds 180 mm (A1 mini) or 256 mm (P1, X1, A1). The default plaque “CHLOE” is about 247 mm long.

## Printing

| Style | Button | File | How to print |
| --- | --- | --- | --- |
| Plaque | **Export box STL** | `<design>-box.stl` | Upright. Cloud rims and rounded ends print without supports. |
| Plaque | **Export plate STL** | `<design>-plate.stl` | Flat, as exported. Add a filament change at the plate thickness (2.4 mm by default) so the letters print in their own colour. |
| Block | **Export tray STL** | `<design>-tray.stl` | Upright. The 1 mm pockets bridge easily. |
| Block | **Export letters STL** | `<design>-letters.stl` | As exported: every letter lies face down. |

**Plaque plate.** Use 0.2 mm or 0.12 mm layers, so the colour change lands exactly on a layer boundary. At 0.16 mm, a 2.4 mm plate does not line up with the layers. In Bambu Studio, drag the layer slider to the first layer above the plate, right-click and choose **Change Filament** (AMS) or **Add Pause** (manual swap).

**Gluing.** Use gel super glue (or epoxy for more working time). Glue the plate flat against the box front, centred, with its bottom level with the letter lift so only the box touches the desk.

**Block letters.** Glue each letter into its pocket. If letters are tight, raise **Pocket clearance** to 0.2–0.25 mm. If they are loose, lower it to 0.1 mm.

STL has no unit metadata: confirm millimetres at 100% scale when importing.

## Files

**Export design JSON** writes a `.formbox.json` file with `format: "formbox-name-organiser"`, `version: 1` and `units: "mm"`.

**Shared parameters:**
- `name`, `font`, `letterHeight`, `letterDepth`, `letterSpacing`, `letterLift`
- `trayDepth`, `trayHeight`, `wallThickness`, `floorThickness`
- `lengthMode` (`"fit"` or `"custom"`), `trayLength` (present only when custom), `endMargin`
- `pocketDepth`, `pocketClearance`
- the organiser's `layout`

**Plaque parameters, all optional:**
- `frontStyle` (`"block"` or `"plaque"`)
- `plateOutline` (`"follow"`, `"cloud"` or `"rounded"`), `plateBorder`, `bumpSize`, `plateThickness`, `letterRelief`, `plateEdgeRadius`
- `boxShape` (`"rounded"` or `"square"`), `trayHeightMode` (`"plate"` or `"custom"`)
- `rimCloud` (`{ back, left, right }` booleans), `rimBumpSize`

**Older files.** Files without these fields open as block letters with plain rims, unchanged.

Name organisers have their own library (`formbox.name-organisers.v1`) and draft, shown in **My designs** with the other types.

## Fonts and licences

All five fonts are SIL Open Font License 1.1. That licence allows bundling them and selling objects made with them. Some licences reserve the original font name for unmodified copies, so the app shows style names:

| Menu name | Source font |
| --- | --- |
| Chunky block | Archivo Black |
| Rounded | Sniglet ExtraBold |
| Playful | Lilita One |
| Bubble | Titan One |
| Extra block | Bowlby One |

The original names, copyrights and licence texts are in `public/licenses/`. Font IDs stored in files never change. `npm run fonts:convert -- <id>` converts only the named fonts, so existing outlines never change.

## Architecture

`src/generators/name-organiser/` follows the organiser's structure:
- **Parameters:** `parameters.ts`.
- **Strict schema:** `schema.ts`. Plaque fields are optional.
- **Persistence:** `persistence.ts`.
- **Validation and sizes:** `layout.ts`.
- **Plate outline:** `plate-outline.ts`.
- **One-piece plate:** `plate.ts`.
- **Box:** `box.ts`, with square or rounded shapes, clipped dividers and cloud rims.
- **CAD entry:** `generate.ts`.
- **Editor and studio adapter.**

`toTray()` turns a design into organiser parameters, so compartments, the top-down layout and 3D divider editing are the organiser's own code.

**Plate outline.**
1. Close the letters (0.55 × letter height) and keep only outer contours.
2. Join separate islands with hulls.
3. Add the border, or the bumps for the cloud style. Cloud bumps start at the bottom centre, spaced 1.5 × the radius.
4. Cut the bottom straight and soften the corners.
5. Fill any holes and simplify at 1 µm.

**Plate solid.** The plate is stacked 0.2 mm inset layers: the bottom chamfer, then the quarter-circle top edge, then the bevelled letters. It is joined into one piece and simplified at 1 µm.

**Box sizes.** The box uses the plate's largest possible size from a formula, because sizing runs in the app without the CAD engine. A fitted box therefore always covers the plate.

**Precision safeguards.** Random sweeps of more than 1,500 designs found and fixed several kinds of Float32 coincidence:
- Pocket skirts on block letters.
- Rim bumps inset 0.02 mm from square walls, and trimmed by a 383-sided outline on rounded walls.
- Rounded-box dividers stopping 0.05 mm below the rim.
- Inset layers and letter outlines cleaned at 1 µm, with pinches fused at 0.01 mm.

The committed tests pin each case.

**Preview colours.** `GeometryMesh.parts` carries each printable part's export mesh in print orientation. A part may carry several coloured preview pieces, so the plate and its letters preview in their own colours.

## Manual checks

Automated tests cover:
- the schema and validation
- the outline styles
- the plate and box solids
- rims, with regression cases from the sweeps
- fixture hashes for 9 cases (18 STLs)
- the browser workflow

These remain manual:

1. Import `validation/name-organiser-stl/07-plaque-follow-box.stl` and `07-plaque-follow-plate.stl` at 100% scale. The box should be 246.520 × 80 × 64.720 mm. The plate should lie flat at 246.517 × 56.717 × 3.6 mm.
2. Slice the plate at 0.2 mm with a filament change at 2.4 mm, and the box upright with no supports. Check the plate's first layers, the colour boundary and the rim bumps.
3. Print the default plaque, glue it, and check that it sits flat with only the box on the desk.
4. For block letters, import `01-default-tray.stl` and `01-default-letters.stl` (tray 248.557 × 80 × 50 mm), print, and record the pocket clearance that suits your printer.
5. Record the Bambu Studio version, settings, warnings and results in [validation/README.md](validation/README.md).
