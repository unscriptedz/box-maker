# Name fronts

A name front is the **Front** step of the box maker, the third of its four steps (Size, Compartments, Front, Download). Choose a front style there to put a name in capital letters across the front of any box with square or rounded corners. There is no separate Name Organiser design type any more; name organisers saved in earlier versions of Script's Boxes are listed in **My designs** and open as boxes with a front, unchanged. Every box with a front prints as **two parts** with no supports and is glued together, so you can use two or three colours without AMS purge waste. The preview shows the parts in neutral greys; you choose the colours when you print.

There are two **front styles**:

| Style | Parts | Look |
| --- | --- | --- |
| **Plaque** (the default when you add a front) | A **box**, and a **plate with raised letters** printed flat as one piece | A thick plate with the name raised on it, sunk into a pocket in the box front so it sits flush (or glued over the whole front). The box has square front corners and rounded back corners. |
| **Block letters** | A **tray**, and a **front** of joined letters printed face down | Thick letters as tall as the box, overlapping into one piece per word, glued flat to the box front |

## Name and letters

- **Name.** Up to 24 characters. The field turns everything into capitals, which suit both styles and keep every letter on one flat line.
- **Font.** **Chunky block**, **Rounded**, **Playful**, **Bubble** or **Extra block**. Unsupported characters are listed in the export panel.
- **Letter height** (10–200 mm, default 42 mm). The height of the tallest letter above the line the letters stand on.
- **Letter lift** (0–20 mm, default 0 mm). Raises the letters (block) or the plate (plaque) above the desk. At 0 both parts stand on the desk, which also lines them up for gluing. With a sunk plate the box's bottom lip grows by the lift, so the plate still sits on it.

The Front step shows the style, name, font and letter height; the other settings below are under **More settings**. Hover over any setting name for a short explanation. On a touch screen or with the keyboard, the explanation appears while the field is selected.

## Plaque

**Plate**

- **Sink the plate into the box** (default for new designs). The box's side walls and floor reach forward around the plate, leaving a thin box-coloured edge one wall wide on the left and right and a lip one wall tall at the bottom. The plate drops into this open-topped pocket from above; its face is flush with the frame, its top lines up with the rim, and the glue is hidden behind it on the box's front wall. The caddy is no deeper than before: box depth plus plate thickness. **Pocket clearance** (0–1 mm, default 0.15 mm) is the gap at each side and below the plate; raise it if the plate is tight, lower it if it rattles.
- Untick it, or open a design saved before sunk plates, and the plate is the whole front face of the caddy instead: exactly as wide as the box, with its sides flush with the side walls and its bottom on the desk. The box keeps its own front wall for strength; the plate glues over it.
- **Plate outline.** With **Match the plate** (default) the plate is exactly the box's front rectangle (or its pocket), so both choices below look the same. On a lower custom box height the plate covers the box front (or fills the pocket) up to the rim with square corners, then rises above the rim over the letters, never wider than the pocket:
  - **Follow the letters** (default): a smooth outline one border away from the merged letters. The step between the rim and the letters is a soft curve.
  - **Rounded rectangle:** a flat top with rounded corners.

  Gaps between letters and their counters are always filled, and the plate never has holes.
- **Plate border** (2–40 mm, default 5 mm). How much plate shows around the letters.
- **Plate thickness** (default 6 mm). This is also the height of the filament change.
- **Letter relief** (default 4 mm). How far the letters stand up from the plate. The letter tops get a 0.4 mm bevel when the relief is at least 0.8 mm.
- **Plate edge rounding** (0–3 mm, default 1 mm). Rounds the plate's front edge. A sunk plate is rounded only above the rim; its sides and bottom stay crisp so the seam with the box is a fine line. The back edge always has a 0.4 mm 45° chamfer against first-layer flare.

**Box**

- **Box shape.** The box's shape comes from the **Size** step. On a box with **Rounded corners** the plaque keeps the front corners square, hidden behind the plate, and rounds the two back corners by the **Corner radius**; on a short or shallow box the corners shrink to fit, and below 0.5 mm the box is built square. **Square corners** give straight corners all round. Polygon boxes have no front.
- **Width.** The box's width follows the name: the name plus the plate border and the **End margin** at each end (and, for a sunk plate, the frame and clearance). Type or drag your own width on the Size step to make it longer, never shorter than the name and border (plus frame and clearance); **Fit the name** switches back.
- **Height: match the plate** (default). The box is exactly as tall as the plate: letter lift (plus, for a sunk plate, the lip and clearance) + the name (from its lowest point, such as a J tail, to its top) + one border below and one above, so the plate top lines up with the rim. Type your own height on the Size step to change it (**Match the plate** switches back); a lower box lets the plate rise above the rim over the letters. A custom rim must stay at least one border plus 1 mm above the plate's bottom edge, so the plate's whole bottom border glues to the box front.

## Block letters

