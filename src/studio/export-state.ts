export type ExportPhase = 'generating' | 'ready' | 'invalid' | 'blocked' | 'error';
export type FileOperation = 'import' | 'stl' | 'json' | null;

export interface ExportReadinessInput {
  fieldError: string | null;
  geometryError: string | null;
  generating: boolean;
  hasMesh: boolean;
  operation: FileOperation;
  reviewingImport: boolean;
  reviewingReset?: boolean;
  editingLayout?: boolean;
  exportError: string | null;
}

export interface ExportReadiness {
  phase: ExportPhase;
  label: string;
  message: string;
  canExport: boolean;
}

/** Presentation only: the existing geometry and file-operation gates still apply. */
export function getExportReadiness(input: ExportReadinessInput): ExportReadiness {
  if (input.fieldError) return { phase: 'invalid', label: 'Invalid configuration', message: input.fieldError, canExport: false };
  if (input.geometryError) return { phase: 'error', label: 'Error', message: input.geometryError, canExport: false };
  if (input.editingLayout) return { phase: 'blocked', label: 'Moving divider', message: 'Release the divider to finish your edit, or press Escape to cancel.', canExport: false };
  if (input.generating) return { phase: 'generating', label: 'Generating', message: 'Calculating the current design. Exports will be available when geometry is ready.', canExport: false };
  if (input.reviewingReset) return { phase: 'blocked', label: 'Export blocked', message: 'Confirm or cancel Reset to Defaults before exporting.', canExport: false };
  if (input.reviewingImport) return { phase: 'blocked', label: 'Export blocked', message: 'Finish or cancel the import review to export the current design.', canExport: false };
  if (input.operation) {
    const message = input.operation === 'import' ? 'Opening and checking a design file.' : input.operation === 'stl' ? 'Exporting the current STL.' : 'Exporting the editable design JSON.';
    return { phase: 'blocked', label: 'Export blocked', message: `${message} Please wait for this operation to finish.`, canExport: false };
  }
  if (!input.hasMesh) return { phase: 'blocked', label: 'Export blocked', message: 'No printable geometry is available yet.', canExport: false };
  // A download failure does not invalidate the current solid: allow a retry.
  if (input.exportError) return { phase: 'error', label: 'Error', message: input.exportError, canExport: true };
  return { phase: 'ready', label: 'Geometry ready', message: 'Current CAD geometry is available for export.', canExport: true };
}
