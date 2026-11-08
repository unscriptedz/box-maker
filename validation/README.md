# Bambu Studio validation — not yet performed

These are real binary STL exports from the Script's Boxes CAD engine, not preview screenshots or manually authored stand-ins. `manifest.json` records parameters, expected millimetre bounds, material volume, triangle count and SHA-256. `checks.json` records independent automated checks of the saved STL bytes. **All Bambu Studio results are pending. No test print has been made.**

Regenerate and check the files from the project root:

```sh
npm run fixtures:stl
npm run fixtures:organiser
npm run fixtures:name-organiser
npm run verify:stl
```

On Windows PowerShell use `npm.cmd` if needed. Generation resets the generated Bambu status to “Not tested”; record manual results separately with the exact file hash and slicer/profile information. `verify:stl` checks both the ten original box fixtures in `stl/` and the organiser fixtures listed in `organiser-stl/manifest.json`. Organiser cases cover grids, low/full-height walls, precision/thin/arranged/matched/stepped walls and live-sizing layouts. Expected volumes use analytical tray, floor, outer-wall and divider dimensions. Follow [the organiser checklist](../ORGANISERS.md#manual-scripts-boxes-and-bambu-studio-checks) for those files. `name-organiser-stl/` holds two files per case: block-letter cases 01–06 (a tray and the face-down letters) and plaque cases 07–09 (a box and the flat one-piece plate, printed with a filament change at the plate thickness); each letters file declares how many separate pieces it contains, and its expected volume comes from the CAD kernel because letter outlines have no closed form. Follow [the name organiser checklist](../NAME_ORGANISERS.md#manual-checks) for those files, including a physical fit test of the letters in their pockets. Bambu results remain pending for all three generators.

## Import and inspect each fixture

| File in `stl/` | Expected exterior size W × D × H, mm | Main checks | Bambu result |
| --- | --- | --- | --- |
| `01-rectangle.stl` | 120 × 90 × 50 | Open top, 2.4 mm walls and floor; no unintended roof or detached shell | Not tested |
| `02-rounded-r12.stl` | 120 × 90 × 50 | 12 mm outer corners; continuous inset walls through arcs | Not tested |
| `03-rounded-r45.stl` | 120 × 90 × 50 | Maximum 45 mm corner radius; no gaps/cusps at arc/straight joins | Not tested |
| `04-triangle.stl` | 120 × 90 × 50 | Three-sided cavity; solid floor and joined corners | Not tested |
| `05-hexagon.stl` | 120 × 90 × 50 | Six-sided cavity, consistent inward-offset walls | Not tested |
| `06-raised-B8O.stl` | 120 × 90 × 50 | Text rises from Z=2.4 to 3.2 mm; B/8/O counters retained; every letter joins the floor | Not tested |
| `07-engraved-B8O.stl` | 120 × 90 × 50 | Pockets bottom at Z=1.6 mm; floor remains closed below; counters retained | Not tested |
| `08-thin-walls.stl` | 40 × 30 × 15 | 0.6 mm walls and floor remain in toolpaths with the chosen nozzle/profile | Not tested |
| `09-fractional-dimensions.stl` | 123.45 × 81.25 × 37.5 | No inch conversion or autoscaling; 1.8 mm walls and 2.35 mm floor | Not tested |
| `10-small-text-I.stl` | 40 × 30 × 15 | 2 mm letter, 0.2 mm relief, approximately 0.278 mm stroke; record whether the chosen profile retains it | Not tested |

STL stores no unit metadata. Check the imported dimensions numerically at 100% scale and preserve Z-up placement with the flat base on the plate. Minor Float32 coordinate rounding is expected; a factor-of-25.4 or factor-of-1000 change is not.

1. Record the Bambu Studio version, operating system, printer, nozzle diameter, material and complete slicing profile. Retain the file SHA-256 from the manifest.
2. Import each file and record any repair prompts, non-manifold warnings, missing surfaces or disconnected parts. Do not silently accept a repaired model as a clean import; record both the original issue and repair result.
3. Inspect the cavity, rim, bottom and text from above and below. Text must be actual relief/pockets; its holes must not become accidental through-holes in the floor.
4. Slice with the intended profile. Inspect layer toolpaths through the bottom, floor transition, text depth/height, straight walls, rounded corners and top rim. Check for missing thin strokes/walls, unintended bridging over the cavity, isolated features, unexpected supports or empty layers.
5. Pay particular attention to the thin-wall and small-text samples. Valid mesh topology does not guarantee the selected nozzle/layer settings can reproduce a feature. Record a limitation instead of assuming it will print.
6. Save the slicer project and screenshots of warnings and relevant layer previews. A successful slice is still not a physical-print result.
7. Print representative samples with the intended material/profile, then measure the exterior dimensions, wall/floor thickness and text legibility. Record adhesion, warping and dimensional error separately from geometry/slicer results.

## Manual result record

| Field | Value to fill in |
| --- | --- |
| File and SHA-256 | Pending |
| Bambu Studio version / OS | Pending |
| Printer / nozzle / material / profile / layer height | Pending |
| Imported dimensions and scale | Pending |
| Import or repair warnings | Pending |
| Cavity, bottom, walls and text layer inspection | Pending |
| Slice result and saved project/screenshots | Pending |
| Physical print and measurements | Not performed |

The automatic checks establish properties of the source STL bytes. They do not establish Bambu Studio compatibility, a usable print profile, dimensional accuracy after printing, or storage-box durability.
