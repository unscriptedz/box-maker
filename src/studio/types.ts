import type { ComponentType } from 'react';
import type { GeneratorDescriptor } from '../generators/types';
import type { DesignStorage, DesignFileCodec } from '../designs/types';

export interface EditorReset {
  revision: number;
  reason: 'new' | 'load' | 'import' | 'defaults';
}

export interface GeneratorEditorProps<P extends object> {
  parameters: P;
  onChange: (parameters: P) => void;
  onValidity: (field: string, invalid: boolean) => void;
  invalidFields: ReadonlySet<string>;
  reset: EditorReset;
  error: string | null;
  busy: boolean;
  hasMesh: boolean;
  onResetDefaults: () => void;
  resetDisabled: boolean;
}

export interface DesignSummaryRow {
  label: string;
  value: string;
  detail?: string;
}

export interface ExportSummary {
  partCount: number;
  properties: readonly DesignSummaryRow[];
}

/** React presentation stays separate from the worker-safe generator definition. */
export interface StudioModule<P extends object> {
  generator: GeneratorDescriptor<P>;
  storage: DesignStorage<P>;
  files: DesignFileCodec<P>;
  defaultName: string;
  untitledName: string;
  filename: string;
  backToEditorLabel: string;
  Editor: ComponentType<GeneratorEditorProps<P>>;
  formatFieldError: (fields: ReadonlySet<string>) => string | null;
  Thumbnail: ComponentType<{ parameters: P }>;
  summaryRows: (parameters: P) => readonly DesignSummaryRow[];
  measurements: (parameters: P) => readonly [number, number, number];
  exportSummary: (parameters: P) => ExportSummary;
  help: { eyebrow: string; title: string; Content: ComponentType };
  viewport: { ariaLabel: string; loadingTitle: string };
}
