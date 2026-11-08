# Formbox

An offline-first parametric storage box and organiser designer built with React, TypeScript, Vite, Three.js and Manifold CAD WASM. The web application and configured Tauri v2 Windows shell share the same UI, geometry engine, local design library and binary STL exporter. No account, external runtime API, CDN, analytics or remote font is required.

**Stable checkpoint:** the audited baseline is commit `d72577c467dcb7bf64fe1374c7527baf2d188ea2`, tagged `stable-audited-2026-10-18`. Its 58 unit tests, 12 browser tests and production build passed before JSON-file work. Existing history and tags are preserved. See [GIT_BACKUP.md](GIT_BACKUP.md) for private-repository backup instructions.

**Generators:** choose Storage Box, Storage Organiser or Name Organiser in the existing studio. Name Organiser makes personalised name caddies in capital letters: a **plaque** (a thick plate with raised letters, printed flat as one piece with a filament change and, by default, sunk into a pocket in the front of a box with rounded back corners so it sits flush; it can also be glued over the whole box front) or **block letters** (letters as tall as the box, joined into one piece per word, printed face down and glued to the tray front); see [NAME_ORGANISERS.md](NAME_ORGANISERS.md). Basic organisers support rectangular trays, equal rows/columns, independent divider thickness and shared height above the floor, a live top-down layout beside the interactive 3D view, Undo/Redo and local/JSON/STL workflows. [ORGANISERS.md](ORGANISERS.md) includes instructions, the model for future Advanced walls, and manual Formbox/Bambu Studio checks. Existing box CAD, saved designs and v1 files remain compatible. [ARCHITECTURE.md](ARCHITECTURE.md) describes the module boundaries.

The earlier modular refactor passed **175 unit tests, 19 browser tests and the production build**. Its ten box STL fixtures remain the compatibility baseline; generator tests compare their exact bytes and hashes. The organiser adds separate geometry, persistence, JSON and browser coverage plus independently checked STL fixtures. JSON import/export is documented in [DESIGN_FILES.md](DESIGN_FILES.md).

**Basic organiser milestone (2026-10-23):** 304 unit/geometry tests, 71 browser tests, the production build and independent validation of all 17 STL fixtures passed locally. Existing box fixtures remain byte-identical. Native/container builds, Bambu Studio slicing and physical printing have not been performed for this milestone.

**Direct editing (2026-10-24):** drag full row/column dividers in the top-down layout, click a space for its clear measurements, or restore equal spacing. New organisers match tray height automatically; existing designs retain custom heights until matching is enabled. Undo/Redo, Escape cancellation, touch and keyboard interaction, local/JSON persistence and STL export support arranged walls. Validation passed: 311 unit/geometry tests, 75 browser tests, production build and all 19 STL fixtures.

**3D editing (2026-10-24):** select and drag visible dividers directly in the live 3D view, with shared selection, position readouts, small adjustment buttons and Undo/Redo across both views. Move view enables ordinary mouse/touch dragging to pan; Rotate view returns to editing and rotating. Camera movements preserve the design geometry. Validation passed: 320 unit/geometry tests, 78 browser tests, production build and all 19 STL fixtures. Bambu Studio slicing and physical printing remain manual checks.

**Wall actions and individual sides (2026-10-24):** selected dividers show on-model +/− controls to add/remove parallel walls while preserving other positions. Select an outer side and drag its ↕ handle to raise/lower only that side; Height still sets all sides together. Matched dividers follow the lowest rim. Side overrides survive drafts, saved designs, JSON and STL export. Validation passed: 334 unit/geometry tests, 81 browser tests, production build and all 21 STL fixtures, including stepped-side and fractional examples. Native runtime, Bambu Studio and physical printing remain manual checks.

**Live sizing and height recovery (2026-10-24):** outer-side ↔ handles resize length/width around the centre while retaining thicknesses, heights and valid compartment clearances. Make walls the same height copies the selected outer side's height to all four sides, from Tray size or the selected side's 3D controls. Both support one-step Undo/Redo and cancellation. Lowered matched sides no longer produce collapsed coplanar triangles. Validation passed: 353 unit/geometry tests, 84 browser tests, production build and all 21 STL fixtures; all existing fixture bytes remain unchanged. Native runtime, Bambu Studio and physical printing remain manual checks.

