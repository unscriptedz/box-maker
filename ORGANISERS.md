# Compartments and walls

Compartments are the **Compartments** step of the box maker, the second of its four steps (Size, Compartments, Front, Download). There is no separate organiser design type any more: a storage organiser is simply a box with walls inside. Organisers saved in earlier versions of Script's Boxes are listed in **My designs** and open as boxes, unchanged.

## Split a box into spaces

1. On the **Size** step, set the outside **Width** (left to right), **Depth** (front to back) and **Height** in millimetres, or drag the box's edge handles in the 3D view. Wall and floor thickness are under **More settings** (2.4 mm by default, a starting point rather than a printer-specific guarantee).
2. On the **Compartments** step, the 3D view is replaced by a top-down plan with the front at the bottom. Each space has buttons to **split** it with a wall running front to back or side to side. Each new wall goes through the middle of its space. A space too small for another wall and 0.6 mm of clear room on each side says so.
3. **Drag** a wall's round handle to resize the spaces beside it. Dragging snaps to 1 mm, Shift snaps to 5 mm and Alt moves freely in 0.1 mm steps; within 1.5 mm of the position that makes the two neighbouring spaces equal, the wall snaps there. With a wall focused, the arrow keys move it 1 mm (Shift 5 mm, Alt 0.1 mm) and Home/End move it to its limits. Escape cancels a drag. Every other wall stays exactly where it was.
4. **Remove** a wall with its × button to join the two spaces beside it. If both sides hold walls, the side with more spaces keeps its walls, stretched across the joined space.
5. **Make equal** spreads the walls evenly. Walls on one line count as one wall in the plan, even when they were added one space at a time.
6. **Divider thickness** is on the step (1.8 mm by default). Under More settings, **Match the rim** (on for new boxes) makes the walls inside as tall as the lowest outside wall; untick it to enter a **Divider height**, measured from the inside floor. For example, a 2.4 mm floor and a 25 mm divider put its top at Z = 27.4 mm.

A box can have up to **40 spaces**. Organisers made earlier could have up to 20 × 20 = 400; they still open and print unchanged, and the step says "This design has N spaces. New layouts allow up to 40: you can move and remove walls, but not add more."

Rounded boxes can have compartments too; their walls are clipped to the rounded corners. Polygon boxes have one space and skip this step. With a name front (the **Front** step), the walls must run the whole width or depth of the box, because the name organiser builds grids: new walls then run across the whole box, and there can be up to 20 rows and 20 columns.

**Different wall heights** (Size step, More settings, square boxes without a front) gives each outside wall its own height: **Front height**, **Back height**, **Left height** and **Right height**. The box's height is the tallest; walls inside that match the rim follow the lowest side.

When the spaces form an equal grid, for outside width `W` (X), depth `D` (Y), outer wall thickness `t`, divider thickness `d`, `C` columns (across the width) and `R` rows (front to back):

```text
inside width = W − 2t
inside depth = D − 2t
clear space width = (W − 2t − (C − 1)d) / C
clear space depth = (D − 2t − (R − 1)d) / R
inside height = outside height − floor thickness
```

With the default box size 180 × 120 × 35 mm, 2.4 mm walls and floor, and 1.8 mm dividers (the default box is 2 × 3):

| Rows × columns | Each clear space, width × depth |
| --- | --- |
| 1 × 1 | 175.2 × 115.2 mm |
| 2 × 2 | 86.7 × 56.7 mm |
| 3 × 4 | 42.45 × 37.2 mm |

## Undo, save and files

**Undo/Redo** covers every change to the box, including plan edits, but not camera movements, the name or library writes. Typing in one field until Enter or blur, one slider or plan drag, or holding a nudge button is one edit; up to 100 edits are kept. Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z work outside text inputs; Ctrl+Y also redoes. New, load, import, Reset to Defaults and reload start a fresh history.

Use **Save design** and **My designs** for named designs; the current draft saves automatically. **Export design JSON** writes a `.formbox.json` file in the version 2 format, with the walls as a tree of splits; import still opens version 1 organiser files (`formbox-organiser`) and converts them. See [DESIGN_FILES.md](DESIGN_FILES.md). Exports wait for a finished drag and current, valid geometry.

## How the walls are built

The box keeps its compartments as a tree of splits (`spaces` in `src/generators/box/spaces.ts`): each split puts one wall across its region at a centreline position measured from the region's start edge. A square-cornered box with walls is built by the organiser's tray builder from the resolved walls; a rounded box with walls by the box maker's rounded tray builder, which clips the walls to the corners. Organisers made earlier convert to the same tree with their exact wall positions, so they keep their STL bytes.

An optional top-level `sideHeights: { front, back, left, right }` stores four independent exterior top-Z values. All four must be finite and within the tray limits; their maximum must equal `height`. Missing overrides retain the uniform shell and byte-identical output. The shell builder starts with a ring at the lowest rim and unions overlapping extensions for higher sides, including the corners. The floor, planar divider coordinates and future resolved-wall API are unchanged. Version 2 files keep `sideHeights` as an optional field.

`buildTrayWithWalls()` validates resolved walls independently of the grid. It unions wall footprints in 2D, groups them by physical height, extrudes each group into the floor, and unions those solids with the shell. Boundary ends penetrate the shell by a small hidden overlap. Resolving coplanar crossings before triangulation avoids microscopic edges that could collapse in Float32 STL. The shared mesh extraction still rejects collapsed features; no proximity-based mesh welding or changes to existing box algorithms are introduced.