- **Join letters** (default). The letters of each word are pulled together until neighbours overlap by **Letter overlap** (0.5–10 mm, default 1.5 mm) at their closest point, and print as one piece per word. The overlap never exceeds a quarter of the narrower letter's width (but is at least 0.5 mm), so narrow letters such as I stay visible. Accents, dots and quote marks that would float free are bridged to the nearest part of their word. **Word gap** (−20 to 100 mm) is added to the space between words; words always stay at least 1 mm apart, so each word is its own piece. Untick it to space the letters yourself with **Letter spacing** (−20 to 100 mm).
- **Letter depth** (2–100 mm, default 15 mm). The thickness of the front, from front to back.
- **Height: match the letters** (default). The box is exactly as tall as the letters: letter tops level with the rim, letter bottoms on the desk. Type your own height on the Size step to change it; **Match the letters** switches back.
- The box's width fits the joined name, or a custom width that is never shorter than the name. Its front wall is flat. Block letters need square corners.
- **Pocket depth** (0–10 mm, default 0 mm) can cut letter-shaped pockets into the tray front; **Pocket clearance** (0–1 mm, default 0.15 mm) is the gap around each letter.
- Every piece of the name needs at least 1 mm² of its outline in front of the tray face. Anything above the rim or past the ends is reported.
- Letters that hang below the line cannot stand flat and are reported. Capital J in Bubble and capital Q in Chunky block and Playful hang below; a plaque carries them fine.

## Shared settings

- **Compartments** are the box's own, from the Compartments step ([ORGANISERS.md](ORGANISERS.md)). With a front the walls must run the whole width or depth of the box (up to 20 rows and 20 columns), and new walls run across the whole box. When the name changes the width, the walls rescale and stay a grid.
  - On a rounded-back box the back corner compartments follow the curve.
  - Full-height dividers on a rounded-back box stop 0.05 mm below the rim, which is invisible in print.
- **Build plates.** The **Download** step checks each part against the chosen printer's bed. The default plaque “CHLOE” is about 249 mm wide, which fits the default Bambu Lab A1 / P1S / X1C (256 mm) but not the A1 mini (180 mm).
- A floor label and different wall heights cannot be combined with a front.

## Printing

Export on the **Download** step, which also shows how to print each part:

| Style | Button | File | How to print |
| --- | --- | --- | --- |
| Plaque | **Export box STL** | `<design>-box.stl` | Upright, no supports. |
| Plaque | **Export plate STL** | `<design>-plate.stl` | Flat, as exported. Add a filament change at the plate thickness (6 mm by default) so the letters print in their own colour. |
| Block | **Export tray STL** | `<design>-tray.stl` | Upright, no supports. |
| Block | **Export letters STL** | `<design>-letters.stl` | As exported: the front lies face down, one piece per word. |

**Plaque plate.** Use 0.2 mm layers, so the filament change at 6 mm lands exactly on a layer boundary. If you change the plate thickness, keep it a multiple of the layer height. In Bambu Studio, drag the layer slider to the first layer above the plate, right-click and choose **Change Filament** (AMS) or **Add Pause** (manual swap).

**Gluing.** Use gel super glue (or epoxy for more working time).
1. **Plaque:** with a sunk plate, put glue on the box front inside the pocket and drop the plate into the front pocket; it locates itself. Otherwise stand the box and the plate on the desk, with the plate's sides flush with the box sides, and glue the plate flat over the box front.
2. **Block letters:** stand the tray and the front on the desk, letter tops level with the rim, and glue the front flat to the tray front. With pockets, glue each piece into its pocket; if pieces are tight, raise **Pocket clearance** to 0.2–0.25 mm, and if they are loose, lower it to 0.1 mm.

STL has no unit metadata: confirm millimetres at 100% scale when importing.

## Files

A box with a front is saved in the version 2 box file (`formbox-box`), with the front settings in `front` ([DESIGN_FILES.md](DESIGN_FILES.md)). Import still opens version 1 name organiser files and converts them to a box with the same front, compartments and STL bytes. The version 1 file (`format: "formbox-name-organiser"`, `version: 1`, `units: "mm"`) holds these parameters:

**Shared parameters:**
- `name`, `font`, `letterHeight`, `letterDepth`, `letterSpacing`, `letterLift`
- `trayDepth`, `trayHeight`, `wallThickness`, `floorThickness`
- `lengthMode` (`"fit"` or `"custom"`), `trayLength` (present only when custom), `endMargin`
- `pocketDepth`, `pocketClearance`
- the organiser's `layout`

**Style parameters, all optional:**
- `frontStyle` (`"block"` or `"plaque"`), `trayHeightMode` (`"plate"` or `"custom"`)
- `spacingMode` (`"join"` or `"custom"`), `letterOverlap`
- `plateOutline` (`"follow"` or `"rounded"`), `plateBorder`, `plateThickness`, `letterRelief`, `plateEdgeRadius`
- `boxShape` (`"rounded"` or `"square"`), `cornerRadius`
- `plateInset` (`true` sinks the plate into a pocket in the box front; files without it open with `false`, the plate glued over the whole front)

