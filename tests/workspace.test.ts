import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storageBoxStudioModule } from '../src/generators/storage-box/studio';
import { storageOrganiserStudioModule } from '../src/generators/storage-organiser/studio';
import { DEFAULT_PARAMETERS, type BoxParameters } from '../src/generators/storage-box/parameters';
import { DEFAULT_ORGANISER, type OrganiserParameters } from '../src/generators/storage-organiser/parameters';
import { storageBoxFiles } from '../src/generators/storage-box/persistence';
import { storageOrganiserFiles } from '../src/generators/storage-organiser/persistence';
import { decodeDesignFile, hasUnsavedWork, loadLibrary, sameValue } from '../src/studio/workspace';

const modules = [storageBoxStudioModule, storageOrganiserStudioModule];
const box: BoxParameters = { ...DEFAULT_PARAMETERS, width: 123.456789, depth: 87.35, label: 'B8O' };
const organiser: OrganiserParameters = {
  ...DEFAULT_ORGANISER, length: 183.456789,
  layout: { ...DEFAULT_ORGANISER.layout, heightMode: 'tray', columnPositions: [58.1, 120.123456789] },
};
const record = <P>(id: string, name: string, parameters: P, updatedAt: string) => ({ id, name, parameters, updatedAt });

describe('unified design library', () => {
  let items: Map<string, string>;
  beforeEach(() => {
    items = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
    });
  });

  it('lists both libraries newest first without writing to either', () => {
    items.set('formbox.designs.v1', JSON.stringify({ version: 1, designs: [record('b1', 'Older box', box, '2026-10-01T00:00:00.000Z'), record('b2', 'Newest box', DEFAULT_PARAMETERS, '2026-10-30T00:00:00.000Z')] }));
    items.set('formbox.organisers.v1', JSON.stringify({ version: 1, designs: [record('o1', 'Parts tray', organiser, '2026-10-15T00:00:00.000Z')] }));
    const before = new Map(items);
    const entries = loadLibrary(modules);
    expect(entries.map(({ design, module }) => [design.name, module.label])).toEqual([['Newest box', 'Storage Box'], ['Parts tray', 'Storage Organiser'], ['Older box', 'Storage Box']]);
    expect(entries[1].design.parameters).toStrictEqual(organiser);
    expect(entries[2].design.parameters).toStrictEqual(box);
    expect(items).toEqual(before);
  });

  it('keeps designs that share an ID in different libraries separate', () => {
    items.set('formbox.designs.v1', JSON.stringify({ version: 1, designs: [record('shared', 'Box', box, '2026-10-01T00:00:00.000Z')] }));
    items.set('formbox.organisers.v1', JSON.stringify({ version: 1, designs: [record('shared', 'Tray', organiser, '2026-10-02T00:00:00.000Z')] }));
    const organiserBytes = items.get('formbox.organisers.v1');
    const entries = loadLibrary(modules);
    expect(entries.map(({ key }) => key)).toEqual(['storage-organiser:shared', 'storage-box:shared']);
    const boxEntry = entries.find(({ module }) => module === storageBoxStudioModule)!;
    boxEntry.module.storage.deleteDesign(boxEntry.design.id);
    expect(items.get('formbox.organisers.v1')).toBe(organiserBytes);
    expect(loadLibrary(modules).map(({ key }) => key)).toEqual(['storage-organiser:shared']);
  });

  it('skips an unreadable library without hiding the other or rewriting it', () => {
    items.set('formbox.designs.v1', '{broken');
    items.set('formbox.organisers.v1', JSON.stringify({ version: 1, designs: [record('o1', 'Parts tray', organiser, '2026-10-15T00:00:00.000Z')] }));
    expect(loadLibrary(modules).map(({ design }) => design.name)).toEqual(['Parts tray']);
    expect(items.get('formbox.designs.v1')).toBe('{broken');
  });
});

