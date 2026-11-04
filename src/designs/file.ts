import type { DesignFileCodec, EditableDesign } from './types';
import { plainRecord, singleLineText } from './validation';

export type { DesignFileCodec } from './types';

export const DESIGN_FILE_MAX_BYTES = 64 * 1024;

export interface DesignFileCodecOptions<P> {
  format: string;
  parseParameters(value: unknown): P;
  invalidFormatMessage?: string;
}

/** The shared v1/mm envelope delegates its parameter schema to the generator. */
export function createDesignFileCodec<P>({ format, parseParameters, invalidFormatMessage }: DesignFileCodecOptions<P>): DesignFileCodec<P> {
  function design(value: unknown): EditableDesign<P> {
    const data = plainRecord(value, 'design', ['name', 'parameters']);
    const name = singleLineText(data.name, 'design.name', 80, true);
    return { name, parameters: parseParameters(data.parameters) };
  }

  function encode(value: EditableDesign<P>): string {
    return `${JSON.stringify({ format, version: 1, units: 'mm', design: design(value) }, null, 2)}\n`;
  }

  function decode(contents: string): EditableDesign<P> {
    if (typeof contents !== 'string') throw new Error('The design file must contain JSON text.');
    if (new TextEncoder().encode(contents).byteLength > DESIGN_FILE_MAX_BYTES) throw new Error('The design file exceeds the 64 KiB size limit.');
    let parsed: unknown;
    const json = contents.charCodeAt(0) === 0xfeff ? contents.slice(1) : contents;
    try { parsed = JSON.parse(json); }
    catch { throw new Error('The design file contains invalid JSON.'); }
    const file = plainRecord(parsed, 'file', ['format', 'version', 'units', 'design']);
    if (file.format !== format) throw new Error(invalidFormatMessage ?? `This file is not a ${format} design.`);
    if (file.version !== 1) throw new Error('Unsupported design file version. This app supports version 1.');
    if (file.units !== 'mm') throw new Error('Unsupported design units. Design files must use millimetres (mm).');
    return design(file.design);
  }

  return { format, encode, decode };
}
