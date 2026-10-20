import { createDesignFileCodec } from '../../designs/file';
import { createDesignStorage } from '../../designs/storage';
import { parseFileParameters, parseStoredParameters } from './schema';

export const storageBoxStorage = createDesignStorage({
  libraryKey: 'formbox.designs.v1',
  draftKey: 'formbox.draft.v1',
  parseParameters: parseStoredParameters,
  untitledName: 'Untitled box',
});

export const storageBoxFiles = createDesignFileCodec({
  format: 'formbox-design',
  parseParameters: parseFileParameters,
  invalidFormatMessage: 'This file is not a Formbox design.',
});
