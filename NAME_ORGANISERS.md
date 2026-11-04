# Name Organiser

Choose **Name Organiser** in **Design type**, or under **New design**. It makes a compartment tray with a name in bulky 3D letters across the front, like personalised pencil or makeup caddies. The design is always printed as **two parts**, so it needs no supports and can be two colours without AMS purge waste.

## Design a name organiser

1. **Name.** Type up to 24 characters; the field turns everything into capitals, which suit the block style and keep every letter standing on one line and choose a font: **Archivo Black** for chunky block letters, **Sniglet** for rounded bubble letters, or **Lilita One** for a playful look. Unsupported characters are listed in the export panel.
2. **Letter height** (10–200 mm) is the height of the tallest letter above the line the letters stand on. **Letter lift** (0–20 mm, default 2 mm) raises that flat line above the desk so only the tray's flat bottom touches it. **Letter depth** (2–100 mm) is the letter thickness. **Letter spacing** (−20 to 100 mm) adds space between characters; negative values tighten the name until letters merge. The live hint shows the name's width × height.
3. **Tray.** **Fit the name** makes the tray as long as the name plus **End margin** at each end. **Custom** sets the **Tray length** directly; switching to Custom starts from the current fitted length. **Tray depth** runs front to back and **Tray height** is the rim height. The hint shows the overall size including the letters.
4. **Compartments** work exactly like the Storage Organiser: rows, columns, divider thickness and **Match tray height**. Drag a divider in the top-down layout or the 3D view, or select it for **+ / −**. Arranged dividers stay proportional when the name changes the tray length.
5. **Walls, floor and fit.** **Pocket depth** (0–10 mm, default 1 mm) cuts letter-shaped pockets into the tray front that locate the letters. **Pocket clearance** (0–1 mm, default 0.15 mm) is the gap on each side of every letter. The wall must be at least the pocket depth plus 0.6 mm, and the letters at least the pocket depth plus 1 mm deep so they stand proud. Set pocket depth to 0 for a flat front.

Every piece of the name must have at least 1 mm² of its actual outline in front of the tray face, so it has something to glue to. A dot or letter above the rim or past the tray ends is reported, naming which limit cuts it off, and exports are disabled until it is resolved. The name can never be wider than the tray, so letters never hang past its ends. Round letters are trimmed flat where they dip below the line, so every letter has a flat bottom. A capital Q whose tail hangs below the line (Archivo Black, Lilita One) is reported; Sniglet's Q stands flat.

**Build plates.** A note appears when the overall length exceeds 180 mm (A1 mini) or 256 mm (P1, X1, A1). Reduce the letter height or spacing, or print diagonally if your slicer allows it. The default “CHLOE” at 45 mm is about 249 mm long.

## Printing

The export panel has two buttons:

| Button | File | How to print |
| --- | --- | --- |
| **Export tray STL** | `<design name>-tray.stl` | Upright, as exported. The 1 mm pockets bridge easily; no supports. |
| **Export letters STL** | `<design name>-letters.stl` | As exported: every letter lies **face down**, so the visible face is perfectly flat and nothing overhangs. |

Print each file in its own colour on its own plate, or together if they fit. Glue each letter into its pocket; the pockets show where every letter goes. The letters share one flat bottom, 2 mm above the desk by default, so only the tray touches the desk.

Clearance depends on your printer and filament. If letters are tight, raise **Pocket clearance** to 0.2–0.25 mm; if loose, lower it to 0.1 mm. Where a pocket reaches the underside, rim or ends of the tray it opens straight through that face, so letters slide in from below and the edges stay clean.

STL has no unit metadata: confirm millimetres at 100% scale when importing.

## Files

**Export design JSON** writes a `.formbox.json` file with `format: "formbox-name-organiser"`, `version: 1` and `units: "mm"`. Parameters are `name`, `font`, `letterHeight`, `letterDepth`, `letterSpacing`, `trayDepth`, `trayHeight`, `wallThickness`, `floorThickness`, `lengthMode` (`"fit"` or `"custom"`), `trayLength` (present only when custom), `endMargin`, `pocketDepth`, `pocketClearance` and the organiser's `layout`. Import detects the format and switches to Name Organiser after review. Name organisers have their own library (`formbox.name-organisers.v1`) and draft, shown in **My designs** with the other types.

## Fonts and licences

The three fonts are bundled for offline use and licensed under the SIL Open Font License 1.1, which allows bundling them and selling objects made with them. Their licence texts are in `public/licenses/`. `npm run fonts:convert` regenerates the bundled typeface files from Google Fonts.

## Architecture

`src/generators/name-organiser/` follows the organiser's structure: parameters, strict schema, persistence, derived layout and validation, CAD, editor and studio adapter. `toTray()` turns a design into organiser parameters, so the tray, compartments, top-down layout and 3D divider editing are the organiser's own code; `withLayout()` copies only the edited layout back.

`renderName()` (`src/geometry/name-text.ts`) places each character with the font's advance plus the spacing, scales the name to the letter height and centres it on X with its lowest point at Z = 0. CAD extrudes the outlines along −Y in front of the tray. Pockets are the outlines offset by the clearance, with “skirts” that carry each stroke crossing a 0.5 mm strip around the underside, rim or ends straight through that face, then simplified at 1 µm. Skirts span only the strokes in that strip, never the gaps between them. Contact validation clips each glyph shape, holes included, to the tray face. This avoids grazing cuts whose slivers would collapse in Float32 STL.

`GeometryMesh.parts` carries each printable part's export mesh, already in print orientation, while the mesh itself is the assembled preview. The viewport tints parts differently and the export panel shows one button per part. Box and organiser meshes have no parts and are unchanged.

## Manual checks

Automated tests cover the schema, validation, geometry for every font, a sweep of names that touch the tray faces, fixture hashes and the browser workflow. These remain manual:

1. Import `validation/name-organiser-stl/01-default-tray.stl` and `01-default-letters.stl` into Bambu Studio at 100% scale. Confirm the tray is 248.557 × 80 × 50 mm and the letters lie flat, 20 mm tall.
2. Slice both with your profile and no supports. Check the pocket ceilings and the first letter layers.
3. Print the default, test the fit of every letter, and record the clearance that works for your printer and filament.
4. Record Bambu Studio version, settings, warnings and the fit result in [validation/README.md](validation/README.md).
