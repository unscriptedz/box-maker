import type { ComponentType } from 'react';
import type { GeneratorDescriptor } from '../generators/types';
import type { DesignStorage, DesignFileCodec } from '../designs/types';
import type { EditableSurface } from '../components/viewport-editing';

export interface EditorReset {
  revision: number;
  reason: 'new' | 'load' | 'import' | 'defaults' | 'history';
}

export interface GeneratorEditorProps<P extends object> {
  parameters: P;
  onChange: (parameters: P) => void;
  onEditStart?: () => void;
  onEditEnd?: () => void;
  onValidity: (field: string, invalid: boolean) => void;
  invalidFields: ReadonlySet<string>;
  reset: EditorReset;
  error: string | null;
  busy: boolean;
  hasMesh: boolean;
  onResetDefaults: () => void;
  resetDisabled: boolean;
  selectedSurfaceId?: string | null;
}

export interface DesignSummaryRow {
  label: string;
  value: string;
  detail?: string;
}

export interface ExportSummary {
  partCount: number;
  properties: readonly DesignSummaryRow[];
  /** Labels of separately exported parts, so their buttons stay visible while no mesh is ready. */
  partLabels?: readonly string[];
}

export interface GeneratorLayoutProps<P> {
  parameters: P;
  error: string | null;
  disabled: boolean;
  onChange: (parameters: P) => void;
  onEditStart: () => void;
  onEditEnd: () => void;
  onEditCancel: () => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

/** React presentation stays separate from the worker-safe generator definition. */
export interface StudioModule<P extends object> {
  generator: GeneratorDescriptor<P>;
  /** Design type name shown in My designs, New design and import review. */
  label: string;
  /** One plain sentence describing what this design type makes. */
  description: string;
  storage: DesignStorage<P>;
  files: DesignFileCodec<P>;
  defaultName: string;
  untitledName: string;
  filename: string;
  backToEditorLabel: string;
  Editor: ComponentType<GeneratorEditorProps<P>>;
  Layout?: ComponentType<GeneratorLayoutProps<P>>;
  history?: boolean;
  viewportEditing?: {
    surfaces: (parameters: P) => readonly EditableSurface[];
    move: (parameters: P, id: string, position: number) => P;
    act?: (parameters: P, id: string, action: string) => { parameters: P; selectedId: string | null };
  };
  formatFieldError: (fields: ReadonlySet<string>) => string | null;
  Thumbnail: ComponentType<{ parameters: P }>;
  summaryRows: (parameters: P) => readonly DesignSummaryRow[];
  measurements: (parameters: P) => readonly [number, number, number];
  exportSummary: (parameters: P) => ExportSummary;
  help: { eyebrow: string; title: string; Content: ComponentType };
  viewport: { ariaLabel: string; loadingTitle: string };
}
