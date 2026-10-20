import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDesignFileCodec } from '../src/designs/file';
import { createDesignStorage } from '../src/designs/storage';
import { finiteNumber, plainRecord, singleLineText } from '../src/designs/validation';
import { decodeDesignFile, encodeDesignFile } from '../src/design-file';
import { deleteDesign, loadDesigns, loadDraft, saveDesign, saveDraft } from '../src/storage';

// This shape exists only in this test. It proves the services do not require
// box dimensions or a second implemented product generator.
interface LayoutParameters { cells: number; caption: string }

function parseStoredLayout(value: unknown): LayoutParameters | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Record<string, unknown>;
  if (typeof data.cells !== 'number' || !Number.isFinite(data.cells) || typeof data.caption !== 'string') return null;
  return { cells: data.cells, caption: data.caption };
}

function parseFileLayout(value: unknown): LayoutParameters {
  const data = plainRecord(value, 'design.parameters', ['cells', 'caption']);
  return {
    cells: finiteNumber(data.cells, 'design.parameters.cells'),
    caption: singleLineText(data.caption, 'design.parameters.caption', 30, false),
  };
}

function layoutServices() {
  return {
    storage: createDesignStorage({
      libraryKey: 'test-layout.designs.v1', draftKey: 'test-layout.draft.v1',
      parseParameters: parseStoredLayout, untitledName: 'Untitled layout',
    }),
    files: createDesignFileCodec({ format: 'test-layout-design', parseParameters: parseFileLayout }),
  };
}

const LEGACY_PARAMETERS = {
  outline: 'rectangle' as const, width: 120, depth: 90, height: 50,
  wallThickness: 2.4, floorThickness: 2.4, cornerRadius: 12, polygonSides: 6,
  label: '', labelMode: 'raised' as const, labelSize: 10, labelDepth: 0.8,
};
const LEGACY_RECORD = { id: 'legacy-id', name: 'Original box', parameters: LEGACY_PARAMETERS, updatedAt: '2026-10-18T01:02:03Z' };
// Literal pre-refactor wire data; do not generate this fixture using a codec.
const LEGACY_LIBRARY = '{"version":1,"designs":[{"id":"legacy-id","name":"Original box","parameters":{"outline":"rectangle","width":120,"depth":90,"height":50,"wallThickness":2.4,"floorThickness":2.4,"cornerRadius":12,"polygonSides":6,"label":"","labelMode":"raised","labelSize":10,"labelDepth":0.8},"updatedAt":"2026-10-18T01:02:03Z"}]}';
const LEGACY_FILE = '{"format":"formbox-design","version":1,"units":"mm","design":{"name":"Original box","parameters":{"outline":"rectangle","width":120,"depth":90,"height":50,"wallThickness":2.4,"floorThickness":2.4,"cornerRadius":12,"polygonSides":6,"label":"","labelMode":"raised","labelSize":10,"labelDepth":0.8}}}';

let items: Map<string, string>;
beforeEach(() => {
  items = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => items.set(key, value),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('generator-owned design services', () => {
  it('constructs services and encodes/decodes without accessing browser storage', () => {
    const getItem = vi.fn(() => { throw new Error('Unexpected read'); });
    const setItem = vi.fn(() => { throw new Error('Unexpected write'); });
    vi.stubGlobal('localStorage', { getItem, setItem });
    const { storage, files } = layoutServices();
    expect(storage).toBeDefined();
    const design = { name: 'Cells', parameters: { cells: 7, caption: 'Bolts' } };
    expect(files.decode(files.encode(design))).toEqual(design);
    expect(getItem).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });

  it('persists another parameter shape without touching the existing box namespace', () => {
    items.set('formbox.designs.v1', LEGACY_LIBRARY);
    const { storage } = layoutServices();
    const original = { id: 'layout-id', name: '  ', parameters: { cells: 7, caption: 'Bolts' }, updatedAt: '2026-10-20T00:00:00Z' };
    storage.saveDesign(original);
    storage.saveDesign({ ...original, parameters: { cells: 11, caption: 'Nuts' } });
    expect(storage.loadDesigns()).toEqual([{ ...original, name: 'Untitled layout', parameters: { cells: 11, caption: 'Nuts' } }]);
    storage.saveDraft({ id: 'layout-id', name: 'Draft', parameters: original.parameters });
    expect(storage.loadDraft()).toEqual({ id: 'layout-id', name: 'Draft', parameters: original.parameters });
    expect(loadDesigns()).toEqual([LEGACY_RECORD]);
    expect(items.get('formbox.designs.v1')).toBe(LEGACY_LIBRARY);
    expect(items.has('formbox.draft.v1')).toBe(false);
    storage.deleteDesign('layout-id');
    expect(storage.loadDesigns()).toEqual([]);
    expect(items.get('formbox.designs.v1')).toBe(LEGACY_LIBRARY);
  });

  it('rejects cross-schema writes through the configured generator parser', () => {
    const { storage } = layoutServices();
    expect(() => storage.saveDesign({ ...LEGACY_RECORD, parameters: LEGACY_PARAMETERS as unknown as LayoutParameters })).toThrow(/cannot be saved/);
    storage.saveDraft({ name: 'Wrong shape', parameters: LEGACY_PARAMETERS as unknown as LayoutParameters });
    expect(items.size).toBe(0);
  });

  it('keeps file formats independent while sharing the unchanged v1/mm envelope', () => {
    const { files } = layoutServices();
    const design = { name: 'Cells', parameters: { cells: 7, caption: 'Bolts' } };
    const encoded = files.encode(design);
    expect(JSON.parse(encoded)).toEqual({ format: 'test-layout-design', version: 1, units: 'mm', design });
    expect(files.decode(`\ufeff${encoded}`)).toEqual(design);
    expect(() => files.decode(LEGACY_FILE)).toThrow(/not a test-layout-design/);
    expect(() => decodeDesignFile(encoded)).toThrow('This file is not a Formbox design.');
    const extra = JSON.parse(encoded);
    extra.design.parameters.width = 120;
    expect(() => files.decode(JSON.stringify(extra))).toThrow(/unsupported field: width/);
    expect(items.size).toBe(0);
  });

  it.each([2, '1', null])('does not interpret unsupported file versions as version 1: %j', (version) => {
    const { files } = layoutServices();
    const document = JSON.parse(files.encode({ name: 'Cells', parameters: { cells: 3, caption: '' } }));
    document.version = version;
    expect(() => files.decode(JSON.stringify(document))).toThrow(/version 1/);
    expect(items.size).toBe(0);
  });

  it.each(['{broken', '{"version":2,"designs":[]}', '{"version":1,"designs":null}'])('preserves incompatible library bytes during save and delete: %s', (raw) => {
    const { storage } = layoutServices();
    items.set('test-layout.designs.v1', raw);
    expect(storage.loadDesigns()).toEqual([]);
    expect(() => storage.saveDesign({ id: 'x', name: 'Cells', parameters: { cells: 3, caption: '' }, updatedAt: '2026-10-20T00:00:00Z' })).toThrow(/preserved/);
    expect(() => storage.deleteDesign('x')).toThrow(/preserved/);
    expect(items.get('test-layout.designs.v1')).toBe(raw);
  });

  it('surfaces write failures from each mutable storage operation', () => {
    const { storage } = layoutServices();
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('Quota exceeded'); } });
    expect(() => storage.saveDesign({ id: 'x', name: 'Cells', parameters: { cells: 3, caption: '' }, updatedAt: '2026-10-20T00:00:00Z' })).toThrow('Quota exceeded');
    expect(() => storage.saveDraft({ name: 'Cells', parameters: { cells: 3, caption: '' } })).toThrow('Quota exceeded');
    expect(() => storage.deleteDesign('x')).toThrow('Quota exceeded');
  });
});

