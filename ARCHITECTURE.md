# Generator architecture

The application implements two generators: `storage-box` and `storage-organiser`, selected with the studio's Design type menu. Each owns its controls, validation, CAD construction and persistence namespace while reusing the studio, worker, viewport and exports. Existing box CAD algorithms, defaults and v1 files remain unchanged. [ORGANISERS.md](ORGANISERS.md) describes Basic mode and the wall model for future Advanced editing.

## Module boundaries

| Location | Responsibility |
| --- | --- |
| `src/generators/types.ts` | Pure generator descriptor contract, headless geometry contract and typed `defineGenerator` adapter |
| `src/generators/index.ts` | Headless registry and dispatch by generator ID |
| `src/generators/storage-box/parameters.ts` | Storage box parameter types, defaults and pure `storageBoxDescriptor` |
| `src/generators/storage-box/schema.ts` | Box file-input and stored-record parameter parsers |
| `src/generators/storage-box/generate.ts`, `outline.ts` | Box-specific outline, CAD construction and validation |
| `src/generators/storage-box/definition.ts` | Headless `storage-box` definition |
| `src/generators/storage-box/persistence.ts` | Box storage namespace and JSON file codec |
| `src/generators/storage-box/StorageBoxEditor.tsx`, `studio.tsx` | Box controls and React studio composition |
| `src/generators/name-organiser/` | Personalised name caddies: parameters, strict schema (plaque fields optional), persistence, derived tray (`toTray`/`withLayout`), validation and build-plate warnings, plate outline (`plate-outline.ts`), one-piece plate (`plate.ts`), square or rounded box with clipped dividers and cloud rims (`box.ts`), two-part CAD for plaques and block letters, editor and studio adapter reusing the organiser layout and 3D divider editing |
| `src/fonts/`, `src/geometry/name-text.ts` | Bundled OFL display fonts (typeface JSON, `npm run fonts:convert`) and per-character name rendering |
| `src/generators/storage-organiser/` | Rectangular tray/grid parameters, resolved wall model, CAD, 2D layout, 3D editing adapter, controls and separate storage/file adapters |
| `src/studio/workspace.ts` | Cross-type services: combined library listing, unsaved-work check, file-format detection and the App workspace contract |
| `src/studio/history.ts` | Bounded, opt-in parameter history with grouped edits; geometry and camera state are excluded |
| `src/studio/DesignStudio.tsx`, `types.ts` | Shared typed editor lifecycle, library, import review, export and presentation slots |
| `src/designs/` | Parameter-independent design types, local storage, file envelope and schema helpers |
| `src/geometry/` | Manifold initialization, generic mesh extraction, convex polygon helpers, worker protocol, text utilities and binary STL encoding |
| `src/geometry.worker.ts`, `src/hooks/useGeometry.ts` | Generator-aware background requests and stale-response handling |
| `src/components/Viewport.tsx` | Generic `GeometryMesh` rendering and interaction |

The headless registry imports generator definitions, never React adapters, file dialogs or browser storage services. A definition may import its parameter schema and geometry code. It must remain usable in the worker and Node geometry tests without `window`, `document` or `localStorage`.

React code uses the pure `GeneratorDescriptor<P>` containing only `id` and `createDefaultParameters()`. The box React adapter imports `storageBoxDescriptor` from `parameters.ts`; it must not import `definition.ts` or the headless registry. This keeps CAD construction and Manifold loading out of the UI dependency graph. Types can be imported with `import type` without creating a runtime dependency.

`DesignStudio` starts a fresh internal session when the generator ID changes, disposing the old worker and viewport. Switching waits for valid current geometry, flushes the draft to its module's storage, and retains a typed in-memory snapshot in App even if storage cannot be written. The destination restores its own identity and draft, unless the switch carries an arrival (an opened library design, imported file or new design), which replaces the destination's draft after the user confirms any loss. History and editor validity start fresh; ordinary library loads keep the box's active tab while resetting raw field inputs. Parameters are plain JSON data and editors update them immutably; each schema parser reconstructs trusted values.

