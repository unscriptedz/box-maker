import { describe, expect, it } from 'vitest';
import { getExportReadiness, type ExportReadinessInput } from '../src/studio/export-state';
import { boxStudioModule } from '../src/generators/box/studio';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { setFrontStyle } from '../src/generators/box/front';
import { setShape } from '../src/generators/box/model';

const ready: ExportReadinessInput = {
  fieldError: null, geometryError: null, generating: false, hasMesh: true,
  operation: null, reviewingImport: false, exportError: null,
};

describe('export readiness and existing export gates', () => {
  it('blocks exports until an active layout gesture is completed or cancelled', () => {
    expect(getExportReadiness({ ...ready, editingLayout: true })).toMatchObject({ phase: 'blocked', canExport: false, message: expect.stringMatching(/Release the divider/) });
    expect(getExportReadiness({ ...ready, editingLayout: false })).toMatchObject({ phase: 'ready', canExport: true });
  });
  it('allows exports only after current geometry is available', () => {
    expect(getExportReadiness(ready)).toMatchObject({ phase: 'ready', canExport: true });
    expect(getExportReadiness({ ...ready, generating: true })).toMatchObject({ phase: 'generating', canExport: false });
    expect(getExportReadiness({ ...ready, hasMesh: false })).toMatchObject({ phase: 'blocked', canExport: false });
  });

  it('prioritizes important input and geometry errors over generation and file operations', () => {
    expect(getExportReadiness({ ...ready, generating: true, operation: 'stl', fieldError: 'Width is empty.' }))
      .toMatchObject({ phase: 'invalid', message: 'Width is empty.', canExport: false });
    expect(getExportReadiness({ ...ready, generating: true, operation: 'import', geometryError: 'The CAD engine failed.' }))
      .toMatchObject({ phase: 'error', message: 'The CAD engine failed.', canExport: false });
  });

  it.each(['import', 'stl', 'json'] as const)('blocks simultaneous exports during %s', (operation) => {
    expect(getExportReadiness({ ...ready, operation })).toMatchObject({ phase: 'blocked', canExport: false });
  });

  it('blocks exports while an incoming design awaits review', () => {
    expect(getExportReadiness({ ...ready, reviewingImport: true })).toMatchObject({ phase: 'blocked', canExport: false, message: expect.stringMatching(/review/i) });
  });

  it('blocks exports until reset confirmation is applied or cancelled', () => {
    expect(getExportReadiness({ ...ready, reviewingReset: true })).toMatchObject({ phase: 'blocked', canExport: false, message: expect.stringMatching(/confirm or cancel reset/i) });
  });

  it('shows download failure while allowing retry of valid geometry', () => {
    expect(getExportReadiness({ ...ready, exportError: 'STL not exported. Disk full.' }))
      .toMatchObject({ phase: 'error', canExport: true, message: 'STL not exported. Disk full.' });
    expect(getExportReadiness({ ...ready, hasMesh: false, exportError: 'Disk full.' }).canExport).toBe(false);
  });

  it('preserves all previous export gates, including during a recoverable download error', () => {
    for (const fieldError of [null, 'Invalid field'])
      for (const geometryError of [null, 'Geometry failed'])
        for (const generating of [false, true])
          for (const hasMesh of [false, true])
            for (const operation of [null, 'import', 'stl', 'json'] as const)
              for (const reviewingImport of [false, true])
                for (const exportError of [null, 'Download failed']) {
                  const expected = hasMesh && !generating && !fieldError && !geometryError && !operation && !reviewingImport;
                  expect(getExportReadiness({ fieldError, geometryError, generating, hasMesh, operation, reviewingImport, exportError }).canExport).toBe(expected);
                }
  });
});

describe('box export metadata', () => {
  it('reports the parts, shape and spaces', () => {
    expect(boxStudioModule.exportSummary(DEFAULT_BOX)).toEqual({ partCount: 1, properties: [{ label: 'Shape', value: 'Square corners' }, { label: 'Spaces', value: '6 spaces' }] });
    const polygon = setShape(DEFAULT_BOX, 'polygon');
    expect(boxStudioModule.exportSummary({ ...polygon, shape: { ...polygon.shape, polygonSides: 7 } }).properties)
      .toEqual([{ label: 'Shape', value: 'Polygon · 7 sides' }, { label: 'Spaces', value: '1 space' }]);
    expect(boxStudioModule.exportSummary(setShape(DEFAULT_BOX, 'rounded')).properties[0].value).toBe('Rounded corners · 12 mm');
    expect(boxStudioModule.exportSummary(setFrontStyle(DEFAULT_BOX, 'plaque'))).toMatchObject({ partCount: 2, partLabels: ['box', 'plate'] });
    expect(boxStudioModule.exportSummary(setFrontStyle(DEFAULT_BOX, 'block'))).toMatchObject({ partCount: 2, partLabels: ['tray', 'letters'] });
  });
});
