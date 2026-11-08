import { beforeEach, describe, expect, it, vi } from 'vitest';
import boxFixtures from '../validation/stl/manifest.json';
import organiserFixtures from '../validation/organiser-stl/manifest.json';
import nameFixtures from '../validation/name-organiser-stl/manifest.json';
import { BOX_KEYS, boxLibrary, OLD_KEYS } from '../src/generators/box/library';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { fromOrganiser, fromStorageBox } from '../src/generators/box/convert';

const record = (id: string, name: string, parameters: unknown, updatedAt: string) => ({ id, name, parameters, updatedAt });
let items: Map<string, string>;
const old = () => Object.fromEntries(OLD_KEYS.map((key) => [key, items.get(key) ?? null]));
beforeEach(() => {
  items = new Map([
    ['formbox.designs.v1', JSON.stringify({ version: 1, designs: [record('a', 'Desk box', boxFixtures[0].parameters, '2026-10-01T00:00:00.000Z')] })],
    ['formbox.organisers.v1', JSON.stringify({ version: 1, designs: [record('a', 'Parts tray', organiserFixtures[7].parameters, '2026-10-03T00:00:00.000Z'), { id: 'bad', name: 'Broken', parameters: { length: 'x' }, updatedAt: '2026-10-04T00:00:00.000Z' }] })],
    ['formbox.name-organisers.v1', JSON.stringify({ version: 1, designs: [record('n', 'Chloe', nameFixtures[0].parameters, '2026-10-02T00:00:00.000Z')] })],
    ['formbox.organiser-draft.v1', JSON.stringify({ version: 1, name: 'Unsaved tray', parameters: organiserFixtures[1].parameters, id: null })],
    ['formbox.active-generator.v1', 'storage-organiser'],
  ]);
  vi.stubGlobal('localStorage', { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => items.set(key, value), removeItem: (key: string) => items.delete(key) });
});

describe('one My designs library', () => {
  it('shows the three old libraries in one list, newest first, skipping unreadable records', () => {
    expect(boxLibrary.loadDesigns().map(({ id, name }) => [id, name])).toEqual([['storage-organiser:a', 'Parts tray'], ['name-organiser:n', 'Chloe'], ['storage-box:a', 'Desk box']]);
    expect(boxLibrary.loadDesigns()[0].parameters).toEqual(fromOrganiser(organiserFixtures[7].parameters as never));
  });
  it('never deletes or rewrites the old keys', () => {
    const before = old();
    boxLibrary.saveDesign(record('new', 'New box', DEFAULT_BOX, '2026-11-08T00:00:00.000Z') as never);
    boxLibrary.deleteDesign('storage-box:a');
    boxLibrary.saveDraft({ name: 'Draft', parameters: DEFAULT_BOX, id: null });
    boxLibrary.loadDesigns(); boxLibrary.loadDraft();
    expect(old()).toEqual(before);
  });
  it('saves new designs under formbox.boxes.v1', () => {
    boxLibrary.saveDesign(record('new', 'New box', DEFAULT_BOX, '2026-11-08T00:00:00.000Z') as never);
    expect(JSON.parse(items.get(BOX_KEYS.library)!).designs.map(({ id }: { id: string }) => id)).toEqual(['new']);
  });
  it('hides a deleted old design without touching its key', () => {
    boxLibrary.deleteDesign('storage-box:a');
    expect(boxLibrary.loadDesigns().map(({ id }) => id)).not.toContain('storage-box:a');
    expect(JSON.parse(items.get(BOX_KEYS.hidden)!)).toEqual({ version: 1, ids: ['storage-box:a'] });
  });
  it('lets a saved copy of an old design replace it in the list', () => {
    boxLibrary.saveDesign(record('name-organiser:n', 'Chloe (edited)', DEFAULT_BOX, '2026-11-08T00:00:00.000Z') as never);
    expect(boxLibrary.loadDesigns().filter(({ id }) => id === 'name-organiser:n').map(({ name }) => name)).toEqual(['Chloe (edited)']);
  });
  it('opens the draft of the last design type used when there is no new draft', () => {
    expect(boxLibrary.loadDraft()).toEqual({ name: 'Unsaved tray', parameters: fromOrganiser(organiserFixtures[1].parameters as never), id: null });
    boxLibrary.saveDraft({ name: 'Mine', parameters: DEFAULT_BOX, id: null });
    expect(boxLibrary.loadDraft()!.name).toBe('Mine');
  });
});

