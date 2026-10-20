import type { DesignStorage, Draft, StoredDesign } from './types';

export type { DesignStorage } from './types';

export interface DesignStorageOptions<P> {
  libraryKey: string;
  draftKey: string;
  parseParameters(value: unknown): P | null;
  untitledName: string;
}

/** Each generator owns its storage namespace and stored-parameter schema. */
export function createDesignStorage<P>({ libraryKey, draftKey, parseParameters, untitledName }: DesignStorageOptions<P>): DesignStorage<P> {
  // Resolve localStorage lazily: construction and imports do not touch user data.
  function read(key: string): unknown {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) as unknown : null;
    } catch { return null; }
  }

  function assertLibraryWritable(): void {
    const raw = localStorage.getItem(libraryKey);
    if (raw === null) return;
    try {
      const value = JSON.parse(raw) as { version?: unknown; designs?: unknown } | null;
      if (value?.version === 1 && Array.isArray(value.designs)) return;
    } catch { /* Keep the original bytes available for recovery. */ }
    throw new Error('The existing local design library is unreadable or uses another version. It has been preserved.');
  }

  function loadDesigns(): StoredDesign<P>[] {
    const raw = read(libraryKey) as { version?: unknown; designs?: unknown } | null;
    if (raw?.version !== 1 || !Array.isArray(raw.designs)) return [];
    const seen = new Set<string>();
    return raw.designs.flatMap((value: unknown): StoredDesign<P>[] => {
      if (!value || typeof value !== 'object') return [];
      const data = value as Record<string, unknown>;
      const parameters = parseParameters(data.parameters);
      if (parameters === null || typeof data.id !== 'string' || !data.id || seen.has(data.id) || typeof data.name !== 'string' || typeof data.updatedAt !== 'string' || !Number.isFinite(Date.parse(data.updatedAt))) return [];
      seen.add(data.id);
      return [{ id: data.id, name: data.name.slice(0, 80), parameters, updatedAt: data.updatedAt }];
    }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  function saveDesign(design: StoredDesign<P>): void {
    assertLibraryWritable();
    if (parseParameters(design.parameters) === null || !design.id || !Number.isFinite(Date.parse(design.updatedAt))) throw new Error('This design cannot be saved. Check its parameters.');
    const designs = loadDesigns().filter(({ id }) => id !== design.id);
    designs.unshift({ ...design, name: design.name.trim().slice(0, 80) || untitledName });
    localStorage.setItem(libraryKey, JSON.stringify({ version: 1, designs }));
  }

  function deleteDesign(id: string): void {
    assertLibraryWritable();
    localStorage.setItem(libraryKey, JSON.stringify({ version: 1, designs: loadDesigns().filter((design) => design.id !== id) }));
  }

  function loadDraft(): Draft<P> | null {
    const raw = read(draftKey) as { version?: unknown; name?: unknown; parameters?: unknown; id?: unknown } | null;
    if (raw?.version !== 1 || typeof raw.name !== 'string') return null;
    const parameters = parseParameters(raw.parameters);
    return parameters !== null ? { name: raw.name.slice(0, 80), parameters, ...(typeof raw.id === 'string' || raw.id === null ? { id: raw.id } : {}) } : null;
  }

  function saveDraft(draft: Draft<P>): void {
    if (parseParameters(draft.parameters) === null) return;
    localStorage.setItem(draftKey, JSON.stringify({ version: 1, name: draft.name.slice(0, 80), parameters: draft.parameters, ...(draft.id !== undefined ? { id: draft.id } : {}) }));
  }

  return { loadDesigns, saveDesign, deleteDesign, loadDraft, saveDraft };
}
