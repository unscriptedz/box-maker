import { createDesignStorage } from '../../designs/storage';
import { createDesignFileCodec } from '../../designs/file';
import { parseOrganiserParameters, parseStoredOrganiser } from './schema';

export const storageOrganiserStorage = createDesignStorage({
  libraryKey: 'formbox.organisers.v1', draftKey: 'formbox.organiser-draft.v1',
  parseParameters: parseStoredOrganiser, untitledName: 'Untitled organiser',
});

export const storageOrganiserFiles = createDesignFileCodec({
  format: 'formbox-organiser', parseParameters: parseOrganiserParameters,
  invalidFormatMessage: 'This is not a Formbox organiser file. Choose Storage Box to open an existing box design.',
});