**Older files.** Files without the style fields open as block letters, unchanged. Settings from older versions that no longer exist are accepted and dropped. An old plate outline that no longer exists opens as `"follow"`, and an old box shape that no longer exists opens as `"rounded"`.

Name organisers saved earlier stay in their own library (`formbox.name-organisers.v1`), which is only read: they appear in **My designs** as boxes, and saving one stores it as a box.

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

The box maker builds every box with a front with the name organiser's geometry (`src/generators/box/front.ts` maps the front settings; the Box dispatcher calls `buildNameOrganiser`). `src/generators/name-organiser/` follows the organiser's structure:
- **Parameters:** `parameters.ts`.
- **Strict schema:** `schema.ts`. Style fields are optional.
- **Persistence:** `persistence.ts`.
- **Validation and sizes:** `layout.ts`.
- **Plate outline:** `plate-outline.ts`.
- **One-piece plate:** `plate.ts`.
- **Box:** `box.ts`, square or with rounded back corners and clipped dividers.
- **CAD entry:** `generate.ts`.
- **Print notes:** shown on the Download step.

`toTray()` turns a design into organiser parameters, so its compartments are built by the organiser's own tray code.

**Joined letters.** `renderName()` in `src/geometry/name-text.ts` moves each letter of a word so that, measured along rows every letter height / 200, its closest point overlaps the previous letter by the letter overlap.

**Plate outline.**
1. Close the letters (0.55 × letter height), keep only outer contours and bridge each separate island to the largest piece where they come closest. The rounded rectangle uses the letters' bounding box instead.
2. Add the border.
3. Unite it with the box's front rectangle up to the rim, whose top corners are rounded by the border.
4. Close the union by the border, so the step between the rim and the letters is a soft curve, and trim it to the box width and the desk.
5. Fill any holes and simplify at 1 µm.

**Plate solid.** The plate is stacked 0.2 mm inset layers: the bottom chamfer, then the quarter-circle top edge, then the bevelled letters. It is joined into one piece and simplified at 1 µm. A sunk plate's rounded layers inset only the edges above the rim (the outline is grown past the frame before insetting, then clipped back).

**Sunk plate pocket.** The square box adds the frame as axis-aligned cubes reaching 0.05 mm into the front wall; the rounded-back box extrudes a footprint carried forward by the plate thickness and cuts the pocket. A rotated extrusion would land microns off the box's own faces and leave Float32 slivers.

**Precision safeguards.** Random sweeps found and fixed several kinds of Float32 coincidence:
- Pocket skirts on block letters.
- Rounded-box dividers stopping 0.05 mm below the rim.
- Inset layers and letter outlines cleaned at 1 µm, with pinches fused at 0.01 mm.

The committed tests pin each case.

**Sweep.** `npm run sweep:name-organiser -- --count 300 --seed 1` generates random designs: names, fonts, both styles, both spacing modes, both outlines, both box shapes, sunk and glued-on plates with 0–1 mm clearance, sizes and compartments. It skips designs that validation rejects and checks every exported part with the independent STL inspector: closed, consistently oriented, non-degenerate Float32 triangles and the expected number of pieces. It prints each failure as JSON and exits with an error if there are any. The same seed always gives the same designs.

**Preview.** `GeometryMesh.parts` carries each printable part's export mesh in print orientation. A part may carry several preview pieces, so the plate and its letters are told apart: the viewport paints the box, the plate and the letters in three neutral greys. The generator still records preview colours, but the viewport ignores them.

## Manual checks

Automated tests cover:
- the schema and validation
- joined letters, the plate outline and the plate and box solids
- regression cases from the sweeps
- fixture hashes for 10 cases (20 STLs)
- the Front step in the browser

These remain manual:

1. Import `validation/name-organiser-stl/07-plaque-default-box.stl` and `07-plaque-default-plate.stl` at 100% scale. The box (with its front pocket) should be 248.820 × 86 × 55.870 mm. The plate should lie flat at 242.520 × 52.720 × 10 mm.
2. Slice the plate at 0.2 mm with a filament change at 6 mm, and the box upright with no supports. Check the plate's first layers and the colour boundary.
3. Print the default plaque, drop the plate into the pocket and check it slides in without force, sits flush with the frame and rim, and leaves a fine even seam. Glue it. Print fixture 09 (plate glued over the front) and check its sides sit flush with the box sides.
4. For block letters, import `08-block-joined-tray.stl` (189.713 × 80 × 42 mm) and `08-block-joined-letters.stl` (one piece, 15 mm thick), print, glue, and check that the letter tops line up with the rim.
5. Record the Bambu Studio version, settings, warnings and results in [validation/README.md](validation/README.md).