**Sunk plaque plate (2026-11-08):** new plaques sink the plate into the box (**Sink the plate into the box**, on by default): the side walls and floor reach forward around it, leaving a thin box-coloured edge on its sides and bottom, so the plate drops in from the top, sits flush with the frame and rim, and hides the glue. The caddy is no deeper than before and the compartments are unchanged; **Pocket clearance** (default 0.15 mm) sets the fit. Designs saved earlier open with the plate glued over the front, unchanged. Validation: TypeScript type checking, 681 unit/geometry tests, the 11 name organiser browser tests, the production build, and independent verification of all 41 STL fixtures (10 box, 11 organiser, 20 name organiser); only plaque fixture 07 changed and fixture 10 (sunk plate on a lower rim) was added. The sweep, which now also varies sunk plates and clearance, found 0 failures for seed 1 and 1 for seed 2; that one is an existing block-letters piece-count problem that also fails before this change. Bambu Studio slicing, the fit of the plate in the pocket and physical printing remain manual checks.

**Name fronts final fixes (2026-11-08):** by default the plaque box is as tall as the plate, so the plate is exactly the box front with the name and a border inside it (**Match the plate**); a lower custom box lets the plate rise above the rim, now with square corners up to the rim. Joined block letters bridge loose accents, dots and quote marks into their word, keep words at least 1 mm apart (the spacing shows as **Word gap**) and cap the overlap at a quarter of the narrower letter. Extra block's diaeresis fragments are fused into their dots. The sweep now also varies lift, margins, depth, custom length and height, word gap and overlap, includes accents and marks, and fails any design slower than 60 s. Validation passed: TypeScript type checking, 652 unit/geometry tests, 103 browser tests, the production build, 0 sweep failures for seeds 1 and 2 (300 designs each), and independent verification of all 39 STL fixtures; only plaque fixtures 07 and 09 changed. Bambu Studio slicing, the colour change and physical printing remain manual checks.

**Name fronts redesign (2026-11-08):** block letters are as tall as the box and join into one piece per word (1.5 mm overlap, 15 mm deep), glued flat to a plain tray front. The plaque is a 6 mm plate with letters raised 4 mm, exactly as wide as the box and covering its whole front (since the final fixes below, the box is as tall as the plate by default); the box has square front corners and rounded back corners (15 mm). The earlier extra outline and rim options were removed; old designs still open. A seeded random sweep (`npm run sweep:name-organiser`) checks 300 designs per seed with the independent STL inspector. Validation passed: TypeScript type checking, 624 unit/geometry tests, 102 browser tests, the production build, 0 sweep failures for seeds 1 and 2, and independent verification of all 39 STL fixtures (10 box, 11 organiser, 18 name organiser); block fixtures 01–06 and all box and organiser fixtures regenerate byte-identically. Bambu Studio slicing, the colour change and physical printing remain manual checks.

**Plaque style (2026-11-05):** name organisers default to a plaque: a smooth outline (follow the letters or rounded rectangle) with raised, bevelled letters and a rounded edge, printed flat as one piece with a filament change at 2.4 mm, glued to a box with rounded ends. (The 2026-11-08 redesign above replaced the earlier extra outline and rim options.) Two fonts were added (Bubble, Extra block) and all five fonts are shown by style name. Validation passed: TypeScript type checking, 586 unit/geometry tests, 102 browser tests, the production build and independent verification of all 39 STL fixtures (10 box, 11 organiser, 18 name organiser); every earlier fixture regenerates byte-identically. Bambu Studio slicing, the colour change and physical printing remain manual checks.

**Name Organiser (2026-11-04):** a third design type fronts a compartment tray with a name in bulky 3D letters (Archivo Black, Sniglet or Lilita One) and exports a pocketed tray and face-down letters as two support-free STL files. Validation passed: TypeScript type checking, 517 unit/geometry tests, 98 browser tests, the production build and independent verification of all 33 STL fixtures (10 box, 11 organiser, 12 name organiser); the existing 21 fixtures regenerate byte-identically. Bambu Studio slicing, letter fit and physical printing remain manual checks.

**Checkpoint validation (2026-11-02):** 370 unit/geometry tests, 84 browser tests, TypeScript type checking, the production build and independent validation of all 21 STL fixtures (10 Storage Box and 11 Storage Organiser) passed. All box and organiser fixtures regenerate byte-identically. Native runtime, Bambu Studio and physical printing remain manual checks.

