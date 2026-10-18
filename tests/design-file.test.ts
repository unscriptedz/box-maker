import { readFile } from 'node:fs/promises';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { decodeDesignFile, DESIGN_FILE_MAX_BYTES, encodeDesignFile, type EditableDesign } from '../src/design-file';
import { buildBox, initManifold, validateParameters, type ManifoldModule } from '../src/geometry/box';
import { encodeBinaryStl } from '../src/geometry/stl';
import { DEFAULT_PARAMETERS, type BoxParameters } from '../src/types';

const numericKeys = ['width', 'depth', 'height', 'wallThickness', 'floorThickness', 'cornerRadius', 'polygonSides', 'labelSize', 'labelDepth'] as const;
const editable: EditableDesign = { name: 'Parts box', parameters: { ...DEFAULT_PARAMETERS } };

function file() {
  return { format: 'formbox-design', version: 1, units: 'mm', design: { name: editable.name, parameters: { ...editable.parameters } } };
}

afterEach(() => vi.unstubAllGlobals());

describe('version 1 editable design file codec', () => {
  it('writes readable, versioned millimetre parameters and preserves every design value', () => {
    const original = { name: 'Spare parts \u03a9', parameters: { ...DEFAULT_PARAMETERS, label: 'B8O', width: 123.4567, labelMode: 'engraved' as const } };
    const encoded = encodeDesignFile(original);
    expect(encoded).toContain('\n  "format": "formbox-design",\n');
    expect(encoded.endsWith('\n')).toBe(true);
    expect(JSON.parse(encoded)).toEqual({ format: 'formbox-design', version: 1, units: 'mm', design: original });
    expect(decodeDesignFile(encoded)).toEqual(original);
    expect(decodeDesignFile(`\ufeff${encoded}`)).toEqual(original);
  });

  it('returns independent trusted objects and has no browser-storage side effects on success or failure', () => {
    const getItem = vi.fn(() => { throw new Error('Codec must not read storage'); });
    const setItem = vi.fn(() => { throw new Error('Codec must not write storage'); });
    vi.stubGlobal('localStorage', { getItem, setItem });
    const decoded = decodeDesignFile(encodeDesignFile(editable));
    expect(decoded).toEqual(editable);
    expect(decoded).not.toBe(editable);
    expect(decoded.parameters).not.toBe(editable.parameters);
    decoded.parameters.width = 200;
    expect(editable.parameters.width).toBe(DEFAULT_PARAMETERS.width);
    expect(() => decodeDesignFile('{broken')).toThrow(/invalid JSON/);
    expect(getItem).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });

  it.each(['', '{broken', '{"format":}', 'null', '[]', '42', 'true', '"formbox-design"'])('rejects malformed or non-object JSON: %s', (contents) => {
    expect(() => decodeDesignFile(contents)).toThrow();
  });

  it.each([
    ['format', 'other-format', /not a Formbox/],
    ['format', 1, /not a Formbox/],
    ['version', 0, /version 1/],
    ['version', 2, /version 1/],
    ['version', '1', /version 1/],
    ['units', 'in', /millimetres/],
    ['units', null, /millimetres/],
  ] as const)('rejects unsupported %s: %j', (key, value, message) => {
    const document = { ...file(), [key]: value };
    expect(() => decodeDesignFile(JSON.stringify(document))).toThrow(message);
  });

  it.each(['format', 'version', 'units', 'design'])('requires envelope field %s', (key) => {
    const document: Record<string, unknown> = file();
    delete document[key];
    expect(() => decodeDesignFile(JSON.stringify(document))).toThrow(/required/);
  });

  it.each(['name', 'parameters'])('requires design field %s', (key) => {
    const document = file();
    delete (document.design as Partial<EditableDesign>)[key as keyof EditableDesign];
    expect(() => decodeDesignFile(JSON.stringify(document))).toThrow(/required/);
  });

  it.each(Object.keys(DEFAULT_PARAMETERS))('requires parameter field %s', (key) => {
    const document = file();
    delete (document.design.parameters as unknown as Record<string, unknown>)[key];
    expect(() => decodeDesignFile(JSON.stringify(document))).toThrow(/required/);
  });

  it.each(['file', 'design', 'parameters'] as const)('rejects unknown and dangerous own keys in %s', (level) => {
    for (const key of ['extra', '__proto__', 'constructor', 'prototype']) {
      const document = file();
      const target = level === 'file' ? document : level === 'design' ? document.design : document.design.parameters;
      Object.defineProperty(target, key, { value: { polluted: true }, enumerable: true });
      expect(() => decodeDesignFile(JSON.stringify(document))).toThrow(/unsupported field/);
      expect(Object.prototype).not.toHaveProperty('polluted');
    }
  });

  it.each(numericKeys)('requires a finite JSON number for %s without coercion', (key) => {
    for (const value of ['12', null, true, [], {}]) {
      const document = file();
      (document.design.parameters as unknown as Record<string, unknown>)[key] = value;
      expect(() => decodeDesignFile(JSON.stringify(document))).toThrow(/finite number/);
    }
    for (const value of [NaN, Infinity, -Infinity]) {
      expect(() => encodeDesignFile({ ...editable, parameters: { ...DEFAULT_PARAMETERS, [key]: value } })).toThrow(/finite number/);
    }
    const encoded = JSON.stringify(file()).replace(`"${key}":${DEFAULT_PARAMETERS[key]}`, `"${key}":1e309`);
    expect(() => decodeDesignFile(encoded)).toThrow(/finite number/);
  });

  it.each([
    { outline: 'circle' }, { outline: 1 }, { labelMode: 'debossed' }, { labelMode: false }, { polygonSides: 6.5 },
  ])('rejects wrong enums or a noninteger polygon side count: %j', (parameters) => {
    const document = file();
    Object.assign(document.design.parameters, parameters);
    expect(() => decodeDesignFile(JSON.stringify(document))).toThrow();
  });

  it.each(['', ' ', 'A'.repeat(81), 'Box\nname', 'Box\u0000name'])('rejects invalid names: %j', (name) => {
    const document = file();
    document.design.name = name;
    expect(() => decodeDesignFile(JSON.stringify(document))).toThrow(/design.name/);
  });

  it.each(['A'.repeat(65), 'Two\nlines', 'Tabbed\tlabel', 'Control\u007f', 'Separated\u2028label'])('rejects invalid labels: %j', (label) => {
    const document = file();
    document.design.parameters.label = label;
    expect(() => decodeDesignFile(JSON.stringify(document))).toThrow(/design.parameters.label/);
  });

  it('preserves the exact name and label boundaries', () => {
    const boundary = { name: 'N'.repeat(80), parameters: { ...DEFAULT_PARAMETERS, label: 'A'.repeat(64) } };
    expect(decodeDesignFile(encodeDesignFile(boundary))).toEqual(boundary);
    expect(decodeDesignFile(encodeDesignFile({ ...editable, parameters: { ...DEFAULT_PARAMETERS, label: '' } }))).toEqual(editable);
  });

  it('enforces the limit on UTF-8 bytes, with exact-limit files accepted', () => {
    const encoded = encodeDesignFile(editable);
    const exact = encoded + ' '.repeat(DESIGN_FILE_MAX_BYTES - new TextEncoder().encode(encoded).byteLength);
    expect(new TextEncoder().encode(exact).byteLength).toBe(DESIGN_FILE_MAX_BYTES);
    expect(decodeDesignFile(exact)).toEqual(editable);
    expect(() => decodeDesignFile(`${exact} `)).toThrow(/64 KiB/);
    const multibyte = JSON.stringify({ ...file(), filler: '\u03a9'.repeat(40_000) });
    expect(multibyte.length).toBeLessThan(DESIGN_FILE_MAX_BYTES);
    expect(() => decodeDesignFile(multibyte)).toThrow(/64 KiB/);
  });

  it('keeps domain validation separate from schema decoding for the CAD worker', () => {
    const geometryInvalid = { ...editable, parameters: { ...DEFAULT_PARAMETERS, width: -1, label: '\ud83d\ude00' } };
    const decoded = decodeDesignFile(encodeDesignFile(geometryInvalid));
    expect(decoded).toEqual(geometryInvalid);
    expect(validateParameters(decoded.parameters).length).toBeGreaterThan(0);
  });

  it('does not invoke getters or accept custom prototypes when encoding an object', () => {
    const getter = vi.fn(() => 120);
    const parameters = { ...DEFAULT_PARAMETERS };
    Object.defineProperty(parameters, 'width', { get: getter, enumerable: true });
    expect(() => encodeDesignFile({ name: editable.name, parameters })).toThrow(/data field/);
    expect(getter).not.toHaveBeenCalled();
    const inherited = Object.create(editable) as EditableDesign;
    expect(() => encodeDesignFile(inherited)).toThrow(/plain object/);
  });
});

