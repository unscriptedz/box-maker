import { defineGenerator } from '../types';
import { nameOrganiserDescriptor } from './parameters';
import { parseNameOrganiserParameters } from './schema';
import { buildNameOrganiser } from './generate';

export const nameOrganiserGenerator = defineGenerator({
  ...nameOrganiserDescriptor,
  parseParameters: parseNameOrganiserParameters,
  build: buildNameOrganiser,
});
