import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boxStudioModule } from '../src/generators/box/studio';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { fromOrganiser, fromStorageBox } from '../src/generators/box/convert';
import { BOX_KEYS } from '../src/generators/box/library';
import { DEFAULT_PARAMETERS, type BoxParameters } from '../src/generators/storage-box/parameters';
import { DEFAULT_ORGANISER, type OrganiserParameters } from '../src/generators/storage-organiser/parameters';
import { storageBoxFiles } from '../src/generators/storage-box/persistence';
import { storageOrganiserFiles } from '../src/generators/storage-organiser/persistence';
import { decodeDesignFile, hasUnsavedWork, loadLibrary, sameValue } from '../src/studio/workspace';
import type { Box } from '../src/generators/box/model';

const modules = [boxStudioModule];
const box: BoxParameters = { ...DEFAULT_PARAMETERS, width: 123.456789, depth: 87.35, label: 'B8O' };
const organiser: OrganiserParameters = {
  ...DEFAULT_ORGANISER, length: 183.456789,
  layout: { ...DEFAULT_ORGANISER.layout, heightMode: 'tray', columnPositions: [58.1, 120.123456789] },
};
const precise: Box = { ...DEFAULT_BOX, width: 183.456789 };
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

  it('lists the box library and the old libraries newest first without writing to any', () => {
    items.set('formbox.designs.v1', JSON.stringify({ version: 1, designs: [record('b1', 'Older box', box, '2026-10-01T00:00:00.000Z')] }));
    items.set('formbox.organisers.v1', JSON.stringify({ version: 1, designs: [record('o1', 'Parts tray', organiser, '2026-10-15T00:00:00.000Z')] }));
    items.set(BOX_KEYS.library, JSON.stringify({ version: 1, designs: [record('n1', 'Newest box', precise, '2026-10-30T00:00:00.000Z')] }));
    const before = new Map(items);
    const entries = loadLibrary(modules);
    expect(entries.map(({ design, module }) => [design.name, module.label])).toEqual([['Newest box', 'Box'], ['Parts tray', 'Box'], ['Older box', 'Box']]);
    expect(entries[0].design.parameters).toStrictEqual(precise);
    expect(entries[1].design.parameters).toStrictEqual(fromOrganiser(organiser));
    expect(entries[2].design.parameters).toStrictEqual(fromStorageBox(box));
    expect(items).toEqual(before);
  });

  it('keeps designs that share an ID in different libraries separate', () => {
    items.set('formbox.designs.v1', JSON.stringify({ version: 1, designs: [record('shared', 'Box', box, '2026-10-01T00:00:00.000Z')] }));
    items.set('formbox.organisers.v1', JSON.stringify({ version: 1, designs: [record('shared', 'Tray', organiser, '2026-10-02T00:00:00.000Z')] }));
    const before = new Map(items);
    const entries = loadLibrary(modules);
    expect(entries.map(({ key }) => key)).toEqual(['box:storage-organiser:shared', 'box:storage-box:shared']);
    boxStudioModule.storage.deleteDesign(entries[1].design.id);
    // Deleting hides the old design; neither old library is rewritten.
    expect(items.get('formbox.designs.v1')).toBe(before.get('formbox.designs.v1'));
    expect(items.get('formbox.organisers.v1')).toBe(before.get('formbox.organisers.v1'));
    expect(loadLibrary(modules).map(({ key }) => key)).toEqual(['box:storage-organiser:shared']);
  });

  it('skips an unreadable library without hiding the other or rewriting it', () => {
    items.set('formbox.designs.v1', '{broken');
    items.set('formbox.organisers.v1', JSON.stringify({ version: 1, designs: [record('o1', 'Parts tray', organiser, '2026-10-15T00:00:00.000Z')] }));
    expect(loadLibrary(modules).map(({ design }) => design.name)).toEqual(['Parts tray']);
    expect(items.get('formbox.designs.v1')).toBe('{broken');
  });
});

describe('unsaved work detection', () => {
  const saved = [record('a', 'Parts box', precise, '2026-10-01T00:00:00.000Z')];

  it('treats empty, default and saved-and-unchanged drafts as safe to replace', () => {
    expect(hasUnsavedWork(boxStudioModule, null, saved)).toBe(false);
    expect(hasUnsavedWork(boxStudioModule, { name: 'Anything', parameters: structuredClone(DEFAULT_BOX), id: null }, saved)).toBe(false);
    expect(hasUnsavedWork(boxStudioModule, { name: 'Parts box', parameters: structuredClone(precise), id: 'a' }, saved)).toBe(false);
    expect(hasUnsavedWork(boxStudioModule, { name: '  Parts box  ', parameters: structuredClone(precise), id: 'a' }, saved)).toBe(false);
  });

  it('detects changed measurements, names and never-saved designs exactly', () => {
    expect(hasUnsavedWork(boxStudioModule, { name: 'Parts box', parameters: { ...precise, width: 183.45678900001 }, id: 'a' }, saved)).toBe(true);
    expect(hasUnsavedWork(boxStudioModule, { name: 'Renamed', parameters: structuredClone(precise), id: 'a' }, saved)).toBe(true);
    expect(hasUnsavedWork(boxStudioModule, { name: 'Parts box', parameters: structuredClone(precise), id: null }, saved)).toBe(true);
    // A draft whose record was deleted is protected unless it is back at the defaults.
    expect(hasUnsavedWork(boxStudioModule, { name: 'Parts box', parameters: structuredClone(precise), id: 'deleted' }, saved)).toBe(true);
    expect(hasUnsavedWork(boxStudioModule, { name: 'Tray', parameters: fromOrganiser(organiser) }, [])).toBe(true);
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
  const newFile = boxStudioModule.files.encode({ name: 'New box', parameters: precise });

  it('opens each format with its own strict codec and exact values, and names its source', () => {
    const fromBox = decodeDesignFile(modules, boxFile);
    expect(fromBox.module).toBe(boxStudioModule);
    expect(fromBox.design).toStrictEqual({ name: 'Precise box', parameters: fromStorageBox(storageBoxFiles.decode(boxFile).parameters) });
    expect(fromBox.source).toBe('Storage Box file (older format, converted)');
    const fromTray = decodeDesignFile(modules, organiserFile);
    expect(fromTray.design.parameters).toStrictEqual(fromOrganiser(organiser));
    expect(fromTray.source).toBe('Storage Organiser file (older format, converted)');
    expect(decodeDesignFile(modules, `﻿${organiserFile}`).module).toBe(boxStudioModule);
    expect(decodeDesignFile(modules, newFile).design).toStrictEqual({ name: 'New box', parameters: precise });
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
      expect(() => decodeDesignFile(modules, contents)).toThrow('This file is not a Script’s Boxes design.');
    }
    expect(() => decodeDesignFile(modules, JSON.stringify({ format: 'formbox-container', version: 1, units: 'mm', design: {} }))).toThrow('different version of Script’s Boxes');
  });
});