```mermaid
flowchart LR
    App[React application] --> Studio[DesignStudio of P]
    Adapter[Generator studio adapter] --> Studio
    Studio --> Services[Typed storage and file services]
    Studio --> Worker[Shared geometry worker]
    Worker --> Registry[Headless generator registry]
    Registry --> Definition[Generator definition and parameter parser]
    Definition --> CAD[Generator CAD construction]
    CAD --> Mesh[GeometryMesh]
    Mesh --> Viewport[Shared Three.js viewport]
    Mesh --> STL[Shared binary STL exporter]
```

## Headless geometry contract

`GeometryGenerator` exposes an ID and `generate(module, parameters: unknown): GeometryMesh`. The headless definition combines that contract with `GeneratorDescriptor<P>`. `defineGenerator<P extends object>` accepts the generator's ID, default-parameter factory, schema parser and typed CAD builder. Its adapter parses unknown worker inputs before calling the builder. The box definition composes its pure descriptor with its strict parser and CAD builder.

The worker request is `{ id, generator, parameters }`. Unsupported generator IDs are rejected before Manifold initialization; there is no fallback to another generator. The shared response remains either `{ id, mesh }` or `{ id, error }`. The mesh contains indexed Float32 positions, Uint32 indices, volume, surface area, triangle count and bounds. Coordinates are in millimetres with Z up. A part may also carry `previewPieces` (coloured runs of preview triangles), so one exported part, such as a plaque plate and its letters, previews in several colours. A multi-part design (Name Organiser) also sets `parts`: each part has an ID, a label, a filename suffix, its own export mesh in print orientation and the number of preview triangles it contributes. `composeParts()` builds the assembled preview from the parts; the worker transfers every part buffer, the viewport tints each part and the export panel shows one STL button per part. Meshes without `parts` are unchanged.

Manifold solid construction belongs to the generator. `extractMesh()` preserves topological merges and validates representability at Float32 precision. Binary STL encoding and the viewport both consume that same mesh. The caller of `extractMesh()` retains responsibility for deleting its Manifold objects.

The shared `convex.ts` helpers operate on counter-clockwise convex polygons. They are reusable independently of box parameters; concave outlines require the CAD kernel's cross-section operations rather than these half-plane tests.

## Typed design services

Shared types in `src/designs/types.ts` are parameterized by the generator's parameter type:

```ts
interface EditableDesign<P> {
  name: string;
  parameters: P;
}

interface StoredDesign<P> extends EditableDesign<P> {
  id: string;
  updatedAt: string;
}

interface Draft<P> extends EditableDesign<P> {
  id?: string | null;
}
```

`createDesignStorage<P>()` takes:

```ts
{
  libraryKey: string;
  draftKey: string;
  parseParameters(value: unknown): P | null;
  untitledName: string;
}
```

It returns `loadDesigns()`, `saveDesign(design)`, `deleteDesign(id)`, `loadDraft()` and `saveDraft(draft)`. Construction does not access local storage. Reads and writes occur only when these methods are called. The generator owns the keys and stored-parameter parser; generic storage knows no box fields. Methods do not depend on `this`, so they can also be exposed through compatibility exports.

`createDesignFileCodec<P>()` takes:

```ts
{
  format: string;
  parseParameters(value: unknown): P;
  invalidFormatMessage?: string;
}
```

It returns `encode(design): string` and `decode(contents): EditableDesign<P>`. The codec owns the exact envelope, single-line name validation, UTF-8 BOM handling, 64 KiB input limit, version and units checks. The generator parser validates and reconstructs its own parameters. Helpers in `src/designs/validation.ts` support exact plain records, single-line strings, finite numbers and enums. Codec operations do not read or write storage and do not generate CAD geometry.

## Existing data compatibility

`storageBoxStorage` keeps the existing `formbox.designs.v1` and `formbox.draft.v1` keys. Library data remains `{ version: 1, designs: [...] }`; draft data remains `{ version: 1, name, parameters, id? }`. Existing IDs, optional/null draft identity, names and timestamps retain their behavior. Saving updates the selected ID; loading deduplicates IDs and orders valid records by update time. Unreadable or unsupported-version library envelopes remain protected against save/delete overwrites, and write failures still reach the caller.

The box's stored-record parser retains the existing permissive read policy. Its file-input parser remains strict, rejecting extra fields, missing fields, wrong types, unsafe object properties and invalid enum values. These parsers serve different boundaries; they are not interchangeable. Geometry constraints and font fit are still checked by CAD generation after schema decoding. This refactor does not add a storage migration or change the existing draft recovery policy.