describe('JSON design round trips through actual Manifold and binary STL', () => {
  let module: ManifoldModule;
  beforeAll(async () => {
    const wasmBinary = await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url));
    module = await initManifold({ wasmBinary });
  }, 20_000);

  const cases: Partial<BoxParameters>[] = (['rectangle', 'rounded', 'polygon'] as const).flatMap((outline) => [
    { outline, label: '' },
    { outline, label: 'B8O', labelMode: 'raised' as const },
    { outline, label: 'B8O', labelMode: 'engraved' as const },
  ]);
  it.each(cases)('preserves parameters, mesh and exact STL bytes for %j', (parameters) => {
    const original = {
      name: 'Editable box \u03a9',
      parameters: { ...DEFAULT_PARAMETERS, width: 123.4567, depth: 91.2345, height: 52.3456, cornerRadius: 12.1234, ...parameters },
    };
    const decoded = decodeDesignFile(encodeDesignFile(original));
    expect(decoded).toEqual(original);
    const before = buildBox(module, original.parameters);
    const after = buildBox(module, decoded.parameters);
    expect(after.positions).toEqual(before.positions);
    expect(after.indices).toEqual(before.indices);
    expect(after.bounds).toEqual(before.bounds);
    expect(after.volume).toBe(before.volume);
    expect(after.surfaceArea).toBe(before.surfaceArea);
    expect(new Uint8Array(encodeBinaryStl(after))).toEqual(new Uint8Array(encodeBinaryStl(before)));
  });
});
