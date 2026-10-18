import type { BoxParameters } from './types';

export interface EditableDesign {
  name: string;
  parameters: BoxParameters;
}

export const DESIGN_FILE_MAX_BYTES = 64 * 1024;

const parameterKeys = [
  'outline', 'width', 'depth', 'height', 'wallThickness', 'floorThickness',
  'cornerRadius', 'polygonSides', 'label', 'labelMode', 'labelSize', 'labelDepth',
] as const;

function record(value: unknown, path: string, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${path} must be an object.`);
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new Error(`${path} must be a plain object.`);
  }
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string' || !keys.includes(key)) {
      throw new Error(`${path} contains an unsupported field: ${String(key)}.`);
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !('value' in descriptor)) throw new Error(`${path}.${key} must be a data field.`);
  }
  for (const key of keys) {
    if (!Object.hasOwn(value, key)) throw new Error(`${path}.${key} is required.`);
  }
  return value as Record<string, unknown>;
}

function text(value: unknown, path: string, maximum: number, required: boolean): string {
  if (typeof value !== 'string') throw new Error(`${path} must be a string.`);
  if (value.length > maximum || (required && !value.trim())) {
    throw new Error(`${path} must be ${required ? 'nonblank and ' : ''}at most ${maximum} characters.`);
  }
  if (/[\u0000-\u001f\u007f\u2028\u2029]/u.test(value)) {
    throw new Error(`${path} must be a single line without control characters.`);
  }
  return value;
}

function number(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${path} must be a finite number.`);
  return value;
}

function choice<const T extends readonly string[]>(value: unknown, path: string, choices: T): T[number] {
  if (typeof value !== 'string' || !choices.includes(value)) {
    throw new Error(`${path} must be one of: ${choices.join(', ')}.`);
  }
  return value;
}

function design(value: unknown): EditableDesign {
  const data = record(value, 'design', ['name', 'parameters']);
  const name = text(data.name, 'design.name', 80, true);
  const parameters = record(data.parameters, 'design.parameters', parameterKeys);
  const polygonSides = number(parameters.polygonSides, 'design.parameters.polygonSides');
  if (!Number.isInteger(polygonSides)) throw new Error('design.parameters.polygonSides must be an integer.');
  // Reconstruct only known scalar fields. Never spread imported objects into
  // application state. Geometry ranges, relationships and font fit are checked
  // by the worker before an imported design is committed to the editor.
  return {
    name,
    parameters: {
      outline: choice(parameters.outline, 'design.parameters.outline', ['rectangle', 'rounded', 'polygon']),
      width: number(parameters.width, 'design.parameters.width'),
      depth: number(parameters.depth, 'design.parameters.depth'),
      height: number(parameters.height, 'design.parameters.height'),
      wallThickness: number(parameters.wallThickness, 'design.parameters.wallThickness'),
      floorThickness: number(parameters.floorThickness, 'design.parameters.floorThickness'),
      cornerRadius: number(parameters.cornerRadius, 'design.parameters.cornerRadius'),
      polygonSides,
      label: text(parameters.label, 'design.parameters.label', 64, false),
      labelMode: choice(parameters.labelMode, 'design.parameters.labelMode', ['raised', 'engraved']),
      labelSize: number(parameters.labelSize, 'design.parameters.labelSize'),
      labelDepth: number(parameters.labelDepth, 'design.parameters.labelDepth'),
    },
  };
}

/** Editable, versioned parameters; geometry is validated separately in the worker. */
export function encodeDesignFile(value: EditableDesign): string {
  return `${JSON.stringify({ format: 'formbox-design', version: 1, units: 'mm', design: design(value) }, null, 2)}\n`;
}

/** Pure schema decoding: this function never mutates editor state or local storage. */
export function decodeDesignFile(contents: string): EditableDesign {
  if (typeof contents !== 'string') throw new Error('The design file must contain JSON text.');
  if (new TextEncoder().encode(contents).byteLength > DESIGN_FILE_MAX_BYTES) {
    throw new Error('The design file exceeds the 64 KiB size limit.');
  }
  let parsed: unknown;
  // Some Windows text editors include a UTF-8 BOM when saving editable JSON.
  const json = contents.charCodeAt(0) === 0xfeff ? contents.slice(1) : contents;
  try { parsed = JSON.parse(json); }
  catch { throw new Error('The design file contains invalid JSON.'); }
  const file = record(parsed, 'file', ['format', 'version', 'units', 'design']);
  if (file.format !== 'formbox-design') throw new Error('This file is not a Formbox design.');
  if (file.version !== 1) throw new Error('Unsupported design file version. This app supports version 1.');
  if (file.units !== 'mm') throw new Error('Unsupported design units. Design files must use millimetres (mm).');
  return design(file.design);
}
