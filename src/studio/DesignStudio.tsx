import { useEffect, useReducer, useRef, useState } from 'react';
import { version } from '../../package.json';
import { AlertCircle, ArrowRight, Box, Check, CheckCheck, ChevronRight, CircleHelp, FolderOpen, Grid2X2, LoaderCircle, Maximize2, Minimize2, PackageOpen, Pencil, Plus, RotateCcw, Save, Trash2, Upload, WifiOff, X, Settings2, Scan, Undo2, Redo2, ArrowLeft } from 'lucide-react';
import { Viewport } from '../components/Viewport';
import { useGeometry } from '../hooks/useGeometry';
import { downloadStl } from '../export';
import { chooseDesignFile, downloadDesignJson, validateDesignGeometry } from '../design-io';
import type { Draft, EditableDesign, StoredDesign } from '../designs/types';
import type { GeometryPart } from '../geometry/types';
import type { DesignSummaryRow, EditorReset, StudioModule } from './types';
import { ExportPanel } from './ExportPanel';
import { getExportReadiness, type FileOperation } from './export-state';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/ui/StatusBadge';
import { nextStep, previousStep } from './steps';
import { readShareHash, shareUrl } from './share-link';
import { canUndo, createHistory, historyReducer } from './history';
import type { ViewportInteraction } from '../components/viewport-editing';
import { decodeDesignFile, hasUnsavedWork, loadLibrary, type AnyStudioModule, type LibraryEntry, type StudioArrival, type StudioWorkspace } from './workspace';

const formatNumber = (number: number, digits = 1) => new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(number);

interface StudioProps<P extends object> {
  module: StudioModule<P>;
  workspace: StudioWorkspace;
  initialDraft?: Draft<P>;
  initialToast?: string;
}

interface Confirmation {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}

export function DesignStudio<P extends object>(props: StudioProps<P>) {
  // A generator owns its draft, saved identity, editor state and worker. Changing
  // generators starts a separate session; loading a design in one does not.
  return <StudioSession key={props.module.generator.id} {...props} />;
}

