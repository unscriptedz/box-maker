# Editable design files — version 2

Use **Export design JSON** to save the current valid design as `name.formbox.json`, and **Import design** to open one. A file holds one design's editable settings; STL files hold geometry for a slicer and cannot be imported. Script's Boxes writes only version 2 files, and still opens the version 1 files of the three earlier design types.

## Format

A version 2 file has the format id `formbox-box`. The `formbox-` prefix and the `.formbox.json` extension are kept from the app's earlier name, so existing files and tools keep working. This is the default new box (two walls front to back and one side to side, 2 × 3 equal spaces):

```json
{
  "format": "formbox-box",
  "version": 2,
  "units": "mm",
  "design": {
    "name": "Desk tray",
    "parameters": {
      "origin": "box",
      "shape": { "outline": "rectangle", "cornerRadius": 12, "polygonSides": 6 },
      "width": 180,
      "depth": 120,
      "height": 35,
      "wallThickness": 2.4,
      "floorThickness": 2.4,
      "spaces": {
        "kind": "split", "axis": "x", "at": 117.1,
        "first": {
          "kind": "split", "axis": "x", "at": 58.099999999999994,
          "first": { "kind": "split", "axis": "y", "at": 57.6, "first": { "kind": "space" }, "second": { "kind": "space" } },
          "second": { "kind": "split", "axis": "y", "at": 57.6, "first": { "kind": "space" }, "second": { "kind": "space" } }
        },
        "second": { "kind": "split", "axis": "y", "at": 57.6, "first": { "kind": "space" }, "second": { "kind": "space" } }
      },
      "dividers": { "thickness": 1.8, "height": 25, "heightMode": "tray" },
      "label": { "text": "", "mode": "raised", "size": 10, "depth": 0.8 },
      "front": { "style": "none" }
    }
  }
}
```

The app writes the same fields with two-space indentation and one field per line. The parameters are:

- `origin`: `"box"` for designs made in the box maker, or `"storage-box"`, `"storage-organiser"` or `"name-organiser"` for designs that came from an earlier design type. It only picks which proven CAD builder makes a solid that two builders could make (an open rectangular box fits both), so an earlier design keeps its exact STL bytes.
- `shape`: `outline` (`"rectangle"`, `"rounded"` or `"polygon"`), `cornerRadius` (mm) and `polygonSides` (3–12).
- `width` (X, left to right), `depth` (Y, front to back) and `height` (Z): outside sizes in mm. `wallThickness` and `floorThickness` in mm.
- `sideHeights` (optional): `{ "front", "back", "left", "right" }`, the outside top of each side in mm. `height` must equal the tallest. Without it every side is `height` tall.
- `spaces`: the compartments as a tree. `{ "kind": "space" }` is one space. `{ "kind": "split", "axis", "at", "first", "second" }` divides a region with one wall: `axis: "x"` measures `at` along X, so the wall runs front to back and `first` is the left part; `axis: "y"` measures along Y, so the wall runs side to side and `first` is the front part. `at` is the wall's centreline in mm from the region's start edge (the inside face of the outer wall, or the centreline of the wall that bounds the region). Walls stay at least 0.6 mm clear of each other. New layouts allow up to 40 spaces; a file may hold up to 400, so organisers made earlier still open.
- `dividers`: `thickness` (mm), `height` above the inside floor (mm) and optional `heightMode` (`"tray"` follows the lowest side, `"custom"` uses `height`).
- `label`: the floor label: `text` (one line, up to 64 characters, empty for none), `mode` (`"raised"` or `"engraved"`), `size` and `depth` (mm).
- `front`: `{ "style": "none" }`, or a name front with `style` `"block"` or `"plaque"` and the name organiser's front settings (`name`, `font`, `letterHeight`, `letterDepth`, `letterSpacing`, `spacingMode`, `letterOverlap`, `letterLift`, `lengthMode`, `endMargin`, `pocketDepth`, `pocketClearance`, `plateOutline`, `plateBorder`, `plateThickness`, `letterRelief`, `plateEdgeRadius`, `trayHeightMode`, `plateInset`), described in [NAME_ORGANISERS.md](NAME_ORGANISERS.md). With `lengthMode: "fit"` the width follows the name; with `trayHeightMode: "plate"` the height matches the letters or the plate.

The file contains no library IDs, timestamps, credentials, mesh data or printer settings.

## Opening older files

Import also accepts the version 1 files of the three earlier design types. Each is checked by its own unchanged version 1 decoder and then converted to a box, and the review names where it came from:

