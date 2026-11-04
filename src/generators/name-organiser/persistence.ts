import { createDesignStorage } from '../../designs/storage';
import { createDesignFileCodec } from '../../designs/file';
import { parseNameOrganiserParameters, parseStoredNameOrganiser } from './schema';

export const nameOrganiserStorage = createDesignStorage({
  libraryKey: 'formbox.name-organisers.v1', draftKey: 'formbox.name-organiser-draft.v1',
  parseParameters: parseStoredNameOrganiser, untitledName: 'Untitled name organiser',
});

export const nameOrganiserFiles = createDesignFileCodec({
  format: 'formbox-name-organiser', parseParameters: parseNameOrganiserParameters,
  invalidFormatMessage: 'This is not a Formbox name organiser file.',
});
