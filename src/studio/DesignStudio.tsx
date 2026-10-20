import { useEffect, useRef, useState } from 'react';
import { version } from '../../package.json';
import { ArrowDownToLine, ArrowRight, Box, Check, CheckCheck, ChevronRight, CircleHelp, FileJson, FolderOpen, Grid2X2, LoaderCircle, Maximize2, Minimize2, PackageOpen, Pencil, Plus, RotateCcw, Save, Trash2, Upload, WifiOff, X } from 'lucide-react';
import { Viewport } from '../components/Viewport';
import { useGeometry } from '../hooks/useGeometry';
import { downloadStl } from '../export';
import { chooseDesignFile, downloadDesignJson, validateDesignGeometry } from '../design-io';
import type { EditableDesign, StoredDesign } from '../designs/types';
import type { EditorReset, StudioModule } from './types';

const formatNumber = (number: number, digits = 1) => new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(number);

export function DesignStudio<P extends object>({ module }: { module: StudioModule<P> }) {
  // A generator owns its draft, saved identity, editor state and worker. Changing
  // generators starts a separate session; loading a design in one does not.
  return <StudioSession key={module.generator.id} module={module} />;
}

function StudioSession<P extends object>({ module }: { module: StudioModule<P> }) {
  const Editor = module.Editor;
  const Thumbnail = module.Thumbnail;
  const HelpContent = module.help.Content;
  const [initial] = useState(() => module.storage.loadDraft());
  const [parameters, setParameters] = useState<P>(() => initial?.parameters ?? module.generator.createDefaultParameters());
  const [name, setName] = useState(initial?.name ?? module.defaultName);
  const [designId, setDesignId] = useState<string | null>(initial?.id ?? null);
  const [invalidFields, setInvalidFields] = useState<Set<string>>(new Set());
  const [editorReset, setEditorReset] = useState<EditorReset>({ revision: 0, reason: 'new' });
  const [gridVisible, setGridVisible] = useState(true);
  const [resetToken, setResetToken] = useState(0);
  const [savedDesigns, setSavedDesigns] = useState<StoredDesign<P>[]>(() => module.storage.loadDesigns());
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exportingJson, setExportingJson] = useState(false);
  const [pendingImport, setPendingImport] = useState<EditableDesign<P> | null>(null);
  const [toast, setToast] = useState<{ text: string; error?: boolean; source?: 'draft' | 'library' } | null>(null);
  const [saved, setSaved] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);
  const [draftFailed, setDraftFailed] = useState(false);
  const dimensions = module.measurements(parameters);
  const viewportRef = useRef<HTMLDivElement>(null);
  const { mesh, busy, error } = useGeometry(module.generator.id, parameters);
  const fieldError = invalidFields.size ? module.formatFieldError(invalidFields) || 'Enter valid values in the highlighted fields.' : null;
  const effectiveError = fieldError ?? error;
  const fileOperationBusy = importing || exporting || exportingJson;
  const canExport = Boolean(mesh) && !busy && !effectiveError && !fileOperationBusy && !pendingImport;

  useEffect(() => {
    setDraftSaved(false);
    setDraftFailed(false);
    if (effectiveError || busy || !mesh) return;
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
  }, [name, parameters, designId, effectiveError, busy, mesh]);

  useEffect(() => { setSaved(false); }, [name, parameters, invalidFields]);

  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    if (!libraryOpen && !helpOpen && !pendingImport) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const getFocusable = () => dialog?.querySelectorAll<HTMLButtonElement>('button:not(:disabled), input, a[href]');
    getFocusable()?.[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setLibraryOpen(false); setHelpOpen(false); setPendingImport(null); }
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
  }, [libraryOpen, helpOpen, pendingImport]);

  const updateValidity = (field: string, invalid: boolean) => setInvalidFields((current) => {
    if (current.has(field) === invalid) return current;
    const next = new Set(current);
    if (invalid) next.add(field); else next.delete(field);
    return next;
  });

  const save = () => {
    if (effectiveError || busy || !mesh) return;
    const id = designId ?? (typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join(''));
    try {
      module.storage.saveDesign({ id, name: name.trim() || module.untitledName, parameters: { ...parameters }, updatedAt: new Date().toISOString() });
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : 'Local storage is full or unavailable.';
      setToast({ text: `Design not saved to your local library. ${detail} Export design JSON to keep an editable copy.`, error: true, source: 'library' });
      return;
    }
    setDesignId(id);
    setSavedDesigns(module.storage.loadDesigns());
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

  const exportStl = async () => {
    if (!mesh || !canExport) return;
    setExporting(true);
    try { if (await downloadStl(mesh, name.trim() || module.filename)) setToast({ text: 'STL exported. Ready for your slicer.' }); }
    catch (cause) { setToast({ text: cause instanceof Error ? cause.message : 'STL export failed. Please try again.', error: true }); }
    finally { setExporting(false); }
  };

  const importDesign = async () => {
    if (fileOperationBusy || pendingImport) return;
    setImporting(true);
    try {
      const text = await chooseDesignFile();
      if (text === null) return;
      const incoming = module.files.decode(text);
      await validateDesignGeometry(module.generator.id, incoming.parameters);
      setLibraryOpen(false);
      setHelpOpen(false);
      setPendingImport(incoming);
    } catch (cause) {
      setToast({ text: cause instanceof Error ? `Design not imported. ${cause.message}` : 'Design not imported. The file could not be opened.', error: true });
    } finally { setImporting(false); }
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    setName(pendingImport.name);
    setParameters({ ...pendingImport.parameters });
    setDesignId(null);
    setInvalidFields(new Set());
    setEditorReset((current) => ({ revision: current.revision + 1, reason: 'import' }));
    setResetToken((value) => value + 1);
    setPendingImport(null);
    setToast({ text: 'Design imported into the editor. Use Save design to add it to your library.' });
  };

  const exportDesignJson = async () => {
    if (!canExport) return;
    const snapshot: EditableDesign<P> = { name: name.trim() ? name : module.untitledName, parameters: { ...parameters } };
    setExportingJson(true);
    try {
      if (await downloadDesignJson(snapshot, module.files)) setToast({ text: 'Editable design JSON exported.' });
    } catch (cause) {
      setToast({ text: cause instanceof Error ? `Design JSON not exported. ${cause.message}` : 'Design JSON not exported. Please try again.', error: true });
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
    setParameters({ ...design.parameters });
    setName(design.name);
    setDesignId(design.id);
    setInvalidFields(new Set());
    setEditorReset((current) => ({ revision: current.revision + 1, reason: 'load' }));
    setLibraryOpen(false);
    setResetToken((value) => value + 1);
    setToast({ text: `Opened “${design.name}”.` });
  };

  const newDesign = () => {
    setParameters(module.generator.createDefaultParameters());
    setName(module.untitledName);
    setDesignId(null);
    setInvalidFields(new Set());
    setEditorReset((current) => ({ revision: current.revision + 1, reason: 'new' }));
    setLibraryOpen(false);
    setResetToken((value) => value + 1);
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <a className="brand" href="#" aria-label="Formbox home" onClick={(event) => event.preventDefault()}><span className="brand-mark"><Box size={23} strokeWidth={1.7} /></span><span>formbox<span className="brand-period">.</span></span></a>
        <span className="header-divider" />
        <span className="product-tagline">A little order, by design.</span>
        <nav className="header-nav" aria-label="Main navigation"><button className="nav-button" onClick={() => setLibraryOpen(true)}><FolderOpen size={16} /> My designs{savedDesigns.length > 0 && <span className="count-badge">{savedDesigns.length}</span>}</button><span className="offline-pill"><span /> On-device CAD</span><button className="icon-button help-button" aria-label="How to use Formbox" onClick={() => setHelpOpen(true)}><CircleHelp size={19} /></button></nav>
      </header>

      <main className="workspace">
        <div className="workspace-heading"><div className="design-heading"><div className="eyebrow">YOUR SPACE. YOUR SPECS.</div><label className="design-name"><input aria-label="Design name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} onBlur={() => { if (!name.trim()) setName(module.untitledName); }} /><Pencil size={14} /></label><div className="design-subtitle">Make room for everything.</div></div><div className="heading-actions"><span className="draft-state">{draftSaved ? <CheckCheck size={14} /> : <span className="draft-dot" />}{draftSaved ? 'Saved on this device' : draftFailed ? 'Draft not saved' : busy ? 'Updating design…' : effectiveError ? 'Changes need attention' : 'Saving changes…'}</span><button className="button button-secondary" onClick={save} disabled={!mesh || busy || Boolean(effectiveError)}>{saved ? <Check size={16} /> : <Save size={16} />}{saved ? 'Saved' : 'Save design'}</button><button className="button button-primary" onClick={exportStl} disabled={!canExport}>{exporting ? <LoaderCircle size={17} className="spin" /> : <ArrowDownToLine size={17} />}<span>{exporting ? 'Exporting…' : 'Export STL'}</span><span className="button-unit">.stl</span></button></div></div>

        <div className="design-file-toolbar" role="group" aria-label="Editable design files">
          {importing && <span className="design-transfer-status" role="status">Opening and checking the design…</span>}
          <button className="design-file-button" aria-label="Import design" aria-busy={importing} disabled={fileOperationBusy || Boolean(pendingImport)} onClick={importDesign}>{importing ? <LoaderCircle size={14} className="spin" /> : <Upload size={14} />}<span>Import design</span></button>
          <button className="design-file-button" aria-label="Export design JSON" aria-busy={exportingJson} disabled={!canExport} onClick={exportDesignJson}>{exportingJson ? <LoaderCircle size={14} className="spin" /> : <FileJson size={14} />}<span>Export design JSON</span></button>
        </div>

        <div className="editor-layout">
          <Editor parameters={parameters} onChange={setParameters} onValidity={updateValidity} invalidFields={invalidFields} reset={editorReset} error={effectiveError} busy={busy} hasMesh={Boolean(mesh)} />

          <section className="preview-panel" aria-label="Design preview">
            <div className="preview-topbar"><div><span className="preview-title">The shape of things to come.</span><span className="preview-tag">3D WORKSPACE</span></div><div className="preview-tools"><button className={gridVisible ? 'active' : ''} title="Toggle floor grid" aria-label="Toggle floor grid" aria-pressed={gridVisible} onClick={() => setGridVisible((value) => !value)}><Grid2X2 size={16} /></button><span /><button title="Reset view" aria-label="Reset view" onClick={() => setResetToken((value) => value + 1)}><RotateCcw size={16} /></button><button title="Fullscreen preview" aria-label="Fullscreen preview" onClick={toggleFullscreen}><Maximize2 size={16} /></button></div></div>
            <div className="viewport" ref={viewportRef}><button className="fullscreen-exit" onClick={toggleFullscreen}><Minimize2 size={15} />Exit fullscreen</button><Viewport mesh={effectiveError ? null : mesh} busy={busy} error={effectiveError} gridVisible={gridVisible} resetToken={resetToken} ariaLabel={module.viewport.ariaLabel} loadingTitle={module.viewport.loadingTitle} /><div className="viewport-measurement">{formatNumber(dimensions[0])}<span>×</span>{formatNumber(dimensions[1])}<span>×</span>{formatNumber(dimensions[2])}<small>mm</small></div></div>
            <div className="model-stats"><div className="model-status"><span className={effectiveError ? 'status-dot error' : busy ? 'status-dot pending' : 'status-dot'} /><strong>{effectiveError ? 'Settings need attention' : busy ? 'Building your design' : mesh ? 'Geometry ready' : 'Starting CAD engine'}</strong>{mesh && !effectiveError && !busy && <span className="manifold-pill">CAD solid</span>}</div><div className="stat-values"><div><span>VOLUME</span><strong>{mesh && !effectiveError && !busy ? formatNumber(mesh.volume / 1000, 1) : '—'}<small>cm³</small></strong></div><span className="stat-divider" /><div><span>TRIANGLES</span><strong>{mesh && !effectiveError && !busy ? formatNumber(mesh.triangleCount, 0) : '—'}</strong></div></div></div>
            <div className="workspace-tip"><span><Box size={15} />Designed in millimetres. Made for the real world.</span><span>Binary STL<span className="tip-dot">·</span>Local by default</span></div>
          </section>
        </div>
        <footer className="app-footer"><span>LESS CLUTTER. MORE POSSIBILITY.</span><span><WifiOff size={12} /> Your ideas stay on your device.</span><span>formbox <small>v{version}</small></span></footer>
      </main>

      {toast && <div role="status" className={`toast ${toast.error ? 'toast-error' : ''}`}><span>{toast.error ? <CircleHelp size={17} /> : <Check size={17} />}{toast.text}</span><button aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={15} /></button></div>}
      {libraryOpen && <div className="modal-backdrop" onClick={() => setLibraryOpen(false)}><section className="modal library-modal" role="dialog" aria-modal="true" aria-labelledby="library-title" onClick={(event) => event.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">A LITTLE COLLECTION OF POSSIBILITIES</span><h2 id="library-title">My designs<span>.</span></h2></div><button className="icon-button" aria-label="Close design library" onClick={() => setLibraryOpen(false)}><X size={20} /></button></div><p className="modal-description">Saved in this browser, on this device.</p>{savedDesigns.length ? <div className="saved-designs">{savedDesigns.map((design) => <div className="saved-design" key={design.id}><button className="saved-design-open" onClick={() => load(design)}><span className="saved-shape"><Thumbnail parameters={design.parameters} /></span><span><strong>{design.name}</strong><small>{module.measurements(design.parameters).join(' × ')} mm<span> · {new Date(design.updatedAt).toLocaleDateString()}</span></small></span><ChevronRight size={17} /></button><button className="delete-design" title={`Delete ${design.name}`} aria-label={`Delete ${design.name}`} onClick={() => { try { module.storage.deleteDesign(design.id); setSavedDesigns(module.storage.loadDesigns()); if (designId === design.id) setDesignId(null); setToast({ text: 'Design removed from your library.' }); } catch { setToast({ text: 'Couldn’t remove this design.', error: true }); } }}><Trash2 size={16} /></button></div>)}</div> : <div className="empty-library"><PackageOpen size={42} strokeWidth={1.2} /><strong>A fresh start.</strong><p>Save a design and it will be waiting here.</p></div>}<div className="modal-actions"><button className="button button-secondary" onClick={() => setLibraryOpen(false)}>{module.backToEditorLabel}</button><button className="button button-primary" onClick={newDesign}><Plus size={16} />New design</button></div></section></div>}
      {helpOpen && <div className="modal-backdrop" onClick={() => setHelpOpen(false)}><section className="modal help-modal" role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={(event) => event.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">{module.help.eyebrow}</span><h2 id="help-title">{module.help.title}<span>.</span></h2></div><button className="icon-button" aria-label="Close help" onClick={() => setHelpOpen(false)}><X size={20} /></button></div><HelpContent /><p className="help-note"><WifiOff size={16} />Offline web use requires the local app cache to finish loading. Designs are stored locally in this browser. Clearing browser data removes saved designs. Export design JSON to keep an editable backup, then use Import design to reopen it.</p><button className="button button-primary help-done" onClick={() => setHelpOpen(false)}>Let’s make something<ArrowRight size={16} /></button></section></div>}
      {pendingImport && <div className="modal-backdrop" onClick={() => setPendingImport(null)}>
        <section className="modal import-modal" role="dialog" aria-modal="true" aria-labelledby="import-title" aria-describedby="import-review-note" onClick={(event) => event.stopPropagation()}>
          <div className="modal-heading"><div><span className="eyebrow">EDITABLE DESIGN FILE</span><h2 id="import-title">Review imported design<span aria-hidden="true">.</span></h2></div><button className="icon-button" aria-label="Close import review" onClick={() => setPendingImport(null)}><X size={20} /></button></div>
          <p className="modal-description">The file was read and its CAD geometry generated. Review it before importing.</p>
          <dl className="import-summary">
            <div><dt>Design name</dt><dd>{pendingImport.name}</dd></div>
            {module.summaryRows(pendingImport.parameters).map((row) => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}{row.detail && <small>{row.detail}</small>}</dd></div>)}
          </dl>
          <p className="import-replace-note" id="import-review-note">Importing replaces the current editor and its draft, “{name.trim() || module.untitledName}”. Designs already saved in My designs stay unchanged. The imported design starts as a new, unsaved design.</p>
          <div className="modal-actions"><button className="button button-secondary" onClick={() => setPendingImport(null)}>Cancel import</button><button className="button button-primary" onClick={confirmImport}><FolderOpen size={16} />Import design</button></div>
        </section>
      </div>}
    </div>
  );
}
