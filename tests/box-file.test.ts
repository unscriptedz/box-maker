import { describe, expect, it } from 'vitest';
import boxFixtures from '../validation/stl/manifest.json';
import organiserFixtures from '../validation/organiser-stl/manifest.json';
import nameFixtures from '../validation/name-organiser-stl/manifest.json';
import { boxFiles } from '../src/generators/box/file';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { fromNameOrganiser, fromOrganiser, fromStorageBox } from '../src/generators/box/convert';
import { parseNameOrganiserParameters } from '../src/generators/name-organiser/schema';
import { decodeDesignFile, type AnyStudioModule } from '../src/studio/workspace';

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
});
