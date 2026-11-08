import type { StudioStep } from '../../studio/types';
import type { Box } from './model';

/** The box maker's steps, in order. Later steps are inserted between Size and Download. */
export const BOX_STEPS: readonly StudioStep<Box>[] = [
  { id: 'size', label: 'Size', view: 'model' },
  { id: 'download', label: 'Download', view: 'model', exports: true },
];