`storageBoxFiles` keeps the exact version 1 format:

```ts
{
  format: 'formbox-design',
  version: 1,
  units: 'mm',
  design: { name, parameters }
}
```

No `generatorId`, library ID, timestamp or mesh field is added to existing files. Unsupported formats, versions or units are rejected. Import chooses the codec from the file's `format` (`decodeDesignFile` in `src/studio/workspace.ts`) and the review names the detected design type before switching to it; each codec's strict validation is unchanged. See `DESIGN_FILES.md` for the public file schema and import-review behavior.

Existing imports from `src/storage.ts`, `src/design-file.ts`, `src/types.ts` and the old box geometry entry points remain compatibility adapters. New shared code should import parameter-independent contracts directly, while box code should import its own module's parameters.

## Unified container model (headless foundation)

`src/generators/container/` is the foundation for one designer covering boxes and organisers. It is not yet used by the studio, worker, storage or file import/export; the two existing generators, their editors, libraries and formats are unchanged.

- `parameters.ts` defines `ContainerParameters` with Width = X (left to right), Depth = Y (front to back) and Height = Z: shape (outline, corner radius, polygon sides), exterior size, wall/floor thickness, optional per-side heights, optional `GridCompartments`, one floor label, and `origin`, the proven builder a design came from. Future layouts (partial walls, per-wall heights) add another compartment `kind`; future label placements, wall profiles and lids are separate additions rather than changes to these fields.
- `convert.ts` provides `fromBox`, `fromOrganiser`, `toBox` and `toOrganiser`. Organiser `length`/`width` map to `width`/`depth`; wall positions keep their X/Y axes. Values and optional-field presence are copied exactly. A `to…` conversion succeeds only when converting its result back reproduces the design exactly; otherwise it throws `ContainerConversionError` naming every field that would be lost. Its `geometryOnly` option ignores settings that cannot change the solid (corner radius on a rectangle, label style without visible text, divider settings of a 1 × 1 layout) and is used only to choose a builder, never to write files.
- `builders.ts` selects a builder: the design's original builder first, so existing and ambiguous designs (an empty rectangular tray fits both) keep identical STL bytes, then the other proven builder when it represents the same solid. Combinations neither can build exactly (for example rounded or polygon compartments, or a labelled organiser) return `builder: null` for the composed builder planned later. `generateContainer` builds through the unchanged legacy generators and their validation.

`tests/container.test.ts` round-trips every fixture and 1,000 seeded random designs per generator, compares JSON output and stored-record parsing, checks rejections and builder choice, and confirms all 21 STL fixtures and random samples build byte-identically through the container path.

## Adding a generator later

1. Add an independent folder under `src/generators/` with its parameter type/defaults, pure descriptor, schemas, CAD builder and a headless definition created with `defineGenerator`. Reuse the shared Manifold, mesh and STL utilities.
2. Give its persistence adapter distinct library/draft keys and an appropriate file-format identifier using the shared factories. Keep the existing box namespace and v1 codec unchanged. Its library appears in the combined My designs list automatically once its studio module is in App's module list; storage stays separate and no migration is implied.
3. Add the headless definition to `src/generators/index.ts`. Keep this registry free of UI imports and browser storage/runtime side effects.
4. Supply a typed `StudioModule<P>` in a separate React adapter: controls, validation presentation, thumbnails, measurements, import summary rows, help and viewport copy, together with its pure descriptor, storage and codec. Import the descriptor from the parameter module, never from the headless definition or registry. Compose it through `DesignStudio<P>`. The application entry point must deliberately mount the new adapter; headless registration alone does not create navigation or a selector.
5. Add real CAD geometry/export tests, generator-schema tests, namespace/file compatibility checks and browser coverage for its controls and lifecycle.

`tests/design-services.test.ts` uses a small unrelated parameter shape only inside tests to verify service isolation. It is not a product generator. Literal pre-refactor library and JSON fixtures check compatibility; existing geometry and design-file tests retain real Manifold/STL round trips, and generator-dispatch tests compare exports with the saved STL fixtures.
