import type { ComponentType } from 'react';
import type { GeneratorDescriptor } from '../generators/types';
import type { DesignStorage, DesignFileCodec } from '../designs/types';
import type { EditableSurface, ModelLabel, ViewportHint } from '../components/viewport-editing';
import type { GeometryMesh } from '../geometry/types';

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
  /** The current step, for modules with steps. */
  step?: string;
  onStepChange?: (id: string) => void;
  /** The current printable mesh, or null while it is building or invalid. */
  mesh?: GeometryMesh | null;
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

/** One step of a step-by-step studio. */
export interface StudioStep<P> {
  id: string;
  label: string;
  /** The 3D model, or the top-down Layout in its place. */
  view: 'model' | 'plan';
  /** Show the export panel on this step. */
  exports?: boolean;
  /** The 3D view can be dragged to edit the design on this step. */
  edits?: boolean;
  /** Why this step cannot be used for these parameters, or null when it can. */
  unavailable?: (parameters: P) => string | null;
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
  /** Offer Copy link and open design links (a design in the URL hash). */
  shareLinks?: boolean;
  /** Step-by-step studios show a step bar with Back and Next. */
  steps?: readonly StudioStep<P>[];
  /** A short name for this design in My designs; the label is used when absent. */
  describe?: (parameters: P) => string;
  /** Rewords geometry errors in this design type's own terms. */
  formatError?: (message: string, parameters: P) => string;
  viewportEditing?: {
    /** Gesture help under the 3D view; the divider wording is used when absent. */
    hint?: ViewportHint;
    surfaces: (parameters: P, step?: string) => readonly EditableSurface[];
    move: (parameters: P, id: string, position: number) => P;
    act?: (parameters: P, id: string, action: string) => { parameters: P; selectedId: string | null };
  };
  /** Measurements drawn beside the 3D model on the current step. */
  viewportLabels?: (parameters: P, step?: string) => readonly ModelLabel[];
  formatFieldError: (fields: ReadonlySet<string>) => string | null;
  Thumbnail: ComponentType<{ parameters: P }>;
  summaryRows: (parameters: P) => readonly DesignSummaryRow[];
  measurements: (parameters: P) => readonly [number, number, number];
  exportSummary: (parameters: P) => ExportSummary;
  help: { eyebrow: string; title: string; Content: ComponentType };
  viewport: { ariaLabel: string; loadingTitle: string };
}
