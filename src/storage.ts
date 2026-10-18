import { DEFAULT_PARAMETERS, type BoxParameters, type SavedDesign } from './types';

const DESIGNS_KEY = 'formbox.designs.v1';
const DRAFT_KEY = 'formbox.draft.v1';
type Draft = { name: string; parameters: BoxParameters; id?: string | null };
const numericKeys = ['width', 'depth', 'height', 'wallThickness', 'floorThickness', 'cornerRadius', 'polygonSides', 'labelSize', 'labelDepth'] as const;

function parseParameters(value: unknown): BoxParameters | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Record<string, unknown>;
  if (!['rectangle', 'rounded', 'polygon'].includes(String(data.outline)) || !['raised', 'engraved'].includes(String(data.labelMode))) return null;
  if (typeof data.label !== 'string' || data.label.length > 64) return null;
  for (const key of numericKeys) if (typeof data[key] !== 'number' || !Number.isFinite(data[key])) return null;
  // Reconstruct a trusted, plain schema rather than retaining arbitrary stored fields.
  const parameters = { ...DEFAULT_PARAMETERS, outline: data.outline, labelMode: data.labelMode, label: data.label } as BoxParameters;
  for (const key of numericKeys) parameters[key] = data[key] as number;
  return parameters;
}

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as unknown : null;
  } catch { return null; }
}

function assertLibraryWritable(): void {
  const raw = localStorage.getItem(DESIGNS_KEY);
  if (raw === null) return;
  try {
    const value = JSON.parse(raw) as { version?: unknown; designs?: unknown } | null;
    if (value?.version === 1 && Array.isArray(value.designs)) return;
  } catch { /* Keep the original bytes available for recovery. */ }
  throw new Error('The existing local design library is unreadable or uses another version. It has been preserved.');
}

export function loadDesigns(): SavedDesign[] {
  const raw = read(DESIGNS_KEY) as { version?: unknown; designs?: unknown } | null;
  if (raw?.version !== 1 || !Array.isArray(raw.designs)) return [];
  const seen = new Set<string>();
  return raw.designs.flatMap((value: unknown): SavedDesign[] => {
    if (!value || typeof value !== 'object') return [];
    const data = value as Record<string, unknown>;
    const parameters = parseParameters(data.parameters);
    if (!parameters || typeof data.id !== 'string' || !data.id || seen.has(data.id) || typeof data.name !== 'string' || typeof data.updatedAt !== 'string' || !Number.isFinite(Date.parse(data.updatedAt))) return [];
    seen.add(data.id);
    return [{ id: data.id, name: data.name.slice(0, 80), parameters, updatedAt: data.updatedAt }];
  }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function saveDesign(design: SavedDesign): void {
  assertLibraryWritable();
  if (!parseParameters(design.parameters) || !design.id || !Number.isFinite(Date.parse(design.updatedAt))) throw new Error('This design cannot be saved. Check its parameters.');
  const designs = loadDesigns().filter(({ id }) => id !== design.id);
  designs.unshift({ ...design, name: design.name.trim().slice(0, 80) || 'Untitled box' });
  localStorage.setItem(DESIGNS_KEY, JSON.stringify({ version: 1, designs }));
}

export function deleteDesign(id: string): void {
  assertLibraryWritable();
  localStorage.setItem(DESIGNS_KEY, JSON.stringify({ version: 1, designs: loadDesigns().filter((design) => design.id !== id) }));
}

export function loadDraft(): Draft | null {
  const raw = read(DRAFT_KEY) as { version?: unknown; name?: unknown; parameters?: unknown; id?: unknown } | null;
  if (raw?.version !== 1 || typeof raw.name !== 'string') return null;
  const parameters = parseParameters(raw.parameters);
  return parameters ? { name: raw.name.slice(0, 80), parameters, ...(typeof raw.id === 'string' || raw.id === null ? { id: raw.id } : {}) } : null;
}

export function saveDraft(draft: Draft): void {
  if (!parseParameters(draft.parameters)) return;
  localStorage.setItem(DRAFT_KEY, JSON.stringify({ version: 1, name: draft.name.slice(0, 80), parameters: draft.parameters, ...(draft.id !== undefined ? { id: draft.id } : {}) }));
}
