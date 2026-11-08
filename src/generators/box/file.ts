import { DESIGN_FILE_MAX_BYTES } from '../../designs/file';
import type { DesignFileCodec, EditableDesign } from '../../designs/types';
import { plainRecord, singleLineText } from '../../designs/validation';
import { nameOrganiserFiles } from '../name-organiser/persistence';
import { storageBoxFiles } from '../storage-box/persistence';
import { storageOrganiserFiles } from '../storage-organiser/persistence';
import { fromNameOrganiser, fromOrganiser, fromStorageBox } from './convert';
import type { Box } from './model';
import { parseBoxParameters } from './schema';

const FORMAT = 'formbox-box';

const SOURCE_LABELS: Record<string, string> = {
  [FORMAT]: "Script's Boxes design file",
  'formbox-design': 'Storage Box file (older format, converted)',
  'formbox-organiser': 'Storage Organiser file (older format, converted)',
  'formbox-name-organiser': 'Name Organiser file (older format, converted)',
};

/** Old formats keep their own strict v1 codec, then convert to a Box. */
const OLD_FORMATS: Record<string, (contents: string) => EditableDesign<Box>> = {
  'formbox-design': (contents) => { const d = storageBoxFiles.decode(contents); return { name: d.name, parameters: fromStorageBox(d.parameters) }; },
  'formbox-organiser': (contents) => { const d = storageOrganiserFiles.decode(contents); return { name: d.name, parameters: fromOrganiser(d.parameters) }; },
  'formbox-name-organiser': (contents) => { const d = nameOrganiserFiles.decode(contents); return { name: d.name, parameters: fromNameOrganiser(d.parameters) }; },
};

function design(value: unknown): EditableDesign<Box> {
  const data = plainRecord(value, 'design', ['name', 'parameters']);
  return { name: singleLineText(data.name, 'design.name', 80, true), parameters: parseBoxParameters(data.parameters) };
}

export const boxFiles: DesignFileCodec<Box> & { accepts: readonly string[]; sourceLabel(format: string): string } = {
  format: FORMAT,
  accepts: ['formbox-design', 'formbox-organiser', 'formbox-name-organiser'],
  sourceLabel: (format) => SOURCE_LABELS[format] ?? SOURCE_LABELS[FORMAT],
  encode(value) {
    return `${JSON.stringify({ format: FORMAT, version: 2, units: 'mm', design: design(value) }, null, 2)}\n`;
  },
  decode(contents) {
    if (typeof contents !== 'string') throw new Error('The design file must contain JSON text.');
    if (new TextEncoder().encode(contents).byteLength > DESIGN_FILE_MAX_BYTES) throw new Error('The design file exceeds the 64 KiB size limit.');
    let parsed: unknown;
    try { parsed = JSON.parse(contents.charCodeAt(0) === 0xfeff ? contents.slice(1) : contents); }
    catch { throw new Error('The design file contains invalid JSON.'); }
    const file = plainRecord(parsed, 'file', ['format', 'version', 'units', 'design']);
    if (typeof file.format === 'string' && Object.hasOwn(OLD_FORMATS, file.format)) return OLD_FORMATS[file.format](contents);
    if (file.format !== FORMAT) throw new Error('This file is not a Script\'s Boxes design.');
    if (file.version !== 2) throw new Error('Unsupported design file version. This app supports version 2.');
    if (file.units !== 'mm') throw new Error('Unsupported design units. Design files must use millimetres (mm).');
    return design(file.design);
  },
};
