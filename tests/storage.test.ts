import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PARAMETERS } from '../src/types';
import { deleteDesign, loadDesigns, loadDraft, saveDesign, saveDraft } from '../src/storage';

describe('versioned local design storage', () => {
  let items: Map<string, string>;
  beforeEach(() => {
    items = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
    });
  });

  it('persists parameters and updates a saved design without duplicates', () => {
    const design = { id: 'a', name: 'Parts box', parameters: DEFAULT_PARAMETERS, updatedAt: '2026-10-18T00:00:00Z' };
    saveDesign(design);
    saveDesign({ ...design, parameters: { ...DEFAULT_PARAMETERS, width: 150 } });
    expect(loadDesigns()).toHaveLength(1);
    expect(loadDesigns()[0].parameters.width).toBe(150);
    deleteDesign('a');
    expect(loadDesigns()).toEqual([]);
  });

  it('retains drafts across sessions', () => {
    const draft = { id: 'saved-design', name: 'My box', parameters: { ...DEFAULT_PARAMETERS, outline: 'rounded' as const } };
    saveDraft(draft);
    expect(loadDraft()).toEqual(draft);
  });

  it('recovers from malformed or incompatible local data', () => {
    items.set('formbox.designs.v1', '{broken');
    items.set('formbox.draft.v1', JSON.stringify({ version: 2, name: 'old', parameters: DEFAULT_PARAMETERS }));
    expect(loadDesigns()).toEqual([]);
    expect(loadDraft()).toBeNull();
    items.set('formbox.designs.v1', JSON.stringify({ version: 1, designs: [{ id: 'bad', parameters: { ...DEFAULT_PARAMETERS, width: null } }] }));
    expect(loadDesigns()).toEqual([]);
  });

  it('surfaces write failures so the UI cannot falsely report a saved design', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('Quota exceeded'); } });
    expect(() => saveDraft({ name: 'box', parameters: DEFAULT_PARAMETERS })).toThrow('Quota exceeded');
  });

  it.each(['{broken', JSON.stringify({ version: 2, designs: [] })])('preserves an unreadable or newer library during writes: %s', (raw) => {
    items.set('formbox.designs.v1', raw);
    expect(() => saveDesign({ id: 'a', name: 'Box', parameters: DEFAULT_PARAMETERS, updatedAt: '2026-10-18T00:00:00Z' })).toThrow(/preserved/);
    expect(() => deleteDesign('a')).toThrow(/preserved/);
    expect(items.get('formbox.designs.v1')).toBe(raw);
  });
});
