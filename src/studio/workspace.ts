import { DESIGN_FILE_MAX_BYTES } from '../designs/file';
import type { Draft, EditableDesign, StoredDesign } from '../designs/types';
import type { StudioModule } from './types';

// Modules differ in their parameter type; each entry carries its own module.
export type AnyStudioModule = StudioModule<any>;

/** A request to show another design type, keeping the current one as its draft. */
export interface StudioArrival {
  draft: Draft<unknown>;
  toast: string;
}

/** Cross-design-type services supplied by the application shell. */
export interface StudioWorkspace {
  modules: readonly AnyStudioModule[];
  /** The latest draft of a design type: this session's memory first, then storage. */
  draftFor(generatorId: string): Draft<unknown> | null;
  /** Keep `current` as the active type's draft and show `generatorId`, optionally replacing its draft. */
  open(current: Draft<unknown>, generatorId: string, arrival?: StudioArrival): void;
}

/** Libraries stay separate; `key` is unique even when two libraries share an ID. */
export interface LibraryEntry {
  key: string;
  module: AnyStudioModule;
  design: StoredDesign<unknown>;
}

export function loadLibrary(modules: readonly AnyStudioModule[]): LibraryEntry[] {
  return modules
    .flatMap((module) => module.storage.loadDesigns().map((design: StoredDesign<unknown>) => ({ key: `${module.generator.id}:${design.id}`, module, design })))
    .sort((a, b) => b.design.updatedAt.localeCompare(a.design.updatedAt));
}

const canonical = (value: unknown): unknown => Array.isArray(value)
  ? value.map(canonical)
  : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical((value as Record<string, unknown>)[key])]))
    : value;

/** Exact JSON equality, independent of property order. */
export const sameValue = (a: unknown, b: unknown) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

/** Whether replacing this draft would lose work: it differs from its saved
 * library record or, when it has none, from the design type's defaults. */
export function hasUnsavedWork<P extends object>(module: StudioModule<P>, draft: Draft<P> | null | undefined, saved: readonly StoredDesign<P>[]): boolean {
  if (!draft) return false;
  const record = draft.id ? saved.find(({ id }) => id === draft.id) : undefined;
  if (record) return record.name !== (draft.name.trim().slice(0, 80) || module.untitledName) || !sameValue(record.parameters, draft.parameters);
  return !sameValue(draft.parameters, module.generator.createDefaultParameters());
}

/** Choose the design type from the file's `format`, then apply that type's strict codec unchanged. */
export function decodeDesignFile(modules: readonly AnyStudioModule[], contents: string): { module: AnyStudioModule; design: EditableDesign<unknown>; source?: string } {
  if (typeof contents !== 'string') throw new Error('The design file must contain JSON text.');
  if (new TextEncoder().encode(contents).byteLength > DESIGN_FILE_MAX_BYTES) throw new Error('The design file exceeds the 64 KiB size limit.');
  let parsed: unknown;
  try { parsed = JSON.parse(contents.charCodeAt(0) === 0xfeff ? contents.slice(1) : contents); }
  catch { throw new Error('The design file contains invalid JSON.'); }
  const format = parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Object.hasOwn(parsed, 'format') ? (parsed as { format: unknown }).format : undefined;
  const module = modules.find((candidate) => candidate.files.format === format || (typeof format === 'string' && candidate.files.accepts?.includes(format)));
  if (module) return { module, design: module.files.decode(contents), source: typeof format === 'string' ? module.files.sourceLabel?.(format) : undefined };
  if (typeof format === 'string' && format.startsWith('formbox-')) throw new Error('This file comes from a different version of Script’s Boxes and cannot be opened here.');
  throw new Error('This file is not a Script’s Boxes design. Choose a .formbox.json file exported from Script’s Boxes.');
}
