# Formbox

An offline-first parametric storage box designer built with React, TypeScript, Vite, Three.js and Manifold CAD WASM. The web application and configured Tauri v2 Windows shell share the same UI, geometry engine, local design library and binary STL exporter. No account, external runtime API, CDN, analytics or remote font is required.

**Stable checkpoint:** the audited baseline is local commit `d72577c467dcb7bf64fe1374c7527baf2d188ea2`, tagged `stable-audited-2026-10-18`. Its 58 unit tests, 12 browser tests and production build passed before JSON-file work. Nothing has been pushed to GitHub. See [GIT_BACKUP.md](GIT_BACKUP.md) for safe private-repository upload instructions.

Editable JSON import/export is documented in [DESIGN_FILES.md](DESIGN_FILES.md). Windows packaging, Docker/Nginx execution, Bambu Studio import/slicing and physical printing have not been performed. See [AUDIT.md](AUDIT.md) for the baseline audit and [the Bambu Studio checklist](validation/README.md) for generated sample files.

The JSON change passes 133 unit tests, 15 browser tests and the production build, including exact STL round trips, failed/canceled import preservation and offline JSON import/export in the browser. Native file dialogs remain untested.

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
- Add one line of custom text, raised from or engraved into the inside floor. Text is part of the printable solid. A bundled outline font supports its available glyphs; unsupported characters are reported. The font license is included in `public/licenses/helvetiker.txt`.
- Save named designs in the local library. The current valid draft is saved automatically. Saved parameters use browser local storage and remain on the current browser profile or desktop application. Clearing application/site data removes them; private browsing and storage quotas may limit persistence.
- Use **Export design JSON** for a portable, editable `.formbox.json` backup of the current design. **Import design** validates schema and real geometry before offering a review/confirmation. Malformed/unsupported files and canceled reviews keep current state; a confirmed import replaces the current draft and receives a fresh identity, leaving saved library entries unchanged. File schema/version details are in [DESIGN_FILES.md](DESIGN_FILES.md). STL contains geometry rather than editable parameters.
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

The configured release output is `src-tauri/target/release/bundle/nsis/`. Tauri is configured to include the [WebView2 offline installer](https://v2.tauri.app/distribute/windows-installer/#offline-installer), downloaded during packaging. An installer has not been built or tested here. No updater or external network plugin is configured. `Cargo.lock` has not been generated because Cargo is unavailable, so native dependency resolution still needs to be locked during the first native build.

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

Nginx is configured for `application/wasm`, real 404s for missing assets, immutable caching for fingerprinted assets, app-shell/service-worker revalidation, CSP and common security headers. Container CI now checks these against a running Compose service and runs browser tests against Nginx; those jobs have not been executed in this workspace. For access from other machines, configure the port binding and put the container behind an HTTPS reverse proxy so browser offline caching remains available.

## Verification and implementation

```sh
npm run test
npm run build
npx playwright install chromium
npm run test:e2e
npm run fixtures:stl
npm run verify:stl
```

On Windows the browser tests use installed Microsoft Edge by default. Elsewhere they use Playwright Chromium. Set `PLAYWRIGHT_CHANNEL` to select another installed browser channel.

The geometry engine creates the hollow body with Manifold boolean operations in a dedicated worker. Rounded and polygonal outlines, font contours, raised text and engraving are all included before tessellation. Manifold's topological merge map is preserved in the indexed mesh. The viewport and STL exporter consume that same mesh, so the preview is not a decorative replacement for printable geometry.

Implementation was checked incrementally: the rectangular hollow body and binary STL export first, then alternate outlines and printable text, then the UI, persistence, offline assets and deployment scaffolds. Automated tests cover analytical rectangular volume and dimensions, manifold edge incidence and winding, positive signed volume, open cavities and floor thickness, all outlines, text and holes, invalid inputs, binary STL layout and bounds, and local storage validation. Browser tests exercise the real WASM worker, editing, export, persistence, invalid input and offline reload.

The audit rerun passed **58 unit tests, 12 browser tests and the production TypeScript/Vite build**, plus independent checks of 10 saved STL fixtures. The geometry suite includes more than 1,500 sampled STL reconstruction cases; it is not exhaustive over all parameter combinations. This workspace does not have Rust/Cargo, the MSVC toolchain or Docker. Windows binaries, installers, native file saves and containers remain untested, as do Bambu Studio and physical printing. `.github/workflows/verify.yml` configures web/browser checks, fixture generation, a Windows NSIS build and real Compose/browser checks; configured jobs are not evidence that they have passed.

Key source locations:

- `src/geometry/`: Manifold construction, outline offsets, text contours and STL encoding.
- `src/geometry.worker.ts` and `src/hooks/`: background CAD generation and UI handoff.
- `src/components/Viewport.tsx`: Three.js rendering and orbit controls.
- `src/storage.ts`: versioned parameter persistence and validation.
- `src/export.ts`: shared web/native STL save flow.
- `vite.config.ts`: production offline asset generation.
- `src-tauri/`: native shell, narrow capabilities and Windows installer configuration.
- `Dockerfile`, `nginx.conf`, `compose.yaml`: static web deployment.
