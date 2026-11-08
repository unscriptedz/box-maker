import { createDesignStorage, type DesignStorage } from '../../designs/storage';
import type { Draft, StoredDesign } from '../../designs/types';
import { nameOrganiserStorage } from '../name-organiser/persistence';
import { storageBoxStorage } from '../storage-box/persistence';
import { storageOrganiserStorage } from '../storage-organiser/persistence';
import { fromNameOrganiser, fromOrganiser, fromStorageBox } from './convert';
import type { Box } from './model';
import { parseStoredBox } from './schema';

export const BOX_KEYS = { library: 'formbox.boxes.v1', draft: 'formbox.box-draft.v1', hidden: 'formbox.boxes.hidden.v1' } as const;

/** Keys of the three old design types. Read only: never written, rewritten or removed. */
export const OLD_KEYS: readonly string[] = [
  'formbox.designs.v1', 'formbox.draft.v1',
  'formbox.organisers.v1', 'formbox.organiser-draft.v1',
  'formbox.name-organisers.v1', 'formbox.name-organiser-draft.v1',
  'formbox.active-generator.v1',
];
const ACTIVE_GENERATOR_KEY = 'formbox.active-generator.v1';

export interface OldLibrary {
  prefix: 'storage-box' | 'storage-organiser' | 'name-organiser';
  // The old libraries have different parameter types; toBox converts each one.
  storage: DesignStorage<any>;
  toBox(parameters: any): Box;
}

const UNREADABLE_HIDDEN = 'The list of removed designs is unreadable or uses another version. It has been preserved.';

/** New designs live under BOX_KEYS; old designs are shown (converted, with prefixed IDs) but only ever read. */
export function createBoxLibrary(old: readonly OldLibrary[]): DesignStorage<Box> {
  const own = createDesignStorage<Box>({ libraryKey: BOX_KEYS.library, draftKey: BOX_KEYS.draft, parseParameters: parseStoredBox, untitledName: 'Untitled box' });
  const oldFor = (id: string) => old.find(({ prefix }) => id.startsWith(`${prefix}:`));

  /** The hidden IDs, or null when the key holds something this version cannot read. */
  function readHidden(): string[] | null {
    let raw: string | null;
    try { raw = localStorage.getItem(BOX_KEYS.hidden); } catch { return []; }
    if (raw === null) return [];
    try {
      const value = JSON.parse(raw) as { version?: unknown; ids?: unknown } | null;
      if (value?.version === 1 && Array.isArray(value.ids)) return value.ids.filter((id): id is string => typeof id === 'string');
    } catch { /* Keep the original bytes available for recovery. */ }
    return null;
  }

  function convert<P>(library: OldLibrary, design: { parameters: P }): Box | null {
    try { return parseStoredBox(library.toBox(design.parameters)); } catch { return null; }
  }

  function loadDesigns(): StoredDesign<Box>[] {
    const designs = own.loadDesigns();
    const hidden = new Set(readHidden() ?? []);
    const shown = new Set(designs.map(({ id }) => id));
    for (const library of old) {
      let stored: StoredDesign<unknown>[];
      try { stored = library.storage.loadDesigns(); } catch { continue; }
      for (const design of stored) {
        const id = `${library.prefix}:${design.id}`;
        if (hidden.has(id) || shown.has(id)) continue;
        const parameters = convert(library, design);
        if (parameters === null) continue;
        shown.add(id);
        designs.push({ id, name: design.name, parameters, updatedAt: design.updatedAt });
      }
    }
    return designs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  function deleteDesign(id: string): void {
    const hidden = oldFor(id) ? readHidden() : [];
    // Check before changing anything, so a failed delete leaves the list as it was.
    if (hidden === null) throw new Error(UNREADABLE_HIDDEN);
    if (own.loadDesigns().some((design) => design.id === id)) own.deleteDesign(id);
    if (oldFor(id) && !hidden.includes(id)) localStorage.setItem(BOX_KEYS.hidden, JSON.stringify({ version: 1, ids: [...hidden, id] }));
  }

  function loadOldDraft(): Draft<Box> | null {
    let active: string | null = null;
    try { active = localStorage.getItem(ACTIVE_GENERATOR_KEY); } catch { /* Fall back to Storage Box. */ }
    const library = old.find(({ prefix }) => prefix === active) ?? old.find(({ prefix }) => prefix === 'storage-box');
    if (!library) return null;
    let draft: Draft<unknown> | null;
    try { draft = library.storage.loadDraft(); } catch { return null; }
    if (!draft) return null;
    const parameters = convert(library, draft);
    if (parameters === null) return null;
    return { name: draft.name, parameters, ...(draft.id !== undefined ? { id: draft.id === null ? null : `${library.prefix}:${draft.id}` } : {}) };
  }

  return {
    loadDesigns,
    saveDesign: own.saveDesign,
    deleteDesign,
    loadDraft: () => own.loadDraft() ?? loadOldDraft(),
    saveDraft: own.saveDraft,
  };
}

export const boxLibrary: DesignStorage<Box> = createBoxLibrary([
  { prefix: 'storage-box', storage: storageBoxStorage, toBox: fromStorageBox },
  { prefix: 'storage-organiser', storage: storageOrganiserStorage, toBox: fromOrganiser },
  { prefix: 'name-organiser', storage: nameOrganiserStorage, toBox: fromNameOrganiser },
]);