function StudioSession<P extends object>({ module, workspace, initialDraft, initialToast }: StudioProps<P>) {
  const Editor = module.Editor;
  const Layout = module.Layout;
  const HelpContent = module.help.Content;
  const [initial] = useState(() => initialDraft ?? module.storage.loadDraft());
  const [history, dispatchHistory] = useReducer(historyReducer<P>, initial?.parameters ?? module.generator.createDefaultParameters(), createHistory<P>);
  const parameters = history.present;
  const setParameters = (value: P) => dispatchHistory({ type: 'change', value, record: Boolean(module.history) });
  const resetParameters = (value: P) => dispatchHistory({ type: 'reset', value });
  const [name, setName] = useState(initial?.name ?? module.defaultName);
  const [designId, setDesignId] = useState<string | null>(initial?.id ?? null);
  const [invalidFields, setInvalidFields] = useState<Set<string>>(new Set());
  const [editorReset, setEditorReset] = useState<EditorReset>({ revision: 0, reason: 'new' });
  const [gridVisible, setGridVisible] = useState(true);
  const [editingLayout, setEditingLayout] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const editSource = useRef<'layout' | 'viewport' | null>(null);
  const viewportEditBase = useRef<P | null>(null);
  const [resetToken, setResetToken] = useState(0);
  const [fitToken, setFitToken] = useState(0);
  const [geometryRevision, setGeometryRevision] = useState(0);
  const [resetDefaultsOpen, setResetDefaultsOpen] = useState(false);
  const [library, setLibrary] = useState<LibraryEntry[]>(() => loadLibrary(workspace.modules));
  const savedDesigns = library.filter((entry) => entry.module.generator.id === module.generator.id).map((entry) => entry.design as StoredDesign<P>);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exportingJson, setExportingJson] = useState(false);
  const [exportError, setExportError] = useState<{ key: string; message: string } | null>(null);
  const [pendingImport, setPendingImport] = useState<{ module: AnyStudioModule; design: EditableDesign<unknown>; source?: string } | null>(null);
  const [toast, setToast] = useState<{ text: string; error?: boolean; source?: 'draft' | 'library' } | null>(() => initialToast ? { text: initialToast } : null);
  const [manualLink, setManualLink] = useState<string | null>(null);
  const linkImport = useRef<'unread' | 'reading' | 'review'>('unread');
  const [saved, setSaved] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);
  const [draftFailed, setDraftFailed] = useState(false);
  const dimensions = module.measurements(parameters);
  const viewportRef = useRef<HTMLDivElement>(null);
  const { mesh, busy, error: rawError } = useGeometry(module.generator.id, parameters, geometryRevision, editingLayout);
  const error = rawError && module.formatError ? module.formatError(rawError, parameters) : rawError;
  const steps = module.steps;
  const [stepId, setStepId] = useState(() => steps?.[0].id);
  // A step these parameters cannot use falls back to the first step.
  const currentStep = steps?.find((step) => step.id === stepId && !step.unavailable?.(parameters)) ?? steps?.[0];
  // On a plan step the Layout replaces the 3D view, which stays mounted.
  const planView = currentStep?.view === 'plan';
  const previous = steps && currentStep ? previousStep(steps, parameters, currentStep.id) : null;
  const next = steps && currentStep ? nextStep(steps, parameters, currentStep.id) : null;
  const fieldError = invalidFields.size ? module.formatFieldError(invalidFields) || 'Enter valid values in the highlighted fields.' : null;
  const effectiveError = fieldError ?? error;
  const fileOperationBusy = importing || exporting || exportingJson;
  const exportKey = JSON.stringify({ name, parameters });
  const operation: FileOperation = importing ? 'import' : exporting ? 'stl' : exportingJson ? 'json' : null;
  const readiness = getExportReadiness({
    fieldError, geometryError: error, generating: busy, hasMesh: Boolean(mesh), operation,
    reviewingImport: Boolean(pendingImport), exportError: exportError?.key === exportKey ? exportError.message : null,
    reviewingReset: resetDefaultsOpen, editingLayout,
  });
  const canExport = readiness.canExport;
  const currentMesh = !busy && !effectiveError && !editingLayout ? mesh : null;
  const layoutBlocked = fileOperationBusy || Boolean(pendingImport) || resetDefaultsOpen || libraryOpen || helpOpen || newOpen || Boolean(confirmation);
  const historyBlocked = layoutBlocked || editingLayout;
  const editTargets = module.viewportEditing?.surfaces(parameters, currentStep?.id) ?? [];
  // Step-by-step studios edit in 3D only on the steps that say so; elsewhere the view just orbits.
  const viewportInteraction: ViewportInteraction | undefined = module.viewportEditing && (!steps || currentStep?.edits) ? {
    surfaces: editTargets, hint: module.viewportEditing.hint, selectedId, onSelect: setSelectedId,
    disabled: layoutBlocked || Boolean(effectiveError) || !mesh || (busy && editSource.current !== 'viewport') || editSource.current === 'layout',
    onStart: (id) => {
      if (historyBlocked || effectiveError || busy || !mesh || !editTargets.some((target) => target.id === id)) return false;
      editSource.current = 'viewport'; viewportEditBase.current = parameters;
      dispatchHistory({ type: 'begin' }); setEditingLayout(true); setSelectedId(id);
      return true;
    },
    onMove: (id, position) => {
      if (editSource.current !== 'viewport' || !viewportEditBase.current) return;
      setParameters(module.viewportEditing!.move(viewportEditBase.current, id, position));
    },
    onEnd: () => { editSource.current = null; viewportEditBase.current = null; dispatchHistory({ type: 'end' }); setEditingLayout(false); },
    onCancel: () => { editSource.current = null; viewportEditBase.current = null; dispatchHistory({ type: 'cancel' }); setEditingLayout(false); },
    onAction: (id, action) => {
      if (historyBlocked || effectiveError || busy || !mesh || !module.viewportEditing?.act) return;
      const result = module.viewportEditing.act(parameters, id, action);
      setParameters(result.parameters); setSelectedId(result.selectedId);
    },
  } : undefined;
  useEffect(() => {
    if (selectedId && !editTargets.some(({ id }) => id === selectedId)) setSelectedId(null);
  }, [parameters, selectedId]);
  const applyHistory = (type: 'undo' | 'redo') => {
    if (historyBlocked) return;
    dispatchHistory({ type });
    setInvalidFields(new Set());
    setEditorReset((current) => ({ revision: current.revision + 1, reason: 'history' }));
    setExportError(null);
  };

  useEffect(() => {
    if (!module.history || historyBlocked) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      // Preserve native text-field undo while someone is typing.
      if (target instanceof HTMLElement && (target.closest('input, textarea, select') || target.isContentEditable)) return;
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      event.preventDefault();
      const redo = key === 'y' || event.shiftKey;
      if (redo ? history.future.length > 0 : canUndo(history)) applyHistory(redo ? 'redo' : 'undo');
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [module.history, historyBlocked, history]);

  /** Keep this design as its type's draft and show another design type. */
  const leaveFor = (id: string, arrival?: StudioArrival) => {
    const draft = { name, parameters, id: designId };
    // Flush a valid draft before unmounting, including the autosave delay. An
    // invalid or unfinished one keeps the last valid stored draft instead.
    if (!busy && mesh && !effectiveError && !editingLayout) {
      try { module.storage.saveDraft(draft); }
      catch {
        // App retains this snapshot in memory even when persistence is unavailable.
        // The normal draft-status flow reports storage failures in either studio.
      }
    }
    workspace.open(draft, id, arrival);
  };

  const switchGenerator = (id: string) => {
    if (id === module.generator.id || busy || effectiveError || historyBlocked || !mesh) return;
    leaveFor(id);
  };

  const refreshLibrary = () => setLibrary(loadLibrary(workspace.modules));
  const displayName = name.trim() || module.untitledName;
  const currentUnsaved = invalidFields.size > 0 || hasUnsavedWork(module, { name, parameters, id: designId }, savedDesigns);

  /** What replacing the editor of `target` would discard. Another design
   * type keeps this design as its draft and replaces only its own draft. */
  const discardedBy = (target: AnyStudioModule): string[] => {
    if (target.generator.id === module.generator.id) return currentUnsaved ? [`your unsaved changes to “${displayName}”`] : [];
    const lost = invalidFields.size ? [`the unfinished entries in “${displayName}”`] : [];
    const draft = workspace.draftFor(target.generator.id);
    if (draft && hasUnsavedWork(target, draft, target.storage.loadDesigns())) lost.push(`your unsaved ${target.label} draft “${draft.name.trim() || target.untitledName}”`);
    return lost;
  };
  const discardSentence = (lost: string[]) => {
    const items = lost.join(' and ');
    return `${items[0].toUpperCase()}${items.slice(1)} will be discarded. Designs saved in My designs are not affected.`;
  };

  /** Run `action` now, or after confirmation when it would discard work. */
  const replaceEditor = (target: AnyStudioModule, confirmLabel: string, action: () => void) => {
    const lost = discardedBy(target);
    if (!lost.length) { action(); return; }
    setConfirmation({ title: 'Discard unsaved changes?', message: discardSentence(lost), confirmLabel, cancelLabel: 'Keep editing', onConfirm: action });
  };

  useEffect(() => {
    setDraftSaved(false);
    setDraftFailed(false);
    if (effectiveError || busy || !mesh || editingLayout) return;
    const timeout = setTimeout(() => {
      try {
        module.storage.saveDraft({ name, parameters, id: designId });
        setDraftSaved(true);
        setDraftFailed(false);
        setToast((current) => current?.source === 'draft' ? null : current);
      } catch {
        setDraftSaved(false);
        setDraftFailed(true);
        // Background autosave must not hide the result of an explicit action,
        // including a library write failure or a save with only draft failure.
        setToast((current) => current?.error ? current : {
          text: 'Draft autosave failed. Local storage is full or unavailable. Export design JSON to keep an editable copy.',
          error: true,
          source: 'draft',
        });
      }
    }, 600);
    return () => clearTimeout(timeout);
  }, [name, parameters, designId, effectiveError, busy, mesh, editingLayout]);

  useEffect(() => { setSaved(false); }, [name, parameters, invalidFields]);

  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    if (!libraryOpen && !helpOpen && !pendingImport && !resetDefaultsOpen && !newOpen && !confirmation) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const dialog = document.querySelector<HTMLElement>('[role="dialog"], [role="alertdialog"]');
    const getFocusable = () => dialog?.querySelectorAll<HTMLButtonElement>('button:not(:disabled), input, a[href]');
    getFocusable()?.[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      // A confirmation closes alone, returning to the dialog it was opened from.
      if (event.key === 'Escape') {
        if (confirmation) setConfirmation(null);
        else { setLibraryOpen(false); setHelpOpen(false); setPendingImport(null); setResetDefaultsOpen(false); setNewOpen(false); }
      }
      if (event.key !== 'Tab') return;
      const elements = getFocusable();
      if (!elements?.length) return;
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('keydown', onKeyDown); document.body.style.overflow = previousOverflow; if (previousFocus instanceof HTMLElement) previousFocus.focus(); };
  }, [libraryOpen, helpOpen, pendingImport, resetDefaultsOpen, newOpen, confirmation]);

  const updateValidity = (field: string, invalid: boolean) => setInvalidFields((current) => {
    if (current.has(field) === invalid) return current;
    const next = new Set(current);
    if (invalid) next.add(field); else next.delete(field);
    return next;
  });

  const save = () => {
    if (effectiveError || busy || !mesh || resetDefaultsOpen || editingLayout) return;
    const randomId = () => typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
    // New IDs are unique across every library, not only this design type's.
    const used = new Set(loadLibrary(workspace.modules).map((entry) => entry.design.id));
    let id = designId ?? randomId();
    while (!designId && used.has(id)) id = randomId();
    try {
      module.storage.saveDesign({ id, name: name.trim() || module.untitledName, parameters: { ...parameters }, updatedAt: new Date().toISOString() });
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : 'Local storage is full or unavailable.';
      setToast({ text: `Design not saved to your local library. ${detail} Export design JSON to keep an editable copy.`, error: true, source: 'library' });
      return;
    }
    setDesignId(id);
    refreshLibrary();
    setSaved(true);
    try {
      module.storage.saveDraft({ id, name, parameters });
      setDraftSaved(true);
      setDraftFailed(false);
      setToast({ text: 'Design saved to your local library.' });
    } catch {
      setDraftSaved(false);
      setDraftFailed(true);
      setToast({ text: 'Design saved to your library, but the current draft could not be saved.', error: true, source: 'draft' });
    }
  };

  /** Export the whole mesh, or one printable part of a multi-part design. */
  const exportStl = async (part?: GeometryPart) => {
    if (!mesh || !canExport) return;
    setExportError(null);
    setExporting(true);
    try { if (await downloadStl(part?.mesh ?? mesh, name.trim() || module.filename, part?.filename)) setToast({ text: `${part ? `${part.label[0].toUpperCase()}${part.label.slice(1)} STL` : 'STL'} exported. Ready for your slicer.` }); }
    catch (cause) {
      const message = `STL not exported. ${cause instanceof Error ? cause.message : 'Please try again.'}`;
      setExportError({ key: exportKey, message });
      setToast({ text: message, error: true });
    }
    finally { setExporting(false); }
  };

  const importDesign = async () => {
    if (fileOperationBusy || pendingImport || resetDefaultsOpen || editingLayout) return;
    setImporting(true);
    try {
      const text = await chooseDesignFile();
      if (text === null) return;
      const incoming = decodeDesignFile(workspace.modules, text);
      await validateDesignGeometry(incoming.module.generator.id, incoming.design.parameters);
      setLibraryOpen(false);
      setHelpOpen(false);
      setNewOpen(false);
      setPendingImport(incoming);
    } catch (cause) {
      setToast({ text: cause instanceof Error ? `Design not imported. ${cause.message}` : 'Design not imported. The file could not be opened.', error: true });
    } finally { setImporting(false); }
  };

  const clearShareHash = () => window.history.replaceState(null, '', `${location.pathname}${location.search}`);

  // A design link in the address opens through the same review as Import design.
  useEffect(() => {
    if (!module.shareLinks || linkImport.current !== 'unread') return;
    const contents = readShareHash(location.hash);
    if (contents === null) return;
    linkImport.current = 'reading';
    (async () => {
      try {
        const incoming = decodeDesignFile(workspace.modules, contents);
        await validateDesignGeometry(incoming.module.generator.id, incoming.design.parameters);
        linkImport.current = 'review';
        setPendingImport(incoming);
      } catch (cause) {
        setToast({ text: `Link not opened. ${cause instanceof Error ? cause.message : 'The link could not be read.'}`, error: true });
        clearShareHash();
      }
    })();
  }, []);

  // Closing the review, by confirming or cancelling, finishes opening the link.
  useEffect(() => {
    if (pendingImport || linkImport.current !== 'review') return;
    linkImport.current = 'unread';
    clearShareHash();
  }, [pendingImport]);

  const copyLink = async () => {
    if (!canExport) return;
    let link: string;
    try { link = shareUrl(location, module.files.encode({ name: name.trim() ? name : module.untitledName, parameters: { ...parameters } })); }
    catch (cause) { setToast({ text: `Link not copied. ${cause instanceof Error ? cause.message : 'Please try again.'}`, error: true }); return; }
    try {
      await navigator.clipboard.writeText(link);
      setManualLink(null);
      setToast({ text: 'Link copied. Anyone with it can open this design.' });
    } catch {
      setManualLink(link);
      setToast({ text: 'The link could not be copied automatically. Copy it from the Design link field.', error: true });
    }
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    const toast = 'Design imported into the editor. Use Save design to add it to your library.';
    if (pendingImport.module.generator.id !== module.generator.id) {
      // This studio unmounts, so its effect will not clear a design link's hash.
      if (linkImport.current === 'review') clearShareHash();
      leaveFor(pendingImport.module.generator.id, { draft: { name: pendingImport.design.name, parameters: pendingImport.design.parameters, id: null }, toast });
      return;
    }
    setName(pendingImport.design.name);
    resetParameters({ ...pendingImport.design.parameters as P });
    setDesignId(null);
    setInvalidFields(new Set());
    setEditorReset((current) => ({ revision: current.revision + 1, reason: 'import' }));
    setResetToken((value) => value + 1);
    setPendingImport(null);
    setToast({ text: toast });
  };

  const exportDesignJson = async () => {
    if (!canExport) return;
    const snapshot: EditableDesign<P> = { name: name.trim() ? name : module.untitledName, parameters: { ...parameters } };
    setExportError(null);
    setExportingJson(true);
    try {
      if (await downloadDesignJson(snapshot, module.files)) setToast({ text: 'Editable design JSON exported.' });
    } catch (cause) {
      const message = cause instanceof Error ? `Design JSON not exported. ${cause.message}` : 'Design JSON not exported. Please try again.';
      setExportError({ key: exportKey, message });
      setToast({ text: message, error: true });
    } finally { setExportingJson(false); }
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (viewportRef.current?.requestFullscreen) await viewportRef.current.requestFullscreen();
      else setToast({ text: 'Fullscreen is unavailable in this window.' });
    } catch { setToast({ text: 'Fullscreen is unavailable in this window.' }); }
  };

  const load = (design: StoredDesign<P>) => {
    resetParameters({ ...design.parameters });
    setName(design.name);
    setDesignId(design.id);
    setInvalidFields(new Set());
    setEditorReset((current) => ({ revision: current.revision + 1, reason: 'load' }));
    setLibraryOpen(false);
    setResetToken((value) => value + 1);
    setToast({ text: `Opened “${design.name}”.` });
  };

  const newDesign = () => {
    resetParameters(module.generator.createDefaultParameters());
    setName(module.untitledName);
    setDesignId(null);
    setInvalidFields(new Set());
    setEditorReset((current) => ({ revision: current.revision + 1, reason: 'new' }));
    setStepId(steps?.[0].id);
    setLibraryOpen(false);
    setResetToken((value) => value + 1);
  };

  const openEntry = (entry: LibraryEntry) => {
    const { module: target, design } = entry;
    replaceEditor(target, 'Discard and open', () => {
      setLibraryOpen(false);
      if (target.generator.id === module.generator.id) load(design as StoredDesign<P>);
      else leaveFor(target.generator.id, { draft: { name: design.name, parameters: design.parameters, id: design.id }, toast: `Opened “${design.name}”.` });
    });
  };

  const startNew = (target: AnyStudioModule) => {
    setNewOpen(false);
    replaceEditor(target, 'Discard and start new', () => {
      if (target.generator.id === module.generator.id) newDesign();
      else leaveFor(target.generator.id, { draft: { name: target.untitledName, parameters: target.generator.createDefaultParameters(), id: null }, toast: `New ${target.label} started.` });
    });
  };

  const deleteEntry = ({ module: owner, design }: LibraryEntry) => {
    // Each library deletes only its own record, even when another library uses the same ID.
    try { owner.storage.deleteDesign(design.id); }
    catch { setToast({ text: 'Couldn’t remove this design.', error: true }); return; }
    refreshLibrary();
    if (owner.generator.id === module.generator.id && designId === design.id) setDesignId(null);
    setToast({ text: 'Design removed from your library.' });
  };

  const restoreDefaults = () => {
    resetParameters(module.generator.createDefaultParameters());
    // Keep the name, but detach the saved identity so a subsequent Save cannot
    // overwrite a library design merely because its editor was reset.
    setDesignId(null);
    setInvalidFields(new Set());
    setEditorReset((current) => ({ revision: current.revision + 1, reason: 'defaults' }));
    setGeometryRevision((value) => value + 1);
    setResetToken((value) => value + 1);
    setExportError(null);
    setSaved(false);
    setResetDefaultsOpen(false);
    setToast({ text: 'Default settings restored as an unsaved draft. Saved library designs were kept.' });
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <a className="brand" href="#" aria-label="Formbox home" onClick={(event) => event.preventDefault()}><span className="brand-mark"><Box size={24} strokeWidth={1.7} /></span><span>formbox<span className="brand-period">.</span></span></a>
        <div className="document-heading">
          <label className="design-name"><input aria-label="Design name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} onBlur={() => { if (!name.trim()) setName(module.untitledName); }} /><Pencil size={13} aria-hidden="true" /></label>
          <span className="draft-state">{draftSaved ? <CheckCheck size={14} /> : <span className="draft-dot" />}{draftSaved ? 'Saved on this device' : draftFailed ? 'Draft not saved' : 'Unsaved changes'}</span>
        </div>
        <div className="document-actions" role="group" aria-label="Design actions">
          <Button onClick={() => { if (workspace.modules.length > 1) setNewOpen(true); else startNew(module); }} disabled={fileOperationBusy || Boolean(pendingImport) || resetDefaultsOpen || editingLayout}><Plus size={16} />New design</Button>
          <Button onClick={save} disabled={!mesh || busy || Boolean(effectiveError) || resetDefaultsOpen || editingLayout}>{saved ? <Check size={16} /> : <Save size={16} />}{saved ? 'Saved' : 'Save design'}</Button>
          <Button aria-label="Import design" aria-busy={importing} disabled={fileOperationBusy || Boolean(pendingImport) || resetDefaultsOpen || editingLayout} onClick={importDesign}>{importing ? <LoaderCircle size={16} className="spin" /> : <Upload size={16} />}<span>Import design</span></Button>
          {importing && <span className="sr-only" role="status">Opening and checking the design…</span>}
        </div>
        <nav className="header-nav" aria-label="Main navigation">
          <button className="nav-button" onClick={() => { refreshLibrary(); setLibraryOpen(true); }}><FolderOpen size={16} />My designs{library.length > 0 && <span className="count-badge">{library.length}</span>}</button>
          <button className="icon-button help-button" aria-label="How to use Formbox" onClick={() => setHelpOpen(true)}><CircleHelp size={19} /></button>
        </nav>
      </header>

      <main className="workspace">
        {(workspace.modules.length > 1 || module.history || steps) && <div className="studio-mode-bar">
          {workspace.modules.length > 1 && <label className="generator-picker"><span>Design type</span><select aria-label="Design type" value={module.generator.id} disabled={busy || Boolean(effectiveError) || historyBlocked || !mesh} onChange={(event) => switchGenerator(event.target.value)}>{workspace.modules.map(({ generator, label }) => <option key={generator.id} value={generator.id}>{label}</option>)}</select></label>}
          {steps && currentStep && <div className="step-bar">
            <nav className="steps" aria-label="Steps"><ol>{steps.map((step, index) => {
              const reason = step.unavailable?.(parameters) ?? null;
              return <li key={step.id}><button type="button" className="step-button" aria-current={step.id === currentStep.id ? 'step' : undefined} disabled={Boolean(reason)} title={reason ?? undefined} onClick={() => setStepId(step.id)}><span className="step-number" aria-hidden="true">{index + 1}</span>{step.label}</button></li>;
            })}</ol></nav>
            <div className="step-moves" role="group" aria-label="Move between steps">
              <Button disabled={!previous} onClick={() => { if (previous) setStepId(previous); }}><ArrowLeft size={15} aria-hidden="true" />Back</Button>
              <Button variant="primary" disabled={!next} onClick={() => { if (next) setStepId(next); }}>Next<ArrowRight size={15} aria-hidden="true" /></Button>
            </div>
          </div>}
          {module.history && <div className="history-actions" role="group" aria-label="Edit history"><Button aria-label="Undo" title="Undo (Ctrl+Z)" disabled={historyBlocked || !canUndo(history)} onClick={() => applyHistory('undo')}><Undo2 size={15} />Undo</Button><Button aria-label="Redo" title="Redo (Ctrl+Shift+Z or Ctrl+Y)" disabled={historyBlocked || !history.future.length} onClick={() => applyHistory('redo')}><Redo2 size={15} />Redo</Button></div>}
        </div>}
        <nav className="studio-mobile-nav" aria-label="Workspace sections"><a href="#design-preview"><Box size={15} />3D view</a><a href="#model-settings"><Settings2 size={15} />Model settings</a></nav>
        <div className="editor-layout">
          <Editor selectedSurfaceId={selectedId} parameters={parameters} onChange={setParameters} onEditStart={module.history ? () => dispatchHistory({ type: 'begin' }) : undefined} onEditEnd={module.history ? () => dispatchHistory({ type: 'end' }) : undefined} onValidity={updateValidity} invalidFields={invalidFields} reset={editorReset} error={effectiveError} busy={busy} hasMesh={Boolean(mesh)} onResetDefaults={() => setResetDefaultsOpen(true)} resetDisabled={fileOperationBusy || Boolean(pendingImport) || resetDefaultsOpen || editingLayout} step={currentStep?.id} onStepChange={setStepId} mesh={currentMesh} />

          <section className="preview-panel" id="design-preview" tabIndex={-1} aria-label="Design preview">
            <div className="preview-topbar"><div><span className="preview-title">{planView ? <Grid2X2 size={16} aria-hidden="true" /> : <Box size={16} aria-hidden="true" />}<span className="preview-title-text">{planView ? 'Top-down plan' : '3D workspace'}</span></span>{steps && <StatusBadge className="geometry-status" tone={readiness.phase === 'ready' ? 'ready' : readiness.phase === 'error' || readiness.phase === 'invalid' ? 'danger' : 'warning'}><span data-testid="geometry-status">{readiness.label}</span></StatusBadge>}</div>{!planView && <div className="preview-tools"><button className={gridVisible ? 'active' : ''} title="Toggle floor grid" aria-label="Toggle floor grid" aria-pressed={gridVisible} onClick={() => setGridVisible((value) => !value)}><Grid2X2 size={16} /></button><span /><button className="fit-model" title="Fit Model: frame the current object without changing the viewing angle" aria-label="Fit Model" disabled={!mesh || busy || Boolean(effectiveError)} onClick={() => setFitToken((value) => value + 1)}><Scan size={16} /><span className="fit-label-desktop">Fit Model</span><span className="fit-label-mobile">Fit</span></button><button title="Reset view" aria-label="Reset view" onClick={() => setResetToken((value) => value + 1)}><RotateCcw size={16} /></button><button title="Fullscreen preview" aria-label="Fullscreen preview" onClick={toggleFullscreen}><Maximize2 size={16} /></button></div>}</div>
            <div className={Layout && !steps ? 'preview-views has-layout' : 'preview-views'}>
              {Layout && (!steps || planView) && <Layout parameters={parameters} error={fieldError} disabled={layoutBlocked || editSource.current === 'viewport'} onChange={setParameters} selectedId={selectedId} onSelect={setSelectedId}
                onEditStart={() => { editSource.current = 'layout'; dispatchHistory({ type: 'begin' }); setEditingLayout(true); }}
                onEditEnd={() => { editSource.current = null; dispatchHistory({ type: 'end' }); setEditingLayout(false); }}
                onEditCancel={() => { editSource.current = null; dispatchHistory({ type: 'cancel' }); setEditingLayout(false); }} />}
              <div className="viewport" ref={viewportRef} style={planView ? { display: 'none' } : undefined}><button className="fullscreen-exit" onClick={toggleFullscreen}><Minimize2 size={15} />Exit fullscreen</button><Viewport mesh={effectiveError ? null : mesh} busy={busy} error={effectiveError} gridVisible={gridVisible} resetToken={resetToken} fitToken={fitToken} ariaLabel={module.viewport.ariaLabel} loadingTitle={module.viewport.loadingTitle} interaction={viewportInteraction} labels={module.viewportLabels?.(parameters, currentStep?.id)} /><div className="viewport-measurement">{formatNumber(dimensions[0])}<span>×</span>{formatNumber(dimensions[1])}<span>×</span>{formatNumber(dimensions[2])}<small>mm</small></div></div>
            </div>
            {(!steps || currentStep?.exports) && <ExportPanel readiness={readiness} currentMesh={currentMesh} summary={module.exportSummary(parameters)} operation={operation} onExportStl={() => exportStl()} onExportPart={exportStl} onExportJson={exportDesignJson} onCopyLink={module.shareLinks && !('__TAURI_INTERNALS__' in window) ? copyLink : undefined} manualLink={manualLink} />}
          </section>
        </div>
        <footer className="app-footer"><span><WifiOff size={12} /> Your ideas stay on your device.</span><span>formbox <small>v{version}</small></span></footer>
      </main>

      {toast && <div role="status" className={`toast ${toast.error ? 'toast-error' : ''}`}><span>{toast.error ? <CircleHelp size={17} /> : <Check size={17} />}{toast.text}</span><button aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={15} /></button></div>}
      {libraryOpen && !confirmation && <div className="modal-backdrop" onClick={() => setLibraryOpen(false)}><section className="modal library-modal" role="dialog" aria-modal="true" aria-labelledby="library-title" onClick={(event) => event.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">A LITTLE COLLECTION OF POSSIBILITIES</span><h2 id="library-title">My designs<span>.</span></h2></div><button className="icon-button" aria-label="Close design library" onClick={() => setLibraryOpen(false)}><X size={20} /></button></div><p className="modal-description">Boxes saved on this device, including designs made with the earlier Storage Box, Storage Organiser and Name Organiser. The desktop app and each web browser keep separate libraries; use Export design JSON and Import design to move a design between them.</p>{library.length ? <div className="saved-designs">{library.map((entry) => {
        const { module: owner, design } = entry;
        const EntryThumbnail = owner.Thumbnail;
        const current = owner.generator.id === module.generator.id && design.id === designId;
        return <div className="saved-design" key={entry.key}><button className="saved-design-open" aria-current={current || undefined} onClick={() => openEntry(entry)}><span className="saved-shape"><EntryThumbnail parameters={design.parameters} /></span><span><strong>{design.name}</strong><small><span className="design-type">{owner.describe?.(design.parameters) ?? owner.label}</span>{owner.measurements(design.parameters).map((value: number) => formatNumber(value, 3)).join(' × ')} mm<span> · {new Date(design.updatedAt).toLocaleDateString()}</span>{current && <span className="design-current"> · Open now</span>}</small></span><ChevronRight size={17} /></button><button className="delete-design" title={`Delete ${design.name} (${owner.label})`} aria-label={`Delete ${design.name}`} onClick={() => setConfirmation({ title: `Delete “${design.name}”?`, message: `This ${owner.label} design will be permanently removed from My designs on this device. Exported files are not affected.`, confirmLabel: 'Delete design', cancelLabel: 'Cancel', danger: true, onConfirm: () => deleteEntry(entry) })}><Trash2 size={16} /></button></div>;
      })}</div> : <div className="empty-library"><PackageOpen size={42} strokeWidth={1.2} /><strong>A fresh start.</strong><p>Save a design and it will be waiting here.</p></div>}<div className="modal-actions"><button className="button button-secondary" onClick={() => setLibraryOpen(false)}>{module.backToEditorLabel}</button></div></section></div>}
      {helpOpen && <div className="modal-backdrop" onClick={() => setHelpOpen(false)}><section className="modal help-modal" role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={(event) => event.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">{module.help.eyebrow}</span><h2 id="help-title">{module.help.title}<span>.</span></h2></div><button className="icon-button" aria-label="Close help" onClick={() => setHelpOpen(false)}><X size={20} /></button></div><HelpContent /><p className="help-note"><WifiOff size={16} />Offline web use requires the local app cache to finish loading. Designs are stored on this device: the desktop app and each browser keep their own. Clearing browser data removes designs saved in that browser. Export design JSON to keep an editable backup, then use Import design to reopen it.</p><button className="button button-primary help-done" onClick={() => setHelpOpen(false)}>Let’s make something<ArrowRight size={16} /></button></section></div>}
      {resetDefaultsOpen && <div className="modal-backdrop" onClick={() => setResetDefaultsOpen(false)}>
        <section className="modal reset-modal" role="dialog" aria-modal="true" aria-labelledby="reset-defaults-title" aria-describedby="reset-defaults-note" onClick={(event) => event.stopPropagation()}>
          <div className="modal-heading"><div><span className="eyebrow">A FRESH START</span><h2 id="reset-defaults-title">Reset to Defaults<span aria-hidden="true">?</span></h2></div><button className="icon-button" aria-label="Close reset confirmation" onClick={() => setResetDefaultsOpen(false)}><X size={20} /></button></div>
          <p className="modal-description" id="reset-defaults-note">Replace the current dimensions, construction, outline and personalization with the generator’s defaults? Unsaved editor changes, including unfinished inputs, will be discarded.</p>
          <dl className="import-summary">{module.summaryRows(module.generator.createDefaultParameters()).map((row) => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}{row.detail && <small>{row.detail}</small>}</dd></div>)}</dl>
          <p className="import-replace-note">Your design name stays the same. The reset starts a new unsaved draft. Saved designs in My designs and imported JSON files stay unchanged.</p>
          <div className="modal-actions"><Button onClick={() => setResetDefaultsOpen(false)}>Cancel</Button><Button variant="primary" onClick={restoreDefaults}><RotateCcw size={16} />Reset to Defaults</Button></div>
        </section>
      </div>}
      {pendingImport && <div className="modal-backdrop" onClick={() => setPendingImport(null)}>
        <section className="modal import-modal" role="dialog" aria-modal="true" aria-labelledby="import-title" aria-describedby="import-review-note" onClick={(event) => event.stopPropagation()}>
          <div className="modal-heading"><div><span className="eyebrow">EDITABLE DESIGN FILE</span><h2 id="import-title">Review imported design<span aria-hidden="true">.</span></h2></div><button className="icon-button" aria-label="Close import review" onClick={() => setPendingImport(null)}><X size={20} /></button></div>
          <p className="modal-description">The file was read and its CAD geometry generated. Review it before importing.</p>
          <dl className="import-summary">
            <div><dt>Design name</dt><dd>{pendingImport.design.name}</dd></div>
            {pendingImport.source && <div><dt>File</dt><dd>{pendingImport.source}</dd></div>}
            {workspace.modules.length > 1 && <div><dt>Design type</dt><dd>{pendingImport.module.label}</dd></div>}
            {pendingImport.module.summaryRows(pendingImport.design.parameters).map((row: DesignSummaryRow) => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}{row.detail && <small>{row.detail}</small>}</dd></div>)}
          </dl>
          {(() => {
            const lost = discardedBy(pendingImport.module);
            return lost.length > 0 && <p className="discard-warning" role="note"><AlertCircle size={16} aria-hidden="true" />{discardSentence(lost)}</p>;
          })()}
          <p className="import-replace-note" id="import-review-note">{pendingImport.module.generator.id === module.generator.id
            ? <>Importing replaces the current editor and its draft, “{displayName}”.</>
            : <>It opens as a {pendingImport.module.label} design. Your {module.label} design, “{displayName}”, is kept as a draft.</>} Designs already saved in My designs stay unchanged. The imported design starts as a new, unsaved design.</p>
          <div className="modal-actions"><button className="button button-secondary" onClick={() => setPendingImport(null)}>Cancel import</button><button className="button button-primary" onClick={confirmImport}><FolderOpen size={16} />Import design</button></div>
        </section>
      </div>}
      {newOpen && <div className="modal-backdrop" onClick={() => setNewOpen(false)}>
        <section className="modal new-design-modal" role="dialog" aria-modal="true" aria-labelledby="new-design-title" onClick={(event) => event.stopPropagation()}>
          <div className="modal-heading"><div><span className="eyebrow">A FRESH START</span><h2 id="new-design-title">New design<span aria-hidden="true">.</span></h2></div><button className="icon-button" aria-label="Close new design" onClick={() => setNewOpen(false)}><X size={20} /></button></div>
          <p className="modal-description">Choose what to make. It starts with ready-to-print default settings.</p>
          <div className="design-type-choices">{workspace.modules.map((choice) => {
            const ChoiceThumbnail = choice.Thumbnail;
            return <button key={choice.generator.id} className="design-type-choice" onClick={() => startNew(choice)}><span className="saved-shape"><ChoiceThumbnail parameters={choice.generator.createDefaultParameters()} /></span><span><strong>{choice.label}</strong><small>{choice.description}</small></span><ChevronRight size={17} aria-hidden="true" /></button>;
          })}</div>
          <div className="modal-actions"><Button onClick={() => setNewOpen(false)}>Cancel</Button></div>
        </section>
      </div>}
      {confirmation && <div className="modal-backdrop" onClick={() => setConfirmation(null)}>
        <section className="modal confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-message" onClick={(event) => event.stopPropagation()}>
          <div className="modal-heading"><div><h2 id="confirm-title">{confirmation.title}</h2></div></div>
          <p className="modal-description" id="confirm-message">{confirmation.message}</p>
          <div className="modal-actions"><Button onClick={() => setConfirmation(null)}>{confirmation.cancelLabel}</Button><Button variant={confirmation.danger ? 'danger' : 'primary'} onClick={() => { setConfirmation(null); confirmation.onConfirm(); }}>{confirmation.danger ? <Trash2 size={16} /> : null}{confirmation.confirmLabel}</Button></div>
        </section>
      </div>}
    </div>
  );
}