describe('old saved designs stay exactly as they were', () => {
  const at = '2026-11-08T00:00:00.000Z';
  const operations: [string, () => unknown][] = [
    ['list', () => boxLibrary.loadDesigns()],
    ['open the draft', () => boxLibrary.loadDraft()],
    ['save', () => boxLibrary.saveDesign(record('new', 'New box', DEFAULT_BOX, at) as never)],
    ['save a copy of an old design', () => boxLibrary.saveDesign(record('storage-box:a', 'Desk box', DEFAULT_BOX, at) as never)],
    ['rename an old design', () => {
      const [design] = boxLibrary.loadDesigns();
      boxLibrary.saveDesign({ ...design, name: 'Renamed tray', updatedAt: at });
    }],
    ['delete an old design', () => boxLibrary.deleteDesign('name-organiser:n')],
    ['delete a saved copy of an old design', () => {
      boxLibrary.saveDesign(record('storage-organiser:a', 'Parts tray', DEFAULT_BOX, at) as never);
      boxLibrary.deleteDesign('storage-organiser:a');
    }],
    ['delete a new design', () => {
      boxLibrary.saveDesign(record('new', 'New box', DEFAULT_BOX, at) as never);
      boxLibrary.deleteDesign('new');
    }],
    ['save the draft', () => boxLibrary.saveDraft({ name: 'Draft', parameters: DEFAULT_BOX, id: 'storage-box:a' })],
  ];
  it.each(operations)('%s leaves every old key byte-identical and writes only the new keys', (_name, operation) => {
    items.set('formbox.draft.v1', JSON.stringify({ version: 1, name: 'Box draft', parameters: boxFixtures[1].parameters, id: 'a' }));
    items.set('formbox.name-organiser-draft.v1', '{not json');
    const before = old();
    operation();
    expect(old()).toEqual(before);
    const known: readonly string[] = [...OLD_KEYS, ...Object.values(BOX_KEYS)];
    expect([...items.keys()].filter((key) => !known.includes(key))).toEqual([]);
  });
  it('lists the seven old keys', () => {
    expect(OLD_KEYS).toEqual(['formbox.designs.v1', 'formbox.draft.v1', 'formbox.organisers.v1', 'formbox.organiser-draft.v1', 'formbox.name-organisers.v1', 'formbox.name-organiser-draft.v1', 'formbox.active-generator.v1']);
  });
  it('skips an unreadable old library without repairing it', () => {
    items.set('formbox.organisers.v1', '{"version":1,"designs":');
    items.set('formbox.designs.v1', JSON.stringify({ version: 2, designs: [] }));
    const before = old();
    expect(boxLibrary.loadDesigns().map(({ id }) => id)).toEqual(['name-organiser:n']);
    boxLibrary.saveDesign(record('new', 'New box', DEFAULT_BOX, at) as never);
    boxLibrary.deleteDesign('storage-organiser:a');
    expect(old()).toEqual(before);
  });
  it('removes a saved copy and hides the old design it replaced', () => {
    boxLibrary.saveDesign(record('storage-box:a', 'Desk box (edited)', DEFAULT_BOX, at) as never);
    boxLibrary.deleteDesign('storage-box:a');
    expect(boxLibrary.loadDesigns().map(({ id }) => id)).toEqual(['storage-organiser:a', 'name-organiser:n']);
    expect(JSON.parse(items.get(BOX_KEYS.library)!).designs).toEqual([]);
  });
  it('deletes a new design without adding it to the hidden list', () => {
    boxLibrary.saveDesign(record('new', 'New box', DEFAULT_BOX, at) as never);
    boxLibrary.deleteDesign('new');
    expect(boxLibrary.loadDesigns().map(({ id }) => id)).not.toContain('new');
    expect(items.has(BOX_KEYS.hidden)).toBe(false);
  });
  it('preserves an unreadable hidden list and reports the delete as failed', () => {
    items.set(BOX_KEYS.hidden, '{broken');
    boxLibrary.saveDesign(record('storage-box:a', 'Desk box (edited)', DEFAULT_BOX, at) as never);
    expect(() => boxLibrary.deleteDesign('storage-box:a')).toThrow(/preserved/);
    expect(items.get(BOX_KEYS.hidden)).toBe('{broken');
    expect(boxLibrary.loadDesigns().find(({ id }) => id === 'storage-box:a')?.name).toBe('Desk box (edited)');
  });
  it('opens the old Storage Box draft with its ID prefixed when the last type is unknown', () => {
    items.set('formbox.active-generator.v1', 'something-else');
    items.set('formbox.draft.v1', JSON.stringify({ version: 1, name: 'Box draft', parameters: boxFixtures[1].parameters, id: 'a' }));
    expect(boxLibrary.loadDraft()).toEqual({ name: 'Box draft', parameters: fromStorageBox(boxFixtures[1].parameters as never), id: 'storage-box:a' });
  });
  it('opens no draft when the old draft is unreadable, leaving it as it was', () => {
    items.set('formbox.organiser-draft.v1', '{broken');
    expect(boxLibrary.loadDraft()).toBeNull();
    expect(items.get('formbox.organiser-draft.v1')).toBe('{broken');
  });
});
