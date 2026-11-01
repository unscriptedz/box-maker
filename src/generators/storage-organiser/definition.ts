import { defineGenerator } from '../types';
import { storageOrganiserDescriptor } from './parameters';
import { parseOrganiserParameters } from './schema';
import { buildOrganiser } from './generate';

export const storageOrganiserGenerator = defineGenerator({
  ...storageOrganiserDescriptor,
  parseParameters: parseOrganiserParameters,
  build: buildOrganiser,
});
