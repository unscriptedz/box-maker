# Editable design files — version 1

Storage Box continues to use the exact `formbox-design` format below. Storage Organiser uses a separate `formbox-organiser` v1/mm envelope, with `length`, `width`, `height`, `wallThickness`, `floorThickness` and a nested `layout: { kind: "grid", rows, columns, dividerThickness, dividerHeight }`. Divider height is measured above the inside floor. Optional `sideHeights: { front, back, left, right }` holds exterior side heights from the tray underside; `height` must equal their maximum. Without this field the tray has uniform sides. Name Organiser uses a third `formbox-name-organiser` v1/mm envelope, described in [NAME_ORGANISERS.md](NAME_ORGANISERS.md#files); its `trayLength` field is present exactly when `lengthMode` is `"custom"`, its `layout` follows the organiser rules, and its plaque fields (`frontStyle`, `plateOutline`, `plateBorder`, `bumpSize`, `plateThickness`, `letterRelief`, `plateEdgeRadius`, `boxShape`, `trayHeightMode`, `rimCloud`, `rimBumpSize`) are optional and strictly typed when present; a file without them opens as block letters with plain rims. All three formats share strict validation, the 64 KiB limit, geometry preflight and import review. See [ORGANISERS.md](ORGANISERS.md) for organiser details. Existing box files need no migration.

Organiser layouts can also include optional `heightMode` (`"tray"` or `"custom"`), `columnPositions` and `rowPositions`. Positions are interior wall centreline coordinates in millimetres. Missing arrays preserve equal spacing; missing height mode preserves the earlier fixed-height behaviour. `"tray"` derives the divider height from the lowest side minus floor thickness. These optional fields survive local/JSON round trips and undergo schema and CAD validation. The storage box schema remains unchanged.

Use **Export design JSON** to save the current valid editor as `name.formbox.json`. Use **Import design** to choose a file, validate its schema and actual CAD geometry, and review it before replacing the editor. STL remains the mesh export for a slicer; JSON preserves editable parameters.

## Format

The complete version 1 envelope is:

```json
{
  "format": "formbox-design",
  "version": 1,
  "units": "mm",
  "design": {
    "name": "Everyday box",
    "parameters": {
      "outline": "rectangle",
      "width": 120,
      "depth": 90,
      "height": 50,
      "wallThickness": 2.4,
      "floorThickness": 2.4,
      "cornerRadius": 12,
      "polygonSides": 6,
      "label": "",
      "labelMode": "raised",
      "labelSize": 10,
      "labelDepth": 0.8
    }
  }
}
```

The file contains one design. It contains no library IDs, timestamps, credentials, mesh data or printer settings. Geometry and all existing box controls are unchanged.

## Validation and failure behavior

- Files are limited to 64 KiB. The picker checks size before reading; the decoder also checks the UTF-8 byte length. A UTF-8 BOM from a Windows editor is accepted.
- `format`, `version`, `units`, `design`, `name`, `parameters` and every listed parameter are required. Unknown fields at any level are rejected rather than merged into application state.
- Import reads `format` to choose the design type: `formbox-design` opens in Storage Box `formbox-organiser` (see [ORGANISERS.md](ORGANISERS.md)) in Storage Organiser and `formbox-name-organiser` (see [NAME_ORGANISERS.md](NAME_ORGANISERS.md)) in Name Organiser, whichever editor is open. That type's strict decoder then validates the whole file unchanged. Other `formbox-…` formats are reported as coming from a different Formbox version; anything else is not a Formbox design.
- Only `format: "formbox-design"`, numeric `version: 1`, and `units: "mm"` are supported for boxes. Unsupported versions/units are rejected without conversion or fallback. No version migration is currently implemented.
- Names must be nonblank strings of at most 80 characters. Labels are strings of at most 64 characters. Names/labels must be single lines without control characters. Enum values must match the existing controls; all dimensions/thicknesses/text values must be finite numbers, and side count must be an integer. Numeric strings are rejected.
- The lightweight schema decoder reconstructs a fresh object containing only known scalar fields. It does not load the CAD engine, execute file contents or write local storage.
- Before review, a separate local geometry worker applies the existing CAD limits and generates the actual solid. Invalid dimensions, wall/floor relationships, unsupported glyphs, clipped text, precision collapse and other CAD errors reject the candidate.
- Errors leave the current editor, saved design library and current draft intact. Choosing a file does not itself import it. Canceling the review, closing it, or pressing Escape keeps the current editor, including any invalid typed fields.

The review names the detected design type. When it differs from the open editor, the review says Formbox will switch; the open design is kept as its own type's draft. If the destination's draft (or the open editor) holds unsaved work, or the open editor has unfinished entries, the review states exactly what will be discarded before you confirm.

After confirmation, the imported parameters replace the destination editor and its current draft through the existing autosave flow. Saved library records remain unchanged. The imported editor has a fresh unsaved identity: **Save design** adds a new library entry rather than overwriting the design from which the file was originally exported. If local storage is unavailable, the JSON file still exists as the portable backup.

The file-input picker is shared between browsers and WebView2; no new broad filesystem read permission is granted. Native JSON export uses the existing Tauri save-dialog/write permission. The native application and native file dialogs have not been executed here.

## Evidence

- 75 codec tests cover strict schema, size/type/enum/field/control-character validation, unsupported versions/units, BOM handling, safe object reconstruction and absence of storage side effects.
- Nine real-Manifold round trips cover each existing outline with no text, raised text and engraved text. Parameters, mesh data and binary STL bytes match before and after JSON serialization in the current build.
- Browser tests export a real JSON file, change the editor, disable the network, cancel/review/confirm the import, and verify byte-identical STL and JSON regeneration without overwriting the original library record. Malformed, oversized, unsupported and invalid-geometry files preserve the current state.

Exact STL-byte equality is tested with the current locked dependencies. A future CAD/tessellation update may change mesh ordering or tessellation without changing design parameters. This file format does not promise bit-identical geometry across future engine versions, and JSON round trips do not establish Bambu Studio or physical-print compatibility.