describe('unsaved work detection', () => {
  const saved = [record('a', 'Parts box', box, '2026-10-01T00:00:00.000Z')];

  it('treats empty, default and saved-and-unchanged drafts as safe to replace', () => {
    expect(hasUnsavedWork(storageBoxStudioModule, null, saved)).toBe(false);
    expect(hasUnsavedWork(storageBoxStudioModule, { name: 'Anything', parameters: { ...DEFAULT_PARAMETERS }, id: null }, saved)).toBe(false);
    expect(hasUnsavedWork(storageBoxStudioModule, { name: 'Parts box', parameters: { ...box }, id: 'a' }, saved)).toBe(false);
    expect(hasUnsavedWork(storageBoxStudioModule, { name: '  Parts box  ', parameters: { ...box }, id: 'a' }, saved)).toBe(false);
    expect(hasUnsavedWork(storageOrganiserStudioModule, { name: 'Tray', parameters: storageOrganiserStudioModule.generator.createDefaultParameters() }, [])).toBe(false);
  });

  it('detects changed measurements, names and never-saved designs exactly', () => {
    expect(hasUnsavedWork(storageBoxStudioModule, { name: 'Parts box', parameters: { ...box, width: 123.45678900001 }, id: 'a' }, saved)).toBe(true);
    expect(hasUnsavedWork(storageBoxStudioModule, { name: 'Renamed', parameters: { ...box }, id: 'a' }, saved)).toBe(true);
    expect(hasUnsavedWork(storageBoxStudioModule, { name: 'Parts box', parameters: { ...box }, id: null }, saved)).toBe(true);
    // A draft whose record was deleted is protected unless it is back at the defaults.
    expect(hasUnsavedWork(storageBoxStudioModule, { name: 'Parts box', parameters: { ...box }, id: 'deleted' }, saved)).toBe(true);
    expect(hasUnsavedWork(storageOrganiserStudioModule, { name: 'Tray', parameters: organiser }, [])).toBe(true);
  });

  it('compares values exactly, independent of property order', () => {
    expect(sameValue({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 })).toBe(true);
    expect(sameValue({ c: [1, 2] }, { c: [2, 1] })).toBe(false);
    expect(sameValue(0.1 + 0.2, 0.3)).toBe(false);
  });
});

describe('design file type detection', () => {
  const boxFile = storageBoxFiles.encode({ name: 'Precise box', parameters: box });
  const organiserFile = storageOrganiserFiles.encode({ name: 'Precise tray', parameters: organiser });

  it('opens each format with its own strict codec and exact values', () => {
    const fromBox = decodeDesignFile(modules, boxFile);
    expect(fromBox.module).toBe(storageBoxStudioModule);
    expect(fromBox.design).toStrictEqual(storageBoxFiles.decode(boxFile));
    expect(fromBox.design.parameters).toStrictEqual(box);
    const fromOrganiser = decodeDesignFile(modules, organiserFile);
    expect(fromOrganiser.module).toBe(storageOrganiserStudioModule);
    expect(fromOrganiser.design).toStrictEqual(storageOrganiserFiles.decode(organiserFile));
    expect(fromOrganiser.design.parameters).toStrictEqual(organiser);
    expect(decodeDesignFile(modules, `﻿${organiserFile}`).module).toBe(storageOrganiserStudioModule);
  });

  it('keeps each codec’s validation and messages', () => {
    const extra = JSON.parse(boxFile);
    extra.design.parameters.lid = true;
    const future = JSON.parse(organiserFile);
    future.version = 2;
    const metres = JSON.parse(boxFile);
    metres.units = 'm';
    for (const contents of [JSON.stringify(extra), JSON.stringify(future), JSON.stringify(metres)]) {
      const codec = JSON.parse(contents).format === 'formbox-design' ? storageBoxFiles : storageOrganiserFiles;
      let message = '';
      try { codec.decode(contents); } catch (error) { message = (error as Error).message; }
      expect(message).not.toBe('');
      expect(() => decodeDesignFile(modules, contents)).toThrow(message);
    }
  });

  it('rejects malformed, oversized and unknown files with plain messages', () => {
    expect(() => decodeDesignFile(modules, '{bad')).toThrow('The design file contains invalid JSON.');
    expect(() => decodeDesignFile(modules, ' '.repeat(65 * 1024))).toThrow('64 KiB');
    for (const contents of ['[]', 'null', '"formbox-design"', '{}', JSON.stringify({ format: 'something-else', version: 1 })]) {
      expect(() => decodeDesignFile(modules, contents)).toThrow('This file is not a Formbox design.');
    }
    expect(() => decodeDesignFile(modules, JSON.stringify({ format: 'formbox-container', version: 1, units: 'mm', design: {} }))).toThrow('different version of Formbox');
  });
});
