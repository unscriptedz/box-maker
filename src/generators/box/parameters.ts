import { storageOrganiserDescriptor } from '../storage-organiser/parameters';
import { fromOrganiser } from './convert';
import type { Box } from './model';

/** A new box: the default organiser tray (180 × 120 × 35 mm, 2 × 3 spaces), no front. */
export const DEFAULT_BOX: Box = { ...fromOrganiser(storageOrganiserDescriptor.createDefaultParameters()), origin: 'box' };

export const boxDescriptor = {
  id: 'box',
  createDefaultParameters: (): Box => structuredClone(DEFAULT_BOX),
};
