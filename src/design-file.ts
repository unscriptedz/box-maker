// Compatibility exports retain the existing box editor's version 1 JSON API.
import type { EditableDesign as GeneratorEditableDesign } from './designs/types';
import type { BoxParameters } from './generators/storage-box/parameters';
import { storageBoxFiles } from './generators/storage-box/persistence';

export type EditableDesign = GeneratorEditableDesign<BoxParameters>;
export { DESIGN_FILE_MAX_BYTES } from './designs/file';
export const encodeDesignFile = storageBoxFiles.encode;
export const decodeDesignFile = storageBoxFiles.decode;
