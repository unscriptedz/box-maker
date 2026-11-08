# Architecture

Script's Boxes has one design type, the **box maker** (`src/generators/box/`), shown as four steps: Size, Compartments, Front and Download. A design is one `Box`. The box maker builds it with the proven CAD builders of the three earlier design types (Storage Box, Storage Organiser and Name Organiser), plus one new builder for rounded boxes with compartments, so every earlier design keeps its exact STL bytes. Those earlier types remain only as headless geometry generators and version 1 file codecs; they have no editors any more.

## Module boundaries

| Location | Responsibility |
| --- | --- |
| `src/generators/box/model.ts` | The `Box` model, its builder choice (`boxBuilder`) and derived sizes; UI-safe (no geometry or WASM imports) |
| `src/generators/box/spaces.ts` | The compartment tree: split, move, remove, equalise and resize spaces; plan walls; the 40-space editing limit; conversion to and from grids |
| `src/generators/box/schema.ts`, `parameters.ts` | Strict file and stored-record parsers; the default box (180 × 120 × 35 mm, 2 × 3 spaces) |
| `src/generators/box/convert.ts` | Conversions from (and, for the builders, to) storage box, organiser and name organiser parameters |
| `src/generators/box/generate.ts`, `rounded-tray.ts`, `definition.ts` | The CAD dispatcher: combination rules, validation and the builder for each box; the rounded box with compartments; the headless `box` definition |
| `src/generators/box/front.ts` | The Front step's defaults and fields, wrapping the name organiser |
| `src/generators/box/library.ts` | One My designs library over the three earlier libraries (read only) and the box's own keys |
| `src/generators/box/file.ts` | The `formbox-box` version 2 file codec, which also opens the three version 1 formats |
| `src/generators/box/steps.ts`, `BoxEditor.tsx`, `SizePanel.tsx`, `CompartmentsPanel.tsx`, `FrontPanel.tsx`, `DownloadPanel.tsx`, `SpacePlan.tsx`, `viewport-editing.ts`, `studio.tsx` | The steps, their panels, the top-down plan, edge handles and millimetre labels in the 3D view, and the studio module |
| `src/generators/storage-box/`, `storage-organiser/`, `name-organiser/` | Headless builders, validation, schemas and version 1 codecs the box maker calls; their geometry files are unchanged |
| `src/fonts/`, `src/geometry/name-text.ts` | Bundled OFL display fonts and per-character name rendering |
| `src/generators/types.ts`, `index.ts` | Generator descriptor and headless contract; worker-safe registry and dispatch by generator ID |
| `src/studio/DesignStudio.tsx`, `types.ts`, `steps.ts` | The shared studio: steps with Back and Next, history, library, import review, Copy link and export |
| `src/studio/workspace.ts`, `history.ts`, `share-link.ts`, `print-info.ts`, `ExportPanel.tsx` | Library listing and file detection; bounded Undo/Redo; `#design=` links; printer beds and filament grams; the export panel |
| `src/designs/` | Parameter-independent design types, local storage, file envelope and validation helpers |
| `src/geometry/` | Manifold initialization, mesh extraction and part composition, convex polygon helpers, worker protocol, text utilities and binary STL encoding |
| `src/geometry.worker.ts`, `src/hooks/useGeometry.ts` | Background generation requests and stale-response handling |
| `src/components/Viewport.tsx`, `viewport-rendering.ts` | Three.js rendering in neutral greys, orbit controls and on-demand frames |
| `src/styles/tokens.css`, `studio.css` | Black-and-white colour tokens with a dark variant, and the studio's styles ([DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)) |

The headless registry imports generator definitions, never React adapters, file dialogs or browser storage. A definition may import its parameter schema and geometry code; it must work in the worker and in Node geometry tests without `window`, `document` or `localStorage`. React code imports the pure descriptor (`id` and `createDefaultParameters()`) and UI-safe modules such as `model.ts`, never `definition.ts` or the registry, so Manifold stays out of the UI bundle.

```mermaid
flowchart LR
    App[React application] --> Studio[DesignStudio of Box]
    Steps[Box steps and panels] --> Studio
    Studio --> Services[Library, files and links]
    Studio --> Worker[Geometry worker]
    Worker --> Box[box generator]
    Box --> Builders[Storage box, tray, rounded tray or name organiser builder]
    Builders --> Mesh[GeometryMesh]
    Mesh --> Viewport[Three.js viewport]
    Mesh --> STL[Binary STL exporter]
```

## The Box model

