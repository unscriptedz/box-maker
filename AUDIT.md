# Formbox audit — 18 October 2026

This is the historical baseline audit preserved in commit `d72577c` and tag `stable-audited-2026-10-18`. A later, separate change implements editable design JSON export/import with validation and geometry round-trip tests; see [DESIGN_FILES.md](DESIGN_FILES.md). The corresponding “not implemented” item below describes the audited baseline, not that later change.

This records what was run in this workspace. Passing geometry checks do not mean that Bambu Studio has accepted or sliced a model, or that a printer can reproduce its smallest features. Bambu Studio and physical printing were not performed.

## Commands and observed results

| Check | Observed result |
| --- | --- |
| `npm.cmd run build` | Pass: TypeScript and Vite production build |
| `npm.cmd test` | Pass: 58 tests, comprising 52 geometry and 6 storage tests |
| `npm.cmd run test:e2e` | Pass: 12 Playwright tests in installed Microsoft Edge on Windows, using the built app and a deployment-equivalent CSP |
| `npm.cmd run fixtures:stl` | Generated 10 actual binary STL files from the application CAD engine |
| `npm.cmd run verify:stl` | All 10 saved files pass independent record, triangle, normal, edge, connectivity, dimension, hash and signed-volume checks |
| Syntax checks for fixture scripts and `.github/verify-container.mjs` | Pass |
| Windows/Rust build, NSIS installation, native file save | Not run: Rust/Cargo and MSVC prerequisites unavailable |
| Docker build, Compose startup, actual Nginx responses | Not run: Docker unavailable |
| Hosted CI | Updated configuration only; jobs have not been run here |
| Bambu Studio import, repair checks, layer preview, slicing, print | Not run |

The local runtime is Node 24.14.0 on Windows. Browser QA is headless; it does not establish behavior on physical touch devices or native WebView2. Vite emits an upstream Manifold `node:module` externalization warning: that import belongs to a Node-only runtime path, and the real WASM browser tests pass. It is a warning, not a build error.

## Reproduced issues fixed

1. **Tiny rounded corners produced invalid exported triangles.** A radius of 0.000001 mm could pass parameter validation and collapse after conversion to Float32 STL coordinates. Nonzero radii below 0.1 mm now reject explicitly, and generated mesh positions/triangles are checked for precision collapse before a successful preview is returned. Radius 0 remains a rectangle.
2. **Reselecting an outline bypassed input validation.** Clearing Corner radius then clicking the already-selected Rounded outline cleared the error flag while the field stayed blank. Same-outline clicks now preserve the invalid state; regression tests keep export disabled.
3. **Partial storage failure could duplicate a saved design.** A successful library write followed by a failed draft write lost the saved ID. Repeated Save created extra library entries. Library identity and success are now committed independently of draft autosave; the UI reports a failed draft separately.
4. **Worker failures could leave subsequent edits spinning indefinitely.** Worker construction/crash failures now remain visible across parameter edits and prevent export. WASM initialization is awaited when it starts so an early rejection is handled.
5. **Saving could overwrite an unreadable/newer-version library.** Library writes now preserve those original bytes and report the problem. The UI displays the actual storage error rather than always suggesting quota exhaustion.
6. **Windows device names could become invalid native filenames.** Names such as `CON` are prefixed safely; browser download of `box-CON.stl` is tested. Native save behavior itself remains untested.
7. **UI claims exceeded the evidence.** “Ready to print” and unconditional watertight/manifold promises were replaced by CAD-generation/export status and a slicer-review instruction. The UI does not certify nozzle compatibility.
8. **Preview/accessibility gaps.** Added a reachable exit button in fullscreen, keyboard viewport controls and tab navigation, described field errors, mobile Help access, and WebGL loss/restoration handling. Browser checks cover the main controls; physical touch and native fullscreen remain untested.
9. **Deployment checks did not exercise deployment restrictions.** Container CI now uses the actual read-only Compose service, checks real WASM bytes/MIME/CSP/cache/404 responses, and runs browser tests against Nginx. This is configured verification, not a locally executed container result. Docker now uses Node 24; an unverified old Rust minimum-version declaration was removed.

