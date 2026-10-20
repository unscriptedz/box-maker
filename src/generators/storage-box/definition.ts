import { defineGenerator } from '../types';
import { buildBox } from './generate';
import { storageBoxDescriptor } from './parameters';
import { parseFileParameters } from './schema';

export const storageBoxGenerator = defineGenerator({
  ...storageBoxDescriptor,
  parseParameters: parseFileParameters,
  build: buildBox,
});