Width is X (left to right), depth is Y (front to back) and height is Z, all outside sizes in millimetres with the outside bottom at Z = 0. A `Box` holds `origin`, `shape` (outline, corner radius, polygon sides), the sizes, wall and floor thickness, optional `sideHeights`, the `spaces` tree, `dividers` (thickness, height above the inside floor, optional `heightMode`), the floor `label` and the `front` (`none`, or a block-letter or plaque name front with the name organiser's settings). [DESIGN_FILES.md](DESIGN_FILES.md) lists every field.

**Spaces** form a binary tree. A split puts one wall across its region, `at` mm along `axis` from the region's start edge (`x`: a wall of constant X, running front to back). Region edges are the inside faces of the outer walls or the centrelines of the walls around them. Walls stay at least 0.6 mm clear apart. In the plan, walls on one line are one wall even when the tree stores several splits. Moving a wall keeps every other wall at its absolute position (nested `at` values are re-based); removing a wall joins its two sides, and when both sides hold walls the side with more spaces keeps them, stretched across the joined space. Splitting stops at 40 spaces; older organisers with up to 400 spaces still open and print, and can have walls moved and removed but not added.

**Builders.** `boxBuilder` picks the CAD builder:

| Builder | Used for |
| --- | --- |
| Name organiser | any box with a front |
| Storage box | one space, no side heights, and a rounded or polygon outline, a floor label, or `origin: "storage-box"` |
| Tray (organiser) | other square-cornered boxes, with walls or different side heights |
| Rounded tray | rounded boxes with compartments (walls clipped to the corners) |

`origin` only resolves ambiguous solids: an open rectangular box fits both the storage box and tray builders, so a design keeps the builder it came from and its STL bytes. Combinations no builder can make (a floor label with walls, a front or side heights; side heights on a rounded box or with a front; walls or a front on a polygon; block letters on rounded corners; a front without grid walls) are reported with a clear message before CAD runs. A front needs walls that run the whole width or depth, because the name organiser builds grids (up to 20 rows and columns).

**Fronts.** With a front, the width follows the name (`lengthMode: "fit"`) and the height matches the letters or plate (`trayHeightMode: "plate"`); typing or dragging a size switches just that one to custom. When the fitted width changes, the walls rescale and the layout stays a grid. Undo restores everything.

## Steps and the studio

`StudioModule.steps` lists the steps in order. Each step names its view (the 3D model, or the top-down plan in its place), whether it shows the export panel, and why it is unavailable for a design (polygon boxes skip Compartments and Front). Every step's panel stays mounted while hidden, so unfinished entries and their errors survive moving between steps; the export gate counts invalid fields on every step. **Back** and **Next** move one step; the step bar jumps to any available step.

History is opt-in (`history: true`): up to 100 grouped edits of the parameters, not of the camera, name or library. Typing until Enter or blur, one slider drag, one plan or 3D drag, or holding a nudge button is one edit.

## Headless geometry contract

`GeometryGenerator` exposes an ID and `generate(module, parameters: unknown): GeometryMesh`. `defineGenerator<P>` combines the ID, default-parameter factory, schema parser and typed CAD builder; its adapter parses unknown worker input before building. The worker request is `{ id, generator, parameters }`; unknown generator IDs are rejected before Manifold loads, with no fallback. The response is `{ id, mesh }` or `{ id, error }`.

A mesh holds indexed Float32 positions, Uint32 indices, volume, surface area, triangle count and bounds, in millimetres with Z up. A multi-part design (a box with a front) also sets `parts`: each part has an ID, label, filename suffix, its own export mesh in print orientation and the number of preview triangles it contributes, optionally split into `previewPieces` (a plaque plate and its letters are one part but two pieces). `composeParts()` builds the assembled preview. The viewport paints each preview run, in order, with the next of three neutral greys (`NEUTRAL_PALETTE`), so the box, plate and letters stay distinct without suggesting filament colours; colours recorded by generators are ignored. The Download step lists one STL per part.

Manifold solid construction belongs to the builder. `extractMesh()` preserves topological merges and validates representability at Float32 precision; the caller deletes its Manifold objects. Binary STL encoding and the viewport consume the same mesh. The STL header text `FORMBOX binary STL | coordinates in millimetres | Z up` is part of every fixture's bytes and never changes.

## Typed design services

Shared types in `src/designs/types.ts` are parameterized by the parameter type: `EditableDesign<P>` (`name`, `parameters`), `StoredDesign<P>` (adds `id`, `updatedAt`) and `Draft<P>` (adds an optional `id`). `createDesignStorage<P>({ libraryKey, draftKey, parseParameters, untitledName })` returns `loadDesigns()`, `saveDesign()`, `deleteDesign()`, `loadDraft()` and `saveDraft()`; it touches local storage only when a method is called. Library data is `{ version: 1, designs: [...] }`; unreadable or unsupported envelopes are protected against overwrite, and write failures reach the caller.

**One library over the earlier ones.** `createBoxLibrary` stores boxes under `formbox.boxes.v1` and `formbox.box-draft.v1`, and lists the earlier libraries (`formbox.designs.v1`, `formbox.organisers.v1`, `formbox.name-organisers.v1`) converted to boxes with IDs `storage-box:<id>`, `storage-organiser:<id>` and `name-organiser:<id>`. The seven earlier keys are only ever read. Saving an opened earlier design stores it under the new key with the same ID, which hides the earlier copy; deleting an earlier entry records its ID in `formbox.boxes.hidden.v1`. Without a box draft, the draft of the last active earlier type (`formbox.active-generator.v1`) opens, converted. The chosen printer is kept in `formbox.printer.v1`.

**Files and links.** `boxFiles` writes `formbox-box` version 2 and decodes it strictly; the three version 1 formats are decoded by their own unchanged codecs and converted, and `sourceLabel` names the source in the import review. `decodeDesignFile` in `src/studio/workspace.ts` matches a file's `format` against the module's format and `accepts`. Every import, including a `#design=` link (`share-link.ts`), goes through the 64 KiB limit, the strict schema, a CAD preflight in a separate worker and the import review. Codecs never touch storage or generate geometry themselves.

## Adding a step later

1. Add the step to `BOX_STEPS` in `steps.ts`, with its view, whether it exports, and when it is unavailable.
2. Add its panel to `BoxEditor.tsx`, using `PrecisionControl` and More settings like the other steps, and report each field's validity under its own key so the export gate and the step's error message find it.
3. Add any new `Box` field as optional in `model.ts`, `schema.ts` (the optional-key list, without a version bump) and the builders, keeping existing designs' STL bytes unchanged.
4. Cover it with schema tests, real CAD/STL tests and a browser spec for the step.