## Implemented and tested behavior

| Behavior | Evidence and limits |
| --- | --- |
| Rectangular body, exterior dimensions, walls, floor, open top | Analytical volume/bounds checks, material/cavity slices, actual STL decoding and browser export, including fractional dimensions |
| Rounded and 3–12-sided polygonal bodies | Geometry sweeps and actual STL reconstruction; rounded/polygonal browser exports. Polygon bounds are scaled to width/depth, so unequal scaling can produce a non-regular polygon |
| Raised and engraved floor text | Actual union/subtraction; sampled bundled glyphs, counters/holes, label fit, engraving floor and raised-height constraints; browser-exported volumes change appropriately |
| Closed material surface and connected solid in sampled exports | Oriented edge pairs, positive signed volume, Manifold re-import, component checks, nonzero triangle area, normals, floor and open-top slices |
| Viewport and STL use the same CAD mesh | Source inspection, exact-coordinate STL comparison and real browser downloads; grid/lights/axis helpers are excluded from export |
| Orbit, grid, keyboard orbit and fullscreen | Browser frame/control assertions; browser-only result |
| Named local save/load/delete, draft reload, saved identity | Browser and storage tests, including offline reload, draft failure and incompatible library preservation |
| Offline web startup and STL download | Production localhost first load followed by network-disabled reload and actual downloaded STL. Only same-origin runtime requests observed in that scenario |
| Failure handling | Injected unavailable Worker, failed WASM fetch, unavailable WebGL and failed draft writes; export remains blocked for CAD failure, and real STL export remains available for preview-only failure |
| Mobile layout | 390 px browser viewport and no horizontal overflow; no physical touch test |

The expanded geometry sweep checked 1,563 accepted cases: sampled outline/size/thickness extremes and all 207 non-space bundled glyphs at sizes 2, 10 and 60 in both text modes. It does not cover every word, kerning combination or floating-point parameter value. A passing single-glyph test is not a guarantee for every multi-glyph label; the runtime also checks fit and geometry precision.

No placeholder CSG or decorative replacement box was found. The cavity and label geometry are real Manifold operations. The small 2 mm `I` test retains a real 0.278 mm stroke, which illustrates why a mathematically valid solid can still need a different nozzle, text size or slicer setting.

## Not implemented / release work still absent

- No editable design-file export/import or migration/recovery UI. Local storage is the only editable persistence. STL preserves geometry, not parameters. Unreadable/newer libraries are preserved, but recovery is manual.
- No printer build-volume, nozzle, extrusion-width, minimum-text-stroke or layer-height validation. Dimensions up to 500 mm can exceed a chosen printer's capacity.
- No Bambu Studio integration, slicing, G-code/3MF generation or automatic slicer repair/acceptance check.
- Text is one line, one bundled font, centered on the inside floor. Other faces, uploaded fonts, full Unicode shaping and multiline text are not implemented.
- Polygon selection uses a side count; arbitrary drawn/imported polygon paths are not implemented. Boxes have no lid, dividers or fastening features.
- No user-facing service-worker install/update/cache-eviction recovery workflow. Web offline use needs a completed successful first cache on localhost/HTTPS. Upgrade and eviction scenarios have not been browser-tested.
- Windows signing/updater/release installation tests are absent. `Cargo.lock` is absent until a real Cargo resolution/build can generate it; Rust dependencies are not yet reproducibly locked.

These are scope/production limitations, not claims that all were required in the initial rectangular milestone. The original geometry/text/local-save/web-offline paths have automated evidence; the native/container deployment paths remain configurations awaiting execution.

## Required manual follow-up

Use [validation/README.md](validation/README.md) and the ten files in `validation/stl/` for Bambu Studio import/slicing checks. Every sample is explicitly marked **Not tested** for Bambu Studio in the manifest and check report. Do not change those results to passed based on this audit.

Separately, build/test the Windows installer and native save dialog (including cancel, overwrite, Unicode paths, denied writes and restart persistence), and run the Compose deployment with the supplied checks. Test supported physical browsers/touch devices, WebView2 graphics recovery, service-worker upgrades and cache/storage eviction before a release claim.