Coordinates remain millimetres, Z up, with the exterior bottom at Z = 0. CAD evaluation, polygon operations and final Float32 STL coordinates have finite precision; exact JSON input retention does not promise arbitrary geometric precision.

## Manual Script's Boxes and Bambu Studio checks

Run `npm.cmd run dev` and open the printed localhost URL, or use `npm.cmd run preview` after a production build. Make the layouts in the table, change the divider height to 10 mm and then the full inside height, and check the plan and the 3D view agree. Try exact values such as a 183.456789 mm width and a 12.3456789 mm divider height. Try Undo/Redo, save and load, JSON export, import and cancellation, and opening an organiser saved by an earlier version. Try an excessive divider height or a space too small to split: export must be disabled and a useful reason shown.

Export your own STL, or import the fixtures in `validation/organiser-stl/` into Bambu Studio:

1. Confirm the imported dimensions at 100% scale in millimetres. STL has no unit metadata. Check the manifest for each fixture's dimensions, especially the precision, thin-wall, matched-height and stepped-side examples. `10-stepped-sides.stl` has front/back/left/right heights 15/60/40/25 mm. `11-stepped-precision.stl` also includes arranged dividers and fractional measurements.
2. Confirm the flat underside is on the plate and the open tray faces up. Inspect the continuous floor, exterior walls, divider crossings and compartment count. Record any repair prompt or mesh warning before accepting a repair.
3. Select your actual printer, nozzle, filament and intended profile, then slice. Inspect the floor layers and the layers where dividers begin and end. A default 25 mm divider on a 2.4 mm floor ends at Z = 27.4 mm; exterior walls continue to Z = 35 mm.
4. Check that all dividers appear in toolpaths and join the floor and intended walls, cavities remain open, and no unexplained roofs or detached islands appear. Thin-wall fixtures depend on the nozzle/profile's ability to reproduce 0.6 mm features.
5. Record Bambu Studio version, settings, STL SHA-256, warnings and screenshots. A successful slice and a successful physical print are separate results.

Automated checks cover analytical volume, clearances, floor coverage, wall heights, CAD connectivity, independent parsing of serialized STL, exact-coordinate edge pairing and winding, nonzero triangles, normals, bounds, precision samples, history, file round trips and real browser/offline workflows. Bambu Studio, physical printing and native Tauri runtime/file dialogs remain manual checks.

## History

These validation records describe the earlier Storage Organiser design type, whose tray builder the box maker still uses.

Milestone validation on 2026-10-23: **304 unit/geometry tests, 71 browser tests, the production TypeScript/Vite build and independent validation of all 17 STL fixtures passed**. This includes exact-byte compatibility checks against the ten legacy box STL fixtures and 80 sampled organiser designs with fractional dimensions, thicknesses, floor heights and divider heights. No native installer/container build, Bambu Studio slice or physical print was performed for this milestone.

Direct-editing update on 2026-10-24: **311 unit/geometry tests, 75 browser tests, the production build and independent validation of all 19 STL fixtures passed**. New coverage includes mouse/touch wall dragging, keyboard nudges, clearance limits, one-step Undo, Escape cancellation with Redo preservation, arranged-layout JSON/STL round trips, and matched/custom divider heights. `08-arranged-walls.stl` and `09-matched-height.stl` extend the organiser fixtures; the latter is 180 × 120 × 80 mm with divider tops at the rim. Native runtime, Bambu Studio and physical printing remain untested for this update.

3D-editing update on 2026-10-24: **320 unit/geometry tests, 78 browser tests, the production build and independent validation of all 19 STL fixtures passed**. New coverage includes visible-face selection, dragging on both axes after camera movement, narrow-screen touch dragging, shared layout positions, one-step Undo/Redo with identical STL bytes, Escape cancellation, camera-only movement, and axis-constrained drag planes from multiple view directions. Native runtime, Bambu Studio and physical printing remain manual checks.

On-wall actions and independent sides update on 2026-10-24: **334 unit/geometry tests, 81 browser tests, the production build and independent validation of all 21 STL fixtures passed**. Tests cover add/remove position preservation, open-tray creation, limits, independent side heights, stepped-corner cross sections and analytical volume, strict optional-schema validation, old organiser STL byte compatibility, mouse/touch height handles, cancellation, multi-side Undo/Redo and saved-draft/JSON import round trips. Bambu Studio and physical prints remain untested; try the two new stepped-side fixtures using the checklist above.

Live sizing and height recovery update on 2026-10-24: **353 unit/geometry tests, 84 browser tests, the production build and independent validation of all 21 STL fixtures passed**. New coverage includes width/length handles with mouse and touch, safe minimum footprints for arranged walls, unchanged heights/thicknesses, exact exported dimensions, JSON retention, one-step Undo/Redo and Escape cancellation, both height-recovery buttons, and lowered matched-side CAD precision regressions on all four sides. All existing organiser and box STL fixtures remain byte-identical. Native runtime, Bambu Studio and physical printing remain manual checks.

Checkpoint validation on 2026-11-02: **370 unit/geometry tests, 84 browser tests, TypeScript type checking, the production build and independent validation of all 21 STL fixtures (10 Storage Box and 11 Storage Organiser) passed**. Current code regenerates every box and organiser fixture byte-identically. Native runtime, Bambu Studio slicing and physical printing remain manual checks.
