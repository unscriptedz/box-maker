import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_NAME_ORGANISER, nameOrganiserDescriptor, type NameOrganiserParameters } from '../src/generators/name-organiser/parameters';
import { parseNameOrganiserParameters, parseStoredNameOrganiser } from '../src/generators/name-organiser/schema';
import { nameOrganiserFiles, nameOrganiserStorage } from '../src/generators/name-organiser/persistence';

describe('name organiser schema and persistence', () => {
  let items: Map<string, string>;
  beforeEach(() => {
    items = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key),
    });
  });

  it('round-trips defaults through the strict parser and the JSON codec', () => {
    const p = nameOrganiserDescriptor.createDefaultParameters();
    expect(nameOrganiserDescriptor.id).toBe('name-organiser');
    expect(p).toEqual(DEFAULT_NAME_ORGANISER);
    expect(p).not.toBe(DEFAULT_NAME_ORGANISER);
    expect(parseNameOrganiserParameters(JSON.parse(JSON.stringify(p)))).toEqual(p);
    const file = nameOrganiserFiles.encode({ name: 'Chloe caddy', parameters: p });
    expect(JSON.parse(file)).toMatchObject({ format: 'formbox-name-organiser', version: 1, units: 'mm' });
    expect(nameOrganiserFiles.format).toBe('formbox-name-organiser');
    expect(nameOrganiserFiles.decode(file)).toEqual({ name: 'Chloe caddy', parameters: p });
  });

  it.each([
    ['an extra field', { extra: 1 }],
    ['a custom length without custom mode', { trayLength: 200 }],
    ['custom mode without a length', { lengthMode: 'custom' }],
    ['an unknown font', { font: 'comic' }],
    ['a multi-line name', { name: 'a\nb' }],
    ['a name over 24 characters', { name: 'x'.repeat(25) }],
    ['a non-numeric depth', { letterDepth: '20' }],
    ['a missing layout', { layout: undefined }],
    ['positions that do not match the columns', { layout: { ...DEFAULT_NAME_ORGANISER.layout, columnPositions: [80] } }],
  ])('rejects %s', (_, overrides) => {
    const candidate: Record<string, unknown> = { ...DEFAULT_NAME_ORGANISER, ...overrides };
    if (overrides.layout === undefined && 'layout' in overrides) delete candidate.layout;
    expect(() => parseNameOrganiserParameters(candidate)).toThrow();
    expect(parseStoredNameOrganiser(candidate)).toBeNull();
  });

  it('accepts a custom length and arranged dividers', () => {
    const p: NameOrganiserParameters = { ...DEFAULT_NAME_ORGANISER, lengthMode: 'custom', trayLength: 250, layout: { ...DEFAULT_NAME_ORGANISER.layout, columnPositions: [80, 160] } };
    expect(parseNameOrganiserParameters(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(parseStoredNameOrganiser(p)).toEqual(p);
  });

  it('rejects files of another format with a name organiser message', () => {
    expect(() => nameOrganiserFiles.decode(JSON.stringify({ format: 'formbox-organiser', version: 1, units: 'mm', design: { name: 'x', parameters: {} } }))).toThrow(/not a Formbox name organiser file/);
  });

  it('uses its own storage keys', () => {
    expect(nameOrganiserStorage.loadDesigns()).toEqual([]);
    nameOrganiserStorage.saveDesign({ id: 'n1', name: 'Chloe', parameters: DEFAULT_NAME_ORGANISER, updatedAt: '2026-11-04T00:00:00.000Z' });
    nameOrganiserStorage.saveDraft({ id: 'n1', name: 'Chloe', parameters: DEFAULT_NAME_ORGANISER });
    expect(JSON.parse(items.get('formbox.name-organisers.v1')!).designs).toHaveLength(1);
    expect(JSON.parse(items.get('formbox.name-organiser-draft.v1')!).parameters).toEqual(DEFAULT_NAME_ORGANISER);
    expect(items.has('formbox.organisers.v1')).toBe(false);
    expect(nameOrganiserStorage.loadDesigns()[0].parameters).toEqual(DEFAULT_NAME_ORGANISER);
  });
});