| `format` | Review says | Converted from |
| --- | --- | --- |
| `formbox-design` | Storage Box file (older format, converted) | a storage box: shape, size, walls, floor label |
| `formbox-organiser` | Storage Organiser file (older format, converted) | a tray with a grid of walls, side heights and divider settings |
| `formbox-name-organiser` | Name Organiser file (older format, converted) | a tray with a grid and a block-letter or plaque front |

A converted design keeps its `origin`, so it builds with the same CAD builder and exports the same STL bytes as before. Exporting it again writes a version 2 file.

For reference, every version 1 file has the same envelope (`format`, `version: 1`, `units: "mm"`, `design: { name, parameters }`). Storage box parameters are flat: `outline`, `width`, `depth`, `height`, `wallThickness`, `floorThickness`, `cornerRadius`, `polygonSides`, `label`, `labelMode`, `labelSize` and `labelDepth`. Organiser parameters are `length` (X), `width` (Y), `height`, `wallThickness`, `floorThickness`, an optional `sideHeights` and `layout: { kind: "grid", rows, columns, dividerThickness, dividerHeight }` with optional `heightMode`, `columnPositions` and `rowPositions` (wall centrelines in mm from the inner left/front edge). Name organiser parameters are listed in [NAME_ORGANISERS.md](NAME_ORGANISERS.md#files).

## Design links

**Copy link** (in the browser; the desktop app hides it, because nobody else can open a desktop link) puts the design in the page address after `#design=`: the version 2 file as minified JSON, encoded as UTF-8 and then base64url. The part after `#` is never sent to a server. Opening a link runs exactly the import below and shows the same review; afterwards the `#design=` part is removed from the address, whether you import, cancel or the link is rejected. A link that is not valid base64url, decodes to more than 64 KiB or fails any check shows `Link not opened.` with the reason and leaves your design unchanged. If the clipboard is unavailable, the link appears in a **Design link** field to copy by hand.

## Validation and failure behaviour

- Files are limited to 64 KiB. The picker checks size before reading; the decoder also checks the UTF-8 byte length. A UTF-8 BOM from a Windows editor is accepted.
- `format`, `version`, `units`, `design`, `name` and `parameters` are required, and so is every parameter above except `sideHeights` and `dividers.heightMode`. Unknown fields at any level are rejected rather than merged into application state.
- `formbox-box` files must have numeric `version: 2` and `units: "mm"`; other versions or units are rejected without conversion. Other `formbox-…` formats are reported as coming from a different version of Script's Boxes; anything else is not a Script's Boxes design.
- Names must be nonblank single lines of at most 80 characters, without control characters. Enum values must match the controls; dimensions must be finite numbers and counts whole numbers. Numeric strings are rejected.
- The schema decoder rebuilds a fresh object holding only known fields. It does not load the CAD engine, run file contents or write local storage.
- Before the review, a separate local geometry worker builds the actual solid with the normal CAD limits. Impossible sizes, walls too close together, unsupported characters, clipped text and other CAD errors reject the file.
- Errors leave the current design, the saved library and the draft unchanged. Choosing a file does not import it by itself. Cancelling or closing the review, or pressing Escape, keeps the current design, including any unfinished fields.

If the current design has unsaved changes or unfinished fields, the review says exactly what will be discarded before you confirm. After confirming, the imported design replaces the current one and its draft. It starts as a new, unsaved design: **Save design** adds a new library entry rather than overwriting the one the file was exported from. If local storage is unavailable, the JSON file is still a portable backup.

The file picker is shared by browsers and WebView2; no broad file-reading permission is granted. Native JSON export uses the existing Tauri save-dialog permission. The native application and its file dialogs have not been run here.

## Evidence

- Codec tests cover the strict schema, size, type, enum and control-character validation, unsupported versions and units, BOM handling, each older format's conversion and source label, and safe object reconstruction without storage side effects.
- Real-Manifold round trips check that parameters and binary STL bytes match before and after JSON serialization, and that every STL fixture of the earlier design types builds byte-identically after conversion to a box.
- Browser tests export a real JSON file, change the design, import it back with review, cancel and confirm, and open a design link in a fresh browser context.

Exact STL bytes are tested with the current locked dependencies. A future CAD update may change mesh ordering or tessellation without changing design settings, so the format does not promise bit-identical geometry across engine versions, and JSON round trips do not establish Bambu Studio or physical-print compatibility.