describe('legacy box design compatibility', () => {
  it('loads literal old library records without migration or writes and preserves existing IDs on update', () => {
    items.set('formbox.designs.v1', LEGACY_LIBRARY);
    expect(loadDesigns()).toEqual([LEGACY_RECORD]);
    expect(items.get('formbox.designs.v1')).toBe(LEGACY_LIBRARY);
    const changed = { ...LEGACY_RECORD, name: 'Updated box', parameters: { ...LEGACY_PARAMETERS, width: 150 } };
    saveDesign(changed);
    expect(loadDesigns()).toEqual([changed]);
    expect(JSON.parse(items.get('formbox.designs.v1')!)).toEqual({ version: 1, designs: [changed] });
    expect([...items.keys()]).toEqual(['formbox.designs.v1']);
    deleteDesign('legacy-id');
    expect(JSON.parse(items.get('formbox.designs.v1')!)).toEqual({ version: 1, designs: [] });
  });

  it.each(['legacy-id', null, undefined])('preserves old draft identity and exact key/shape for id %j', (id) => {
    const draft = { name: 'Original box', parameters: LEGACY_PARAMETERS, ...(id !== undefined ? { id } : {}) };
    const encoded = JSON.stringify({ version: 1, ...draft });
    items.set('formbox.draft.v1', encoded);
    expect(loadDraft()).toEqual(draft);
    expect(items.get('formbox.draft.v1')).toBe(encoded);
    saveDraft(draft);
    expect(JSON.parse(items.get('formbox.draft.v1')!)).toEqual({ version: 1, ...draft });
    expect([...items.keys()]).toEqual(['formbox.draft.v1']);
  });

  it('keeps the first duplicate ID, orders valid saved records and replaces only the selected ID', () => {
    const newer = { ...LEGACY_RECORD, id: 'newer-id', name: 'Newer', updatedAt: '2026-10-20T00:00:00Z' };
    const duplicate = { ...LEGACY_RECORD, name: 'Duplicate' };
    items.set('formbox.designs.v1', JSON.stringify({ version: 1, designs: [LEGACY_RECORD, duplicate, newer] }));
    expect(loadDesigns()).toEqual([newer, LEGACY_RECORD]);
    saveDesign({ ...LEGACY_RECORD, name: 'Changed' });
    expect(loadDesigns()).toEqual([newer, { ...LEGACY_RECORD, name: 'Changed' }]);
  });

  it('round trips literal old JSON without adding generator fields or changing parameter values', () => {
    const decoded = decodeDesignFile(LEGACY_FILE);
    expect(decoded).toEqual({ name: LEGACY_RECORD.name, parameters: LEGACY_PARAMETERS });
    expect(JSON.parse(encodeDesignFile(decoded))).toEqual(JSON.parse(LEGACY_FILE));
    const extra = JSON.parse(LEGACY_FILE);
    extra.generatorId = 'storage-box';
    expect(() => decodeDesignFile(JSON.stringify(extra))).toThrow(/unsupported field: generatorId/);
    expect(items.size).toBe(0);
  });
});
