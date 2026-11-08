import { describe, expect, it } from 'vitest';
import boxFixtures from '../validation/stl/manifest.json';
import organiserFixtures from '../validation/organiser-stl/manifest.json';
import nameFixtures from '../validation/name-organiser-stl/manifest.json';
import { boxFiles } from '../src/generators/box/file';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { fromNameOrganiser, fromOrganiser, fromStorageBox } from '../src/generators/box/convert';
import { storageBoxFiles } from '../src/generators/storage-box/persistence';
import { parseNameOrganiserParameters } from '../src/generators/name-organiser/schema';
import { decodeDesignFile, type AnyStudioModule } from '../src/studio/workspace';
import { setSideHolder } from '../src/generators/box/side-holder';

const v1 = (format: string, parameters: unknown) => JSON.stringify({ format, version: 1, units: 'mm', design: { name: 'Old', parameters } });
const storage = boxFixtures[5].parameters, organiser = organiserFixtures[10].parameters, named = nameFixtures[0].parameters;

describe('formbox-box version 2 files', () => {
  it('writes formbox-box version 2 in millimetres', () => {
    expect(JSON.parse(boxFiles.encode({ name: 'Desk', parameters: DEFAULT_BOX }))).toEqual({ format: 'formbox-box', version: 2, units: 'mm', design: { name: 'Desk', parameters: DEFAULT_BOX } });
  });
  it('reads its own files back exactly', () => {
    expect(boxFiles.decode(boxFiles.encode({ name: 'Desk', parameters: DEFAULT_BOX }))).toEqual({ name: 'Desk', parameters: DEFAULT_BOX });
  });
  it('rejects formbox-box files of another version', () => {
    expect(() => boxFiles.decode(JSON.stringify({ format: 'formbox-box', version: 1, units: 'mm', design: { name: 'Desk', parameters: DEFAULT_BOX } }))).toThrow('Unsupported design file version. This app supports version 2.');
  });
  it.each([
    ['formbox-design', storage, () => fromStorageBox(storage as never)],
    ['formbox-organiser', organiser, () => fromOrganiser(organiser as never)],
    ['formbox-name-organiser', named, () => fromNameOrganiser(parseNameOrganiserParameters(named))],
  ])('imports a version 1 %s file as a Box', (format, parameters, expected) => {
    expect(boxFiles.decode(v1(format, parameters))).toEqual({ name: 'Old', parameters: expected() });
  });
  it('keeps the strict checks of the old formats', () => {
    expect(() => boxFiles.decode(v1('formbox-design', { ...storage, colour: 'red' }))).toThrow('design.parameters contains an unsupported field: colour.');
  });
  it('enforces the 64 KiB limit and accepts a UTF-8 BOM', () => {
    expect(() => boxFiles.decode(' '.repeat(64 * 1024 + 1))).toThrow('The design file exceeds the 64 KiB size limit.');
    expect(boxFiles.decode(`﻿${boxFiles.encode({ name: 'Desk', parameters: DEFAULT_BOX })}`).name).toBe('Desk');
  });
  it('lets one module open all four formats and names where the file came from', () => {
    const modules = [{ files: boxFiles } as unknown as AnyStudioModule];
    for (const [format, parameters] of [['formbox-design', storage], ['formbox-organiser', organiser], ['formbox-name-organiser', named]] as const) {
      const result = decodeDesignFile(modules, v1(format, parameters));
      expect(result.module.files).toBe(boxFiles);
      expect(result.source).toBe(boxFiles.sourceLabel(format));
    }
  });

  it('names each file source with the exact wording', () => {
    expect(boxFiles.sourceLabel('formbox-box')).toBe("Script's Boxes design file");
    expect(boxFiles.sourceLabel('formbox-design')).toBe('Storage Box file (older format, converted)');
    expect(boxFiles.sourceLabel('formbox-organiser')).toBe('Storage Organiser file (older format, converted)');
    expect(boxFiles.sourceLabel('formbox-name-organiser')).toBe('Name Organiser file (older format, converted)');
  });
  describe('rejections', () => {
    const envelope = (over: Record<string, unknown>) => JSON.stringify({ format: 'formbox-box', version: 2, units: 'mm', design: { name: 'Desk', parameters: DEFAULT_BOX }, ...over });
    it('rejects an unknown format', () => {
      expect(() => boxFiles.decode(envelope({ format: 'formbox-other' }))).toThrow("This file is not a Script's Boxes design.");
    });
    it('rejects wrong units', () => {
      expect(() => boxFiles.decode(envelope({ units: 'in' }))).toThrow('Unsupported design units. Design files must use millimetres (mm).');
    });
    it('rejects an extra envelope key', () => {
      expect(() => boxFiles.decode(envelope({ extra: 1 }))).toThrow('file contains an unsupported field: extra.');
    });
    it('rejects a future formbox-box version', () => {
      expect(() => boxFiles.decode(envelope({ version: 3 }))).toThrow('Unsupported design file version. This app supports version 2.');
    });
    it('rejects an old format claiming version 2 with the old codec message', () => {
      const text = JSON.stringify({ format: 'formbox-design', version: 2, units: 'mm', design: { name: 'Old', parameters: storage } });
      expect(() => boxFiles.decode(text)).toThrow('Unsupported design file version. This app supports version 1.');
    });
    it('gives a malformed old envelope the same message as the v1 codec', () => {
      const text = JSON.stringify({ format: 'formbox-design', version: 1, units: 'mm', design: 5 });
      let expected = '';
      try { storageBoxFiles.decode(text); } catch (e) { expected = (e as Error).message; }
      expect(expected).not.toBe('');
      expect(() => boxFiles.decode(text)).toThrow(expected);
    });
  });
});

describe('formbox-box version 2 files: side holder', () => {
  it('saves a side holder in a version 2 file and opens it again', () => {
    const design = { name: 'Pens', parameters: setSideHolder(DEFAULT_BOX, 'left') };
    const text = boxFiles.encode(design);
    expect(JSON.parse(text)).toMatchObject({ format: 'formbox-box', version: 2, units: 'mm' });
    expect(boxFiles.decode(text)).toEqual(design);
  });
  it('writes no sideHolder key for boxes without one', () => {
    expect(boxFiles.encode({ name: 'Plain', parameters: DEFAULT_BOX })).not.toContain('sideHolder');
  });
});