Before this refactor, [CI for commit `1984750`](https://github.com/unscriptedz/box-maker/actions/runs/39124745102) passed Windows formatting, NSIS packaging and artifact upload, plus the web and restricted Docker/Nginx browser jobs. The current refactor has been verified locally; its native/container builds have not been rerun. Native installation, file dialogs, Bambu Studio import/slicing and physical printing remain manual checks. See [AUDIT.md](AUDIT.md) for the baseline audit and [the Bambu Studio checklist](validation/README.md).

## Run locally

Use Node.js 24 and npm (the versions tested here). Install dependencies once while connected:

On Windows PowerShell, use `npm.cmd` and `npx.cmd` if the script execution policy blocks `npm` or `npx`.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. For the production application with offline caching:

```sh
npm run test
npm run build
npm run preview
```

The generated `dist/` directory is a static deployment. All JavaScript, workers, fonts and the Manifold WASM binary are bundled locally.

## Design and export

- Set exterior width, depth and height, then wall and floor thickness. Orbit by dragging, zoom with the wheel, pan with the secondary mouse button and use the viewport controls to reset the view or toggle the grid.
- Choose a rectangle, rounded rectangle or polygon with 3–12 sides. Polygon outlines are scaled to the requested width and depth; wall thickness uses an inward offset of the outline.
- Add one line of custom text, raised from or engraved into the inside floor. Text is part of the printable solid. A bundled outline font supports its available glyphs; unsupported characters are reported. The font license is included in `public/licenses/helvetiker.txt`. Name Organiser bundles Archivo Black, Sniglet and Lilita One under the SIL Open Font License 1.1; their licences are in `public/licenses/`.
- Save named designs in the local library. **My designs** lists boxes and organisers together and opens each in its own editor; **New design** starts either type. Replacing unsaved work or deleting a design asks first. The current valid draft is saved automatically. Saved parameters use browser local storage and remain on the current browser profile or desktop application. Clearing application/site data removes them; private browsing and storage quotas may limit persistence.
- Use **Export design JSON** for a portable, editable `.formbox.json` backup of the current design. **Import design** detects whether the file is a box or organiser, validates schema and real geometry, and opens a review naming the design type before anything changes. Malformed/unsupported files and canceled reviews keep current state; a confirmed import replaces the current draft and receives a fresh identity, leaving saved library entries unchanged. File schema/version details are in [DESIGN_FILES.md](DESIGN_FILES.md). STL contains geometry rather than editable parameters.
- Export a binary STL. Web download is browser-tested. The Tauri code uses a native save dialog, but that native path remains untested. Both paths use the same encoder and generated mesh. Preview lighting, grid and view controls are excluded.

All geometry coordinates use millimetres with Z up and the exterior bottom at Z = 0. **STL has no unit metadata: confirm millimetre dimensions when importing into a slicer.** Tests check closed, consistently wound material surfaces surrounding an open-top cavity for sampled designs. These checks do not establish printer/nozzle compatibility or replace slicer inspection.

| Parameter | Accepted range |
| --- | --- |
| Exterior width and depth | 10–500 mm |
| Exterior height | 5–500 mm |
| Wall and floor thickness | 0.6–100 mm |
| Rounded corner radius | 0, or 0.1–250 mm; at most half the smaller exterior dimension |
| Polygon side count | 3–12, whole numbers |
| Text size | 2–60 mm |
| Text relief/engraving depth | 0.2–10 mm |
| Text | One line, up to 64 characters from the bundled font |

Additional constraints preserve a usable cavity, at least 0.6 mm of material below engraving, 0.6 mm clearance between text and the interior wall, and 0.6 mm below the rim for raised text. Invalid parameters disable export and show the reason. Printability also depends on the selected printer, material and slicing settings.

## Offline behavior

In a production web build, a generated service worker precaches the application shell, all bundled chunks, the geometry worker, font assets and WASM. Allow the first load to complete while connected; subsequent launches and exports work offline. Service workers require **HTTPS or localhost**. Plain HTTP on a remote hostname or LAN IP cannot provide browser offline caching. Development mode intentionally does not install a service worker.

The native Tauri configuration embeds the frontend and WASM instead of using a web service worker. Native offline startup still needs testing on a built installer. Designs use origin-specific local storage; changing host, port or browser profile creates a separate local library. Dependencies, container images and native packaging tools may need network access at build time. Service-worker upgrades, cache eviction and first-load cache failures do not yet have a user-facing status/recovery flow.

## Windows desktop

Install the [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/): current Rust stable with the MSVC target, Microsoft C++ Build Tools with Desktop development with C++, the Windows SDK, and WebView2 for development.

```sh
npm ci
npm run tauri -- dev
npm run test
npm run tauri -- build --bundles nsis
```

The configured release output is `src-tauri/target/release/bundle/nsis/`. Tauri is configured to include the [WebView2 offline installer](https://v2.tauri.app/distribute/windows-installer/#offline-installer), downloaded during packaging. The pre-refactor NSIS build passed CI; installation and native operation remain untested. No updater or external network plugin is configured. `Cargo.lock` is not tracked in this workspace, so native dependency locking remains outstanding.

The desktop capability is configured for the main local window to open a save dialog and write a selected STL file; no blanket filesystem scope is granted. Native file selection, write permissions, overwrite and cancellation remain untested. The production CSP permits local scripts, workers and WASM compilation; development additionally permits the local Vite connection. The web preview is browser-tested under an equivalent CSP, which does not verify WebView2 behavior.

Native artifacts should be built and installation-tested on Windows before distribution. Code signing is a separate release setup and is not configured.

## Docker / Nginx

With Docker Engine or Docker Desktop running:

```sh
docker compose up --build -d
```

The intended URL is `http://localhost:8080`. The multi-stage image is configured to run unit tests and the production build, then serve only static assets using non-root Nginx on port 8080. Compose declares a read-only root filesystem, a temporary writable `/tmp`, dropped Linux capabilities and a health check. This configuration has been reviewed but not run locally because Docker is unavailable. The default port binding is local to this machine. Designs use browser storage rather than a server database.

```sh
docker compose logs -f
docker compose down
```

Nginx is configured for `application/wasm`, real 404s for missing assets, immutable caching for fingerprinted assets, app-shell/service-worker revalidation, CSP and common security headers. Container CI checks these against a running Compose service and runs browser tests against Nginx. Those checks passed for pre-refactor commit `1984750`; the current refactor has not been run in Docker locally. For access from other machines, configure the port binding and put the container behind an HTTPS reverse proxy so browser offline caching remains available.

## Verification and implementation

```sh
npm run test
npm run build
npx playwright install chromium
npm run test:e2e
npm run fixtures:stl
npm run fixtures:organiser
npm run fixtures:name-organiser
npm run verify:stl
```

On Windows the browser tests use installed Microsoft Edge by default. Elsewhere they use Playwright Chromium. Set `PLAYWRIGHT_CHANNEL` to select another installed browser channel.

The geometry engine creates the hollow body with Manifold boolean operations in a dedicated worker. Rounded and polygonal outlines, font contours, raised text and engraving are all included before tessellation. Manifold's topological merge map is preserved in the indexed mesh. The viewport and STL exporter consume that same mesh, so the preview is not a decorative replacement for printable geometry.

Implementation was checked incrementally: the rectangular hollow body and binary STL export first, then alternate outlines and printable text, then the UI, persistence, offline assets and deployment scaffolds. Automated tests cover analytical rectangular volume and dimensions, manifold edge incidence and winding, positive signed volume, open cavities and floor thickness, all outlines, text and holes, invalid inputs, binary STL layout and bounds, and local storage validation. Browser tests exercise the real WASM worker, editing, export, persistence, invalid input and offline reload.

The original audit passed **58 unit tests and 12 browser tests**. The modular refactor now passes **175 unit tests, 19 browser tests and the production TypeScript/Vite build**, plus independent checks of ten byte-identical regenerated STL fixtures. New tests cover generator dispatch, rejection of unsupported IDs, shared mesh extraction, independent parameter schemas/storage namespaces and literal legacy design data. The geometry suite still includes more than 1,500 sampled STL reconstruction cases; it is not exhaustive over all parameter combinations. Rust/Cargo, MSVC and Docker are unavailable locally. Prior native/container CI results are identified above; they do not establish native runtime operation or Bambu Studio/physical print success for this refactor.

Key source locations:

- `src/generators/storage-box/`: independent box parameters, schemas, CAD construction, editor and persistence adapters.
- `src/generators/index.ts`: worker-safe registry of implemented geometry generators.
- `src/studio/`: shared typed workflow, library, import review and presentation contracts.
- `src/geometry/`: shared Manifold initialization, mesh extraction, text contours and STL encoding.
- `src/geometry.worker.ts` and `src/hooks/`: background CAD generation and UI handoff.
- `src/components/Viewport.tsx`: Three.js rendering and orbit controls.
- `src/designs/`: shared typed storage, editable-file codec and validation helpers. `src/storage.ts`, `src/design-file.ts` and `src/types.ts` retain legacy box entry points.
- `src/export.ts`: shared web/native STL save flow.
- `vite.config.ts`: production offline asset generation.
- `src-tauri/`: native shell, narrow capabilities and Windows installer configuration.
- `Dockerfile`, `nginx.conf`, `compose.yaml`: static web deployment.
