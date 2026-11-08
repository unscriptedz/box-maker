import { defineGenerator } from '../types';
import { buildBoxDesign } from './generate';
import { boxDescriptor } from './parameters';
import { parseBoxParameters } from './schema';

export const boxGenerator = defineGenerator({
  ...boxDescriptor,
  parseParameters: parseBoxParameters,
  build: buildBoxDesign,
});
