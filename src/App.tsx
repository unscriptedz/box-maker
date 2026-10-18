import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { version } from '../package.json';
import { ArrowDownToLine, ArrowRight, Box, Check, CheckCheck, ChevronRight, CircleHelp, FileJson, FolderOpen, Grid2X2, Layers3, LoaderCircle, Maximize2, Minimize2, Minus, PackageOpen, Pencil, Plus, RotateCcw, Save, Settings2, ShieldCheck, Trash2, Type, Upload, WifiOff, X } from 'lucide-react';
import { Viewport } from './components/Viewport';
import { useGeometry } from './hooks/useGeometry';
import { downloadStl } from './export';
import { decodeDesignFile, type EditableDesign } from './design-file';
import { chooseDesignFile, downloadDesignJson, validateDesignGeometry } from './design-io';
import { deleteDesign, loadDesigns, loadDraft, saveDesign, saveDraft } from './storage';
import { DEFAULT_PARAMETERS, type BoxParameters, type Outline, type SavedDesign } from './types';
import './App.css';

interface NumberFieldProps {
  label: string;
  field: keyof BoxParameters;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  onChange: (field: keyof BoxParameters, value: number) => void;
  onValidity: (field: keyof BoxParameters, invalid: boolean) => void;
}

function NumberField({ label, field, value, min = 0.1, max = 1000, step = 0.1, unit = 'mm', onChange, onValidity }: NumberFieldProps) {
  const errorId = useId();
  const [text, setText] = useState(String(value));
  const [invalid, setInvalid] = useState(false);
  useEffect(() => { setText(String(value)); }, [value]);
  const update = (next: string) => {
    setText(next);
    const number = Number(next);
    const valid = next.trim() !== '' && Number.isFinite(number) && number >= min && number <= max && (step !== 1 || Number.isInteger(number));
    setInvalid(!valid);
    onValidity(field, !valid);
    if (valid) onChange(field, number);
  };
  return <label className={`number-field ${invalid ? 'invalid' : ''}`}><span className="field-label">{label}</span><span className="number-input-wrap"><input aria-label={label} aria-invalid={invalid} aria-describedby={invalid ? errorId : undefined} title={`${min}–${max}${unit ? ` ${unit}` : ''}`} inputMode={step === 1 ? 'numeric' : 'decimal'} value={text} onChange={(event) => update(event.target.value)} onKeyDown={(event) => { if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); update(String(Math.min(max, Math.max(min, Math.round((value + (event.key === 'ArrowUp' ? step : -step)) * 1000) / 1000)))); } }} /><span className="input-unit">{unit}</span></span>{invalid && <span id={errorId} className="field-error">Use {min}–{max}{step === 1 ? ' whole numbers' : ''}</span>}</label>;
}

function ShapeIcon({ shape }: { shape: Outline }) {
  return <svg width="30" height="26" viewBox="0 0 30 26" fill="none" aria-hidden="true">{shape === 'rectangle' ? <rect x="4" y="4" width="22" height="18" rx="1" /> : shape === 'rounded' ? <rect x="4" y="4" width="22" height="18" rx="6" /> : <path d="M9 3h12l7 10-7 10H9L2 13 9 3Z" />}</svg>;
}

const formatNumber = (number: number, digits = 1) => new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(number);
const fieldNames: Partial<Record<keyof BoxParameters, string>> = {
  width: 'Width', depth: 'Depth', height: 'Height', wallThickness: 'Wall thickness', floorThickness: 'Floor thickness',
  cornerRadius: 'Corner radius', polygonSides: 'Number of sides', labelSize: 'Text size', labelDepth: 'Text depth',
};

export default function App() {
  const [initial] = useState(() => loadDraft());
  const [parameters, setParameters] = useState<BoxParameters>(() => initial?.parameters ?? { ...DEFAULT_PARAMETERS });
  const [name, setName] = useState(initial?.name ?? 'Everyday box');
  const [designId, setDesignId] = useState<string | null>(initial?.id ?? null);
  const [invalidFields, setInvalidFields] = useState<Set<keyof BoxParameters>>(new Set());
  const [editorKey, setEditorKey] = useState(0);
  const [activeTab, setActiveTab] = useState<'box' | 'label'>('box');
  const [gridVisible, setGridVisible] = useState(true);
  const [resetToken, setResetToken] = useState(0);
  const [savedDesigns, setSavedDesigns] = useState<SavedDesign[]>(loadDesigns);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exportingJson, setExportingJson] = useState(false);
  const [pendingImport, setPendingImport] = useState<EditableDesign | null>(null);
  const [toast, setToast] = useState<{ text: string; error?: boolean; source?: 'draft' | 'library' } | null>(null);
  const [saved, setSaved] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);
  const [draftFailed, setDraftFailed] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const { mesh, busy, error } = useGeometry(parameters);
  const fieldError = invalidFields.size ? `Enter valid values for: ${[...invalidFields].map((field) => fieldNames[field] ?? field).join(', ')}. Check Box settings or Personalize for the highlighted fields.` : null;
  const effectiveError = fieldError ?? error;
  const fileOperationBusy = importing || exporting || exportingJson;
  const canExport = Boolean(mesh) && !busy && !effectiveError && !fileOperationBusy && !pendingImport;

  useEffect(() => {
    setDraftSaved(false);
    setDraftFailed(false);
    if (effectiveError || busy || !mesh) return;
    const timeout = setTimeout(() => {
      try {
        saveDraft({ name, parameters, id: designId });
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

  const updateNumber = (field: keyof BoxParameters, value: number) => setParameters((current) => ({ ...current, [field]: value }));
  const updateValidity = (field: keyof BoxParameters, invalid: boolean) => setInvalidFields((current) => {
    if (current.has(field) === invalid) return current;
    const next = new Set(current);
    if (invalid) next.add(field); else next.delete(field);
    return next;
  });
  const fieldProps = { onChange: updateNumber, onValidity: updateValidity };

  const selectOutline = (outline: Outline) => {
    if (parameters.outline === outline) return;
    setParameters((current) => ({ ...current, outline }));
    setInvalidFields((current) => new Set([...current].filter((field) => field !== 'cornerRadius' && field !== 'polygonSides')));
  };

  const onTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'box' : event.key === 'End' ? 'label' : activeTab === 'box' ? 'label' : 'box';
    setActiveTab(next);
    document.getElementById(`${next}-tab`)?.focus();
  };

  const save = () => {
    if (effectiveError || busy || !mesh) return;
    const id = designId ?? (typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join(''));
    try {
      saveDesign({ id, name: name.trim() || 'Untitled box', parameters: { ...parameters }, updatedAt: new Date().toISOString() });
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : 'Local storage is full or unavailable.';
      setToast({ text: `Design not saved to your local library. ${detail} Export design JSON to keep an editable copy.`, error: true, source: 'library' });
      return;
    }
    setDesignId(id);
    setSavedDesigns(loadDesigns());
    setSaved(true);
    try {
      saveDraft({ id, name, parameters });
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
    try { if (await downloadStl(mesh, name.trim() || 'storage-box')) setToast({ text: 'STL exported. Ready for your slicer.' }); }
    catch (cause) { setToast({ text: cause instanceof Error ? cause.message : 'STL export failed. Please try again.', error: true }); }
    finally { setExporting(false); }
  };

  const importDesign = async () => {
    if (fileOperationBusy || pendingImport) return;
    setImporting(true);
    try {
      const text = await chooseDesignFile();
      if (text === null) return;
      const incoming = decodeDesignFile(text);
      await validateDesignGeometry(incoming.parameters);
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
    setEditorKey((value) => value + 1);
    setActiveTab('box');
    setResetToken((value) => value + 1);
    setPendingImport(null);
    setToast({ text: 'Design imported into the editor. Use Save design to add it to your library.' });
  };

  const exportDesignJson = async () => {
    if (!canExport) return;
    const snapshot: EditableDesign = { name: name.trim() ? name : 'Untitled box', parameters: { ...parameters } };
    setExportingJson(true);
    try {
      if (await downloadDesignJson(snapshot)) setToast({ text: 'Editable design JSON exported.' });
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

  const load = (design: SavedDesign) => {
    setParameters({ ...design.parameters });
    setName(design.name);
    setDesignId(design.id);
    setInvalidFields(new Set());
    setEditorKey((value) => value + 1);
    setLibraryOpen(false);
    setResetToken((value) => value + 1);
    setToast({ text: `Opened “${design.name}”.` });
  };

  const newDesign = () => {
    setParameters({ ...DEFAULT_PARAMETERS });
    setName('Untitled box');
    setDesignId(null);
    setInvalidFields(new Set());
    setEditorKey((value) => value + 1);
    setActiveTab('box');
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
        <div className="workspace-heading"><div className="design-heading"><div className="eyebrow">YOUR SPACE. YOUR SPECS.</div><label className="design-name"><input aria-label="Design name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} onBlur={() => { if (!name.trim()) setName('Untitled box'); }} /><Pencil size={14} /></label><div className="design-subtitle">Make room for everything.</div></div><div className="heading-actions"><span className="draft-state">{draftSaved ? <CheckCheck size={14} /> : <span className="draft-dot" />}{draftSaved ? 'Saved on this device' : draftFailed ? 'Draft not saved' : busy ? 'Updating design…' : effectiveError ? 'Changes need attention' : 'Saving changes…'}</span><button className="button button-secondary" onClick={save} disabled={!mesh || busy || Boolean(effectiveError)}>{saved ? <Check size={16} /> : <Save size={16} />}{saved ? 'Saved' : 'Save design'}</button><button className="button button-primary" onClick={exportStl} disabled={!canExport}>{exporting ? <LoaderCircle size={17} className="spin" /> : <ArrowDownToLine size={17} />}<span>{exporting ? 'Exporting…' : 'Export STL'}</span><span className="button-unit">.stl</span></button></div></div>

        <div className="design-file-toolbar" role="group" aria-label="Editable design files">
          {importing && <span className="design-transfer-status" role="status">Opening and checking the design…</span>}
          <button className="design-file-button" aria-label="Import design" aria-busy={importing} disabled={fileOperationBusy || Boolean(pendingImport)} onClick={importDesign}>{importing ? <LoaderCircle size={14} className="spin" /> : <Upload size={14} />}<span>Import design</span></button>
          <button className="design-file-button" aria-label="Export design JSON" aria-busy={exportingJson} disabled={!canExport} onClick={exportDesignJson}>{exportingJson ? <LoaderCircle size={14} className="spin" /> : <FileJson size={14} />}<span>Export design JSON</span></button>
        </div>

        <div className="editor-layout">
          <aside className="inspector" aria-label="Box settings">
            <div className="inspector-heading"><div><Settings2 size={17} /><h1>Make it yours</h1></div><span>mm</span></div>
            <div className="inspector-tabs" role="tablist" aria-label="Settings group"><button id="box-tab" role="tab" tabIndex={activeTab === 'box' ? 0 : -1} onKeyDown={onTabKeyDown} aria-selected={activeTab === 'box'} aria-controls="box-panel" className={activeTab === 'box' ? 'active' : ''} onClick={() => setActiveTab('box')}><Box size={15} />Box settings</button><button id="label-tab" role="tab" tabIndex={activeTab === 'label' ? 0 : -1} onKeyDown={onTabKeyDown} aria-selected={activeTab === 'label'} aria-controls="label-panel" className={activeTab === 'label' ? 'active' : ''} onClick={() => setActiveTab('label')}><Type size={16} />Personalize{parameters.label && <i />}</button></div>
            <div className="inspector-scroll" key={editorKey}>
              <div id="box-panel" role="tabpanel" aria-labelledby="box-tab" hidden={activeTab !== 'box'}>
                <section className="control-section shape-section"><div className="section-heading"><h2>Outline</h2><span>01</span></div><div className="shape-options">{(['rectangle', 'rounded', 'polygon'] as Outline[]).map((outline) => <button key={outline} className={`shape-option ${parameters.outline === outline ? 'selected' : ''}`} aria-pressed={parameters.outline === outline} onClick={() => selectOutline(outline)}><ShapeIcon shape={outline} /><span>{outline === 'rectangle' ? 'Rectangle' : outline === 'rounded' ? 'Rounded' : 'Polygon'}</span>{parameters.outline === outline && <span className="shape-check"><Check size={9} strokeWidth={3} /></span>}</button>)}</div>{parameters.outline === 'rounded' && <div className="shape-extra"><NumberField label="Corner radius" field="cornerRadius" value={parameters.cornerRadius} min={0} max={250} {...fieldProps} /><p className="field-hint">Use 0 for square corners, or at least 0.1 mm.</p></div>}{parameters.outline === 'polygon' && <div className="shape-extra"><NumberField label="Number of sides" field="polygonSides" value={parameters.polygonSides} min={3} max={12} step={1} unit="sides" {...fieldProps} /><p className="field-hint">An even-sided polygon has opposite parallel walls.</p></div>}</section>
                <section className="control-section"><div className="section-heading"><h2>Dimensions</h2><span>02</span></div><div className="dimension-diagram" aria-hidden="true"><svg viewBox="0 0 270 76"><path className="diagram-back" d="m93 28 58-17 52 26-58 19z" /><path className="diagram-front" d="m93 28 52 28v25L93 53z" transform="translate(0 -12)" /><path className="diagram-side" d="m145 56 58-19v25l-58 19z" transform="translate(0 -12)" /><path className="dimension-line" d="m81 26-1 26m-4-26h8m-8 26h8m13 10 43 23m-45-26 0 7m45 15 0 7m13-2 48-17m-50 13 2 8m46-25 2 8" transform="translate(0 -11)" /><text x="62" y="30">H</text><text x="109" y="74">W</text><text x="180" y="71">D</text></svg><span>Outside measurements</span></div><div className="field-grid three-columns"><NumberField label="Width" field="width" value={parameters.width} min={10} max={500} {...fieldProps} /><NumberField label="Depth" field="depth" value={parameters.depth} min={10} max={500} {...fieldProps} /><NumberField label="Height" field="height" value={parameters.height} min={5} max={500} {...fieldProps} /></div></section>
                <section className="control-section construction-section"><div className="section-heading"><h2>Construction</h2><span>03</span></div><div className="field-grid"><NumberField label="Wall thickness" field="wallThickness" value={parameters.wallThickness} min={0.6} max={100} {...fieldProps} /><NumberField label="Floor thickness" field="floorThickness" value={parameters.floorThickness} min={0.6} max={100} {...fieldProps} /></div><p className="field-hint"><Layers3 size={13} />2.4 mm is a good starting point for everyday storage.</p></section>
                <button className="personalize-callout" onClick={() => setActiveTab('label')}><span className="callout-icon"><Type size={18} /></span><span><strong>A place for your personality</strong><span>Add a label to the inside floor.</span></span><ArrowRight size={16} /></button>
              </div>
              <div id="label-panel" role="tabpanel" aria-labelledby="label-tab" hidden={activeTab !== 'label'}>
                <section className="control-section"><div className="section-heading"><h2>Your finishing touch</h2><span><Type size={14} /></span></div><p className="section-description">Give your box a name, a purpose, or a little personality.</p><label className="text-field"><span className="field-label">Floor label <span>optional</span></span><input aria-label="Floor label" maxLength={64} placeholder="e.g. THE LITTLE THINGS" value={parameters.label} onChange={(event) => setParameters((current) => ({ ...current, label: event.target.value }))} /><span className="text-counter">{parameters.label.length}/64</span></label><div className="label-preview" aria-hidden="true"><span>{parameters.label || 'MAKE IT YOURS'}</span><small>Centered on the inside floor</small></div><span className="field-label label-style-heading">Label style</span><div className="label-mode-options"><button className={parameters.labelMode === 'raised' ? 'selected' : ''} aria-pressed={parameters.labelMode === 'raised'} onClick={() => setParameters((current) => ({ ...current, labelMode: 'raised' }))}><Plus size={17} /><strong>Raised</strong><span>Built up from the floor</span></button><button className={parameters.labelMode === 'engraved' ? 'selected' : ''} aria-pressed={parameters.labelMode === 'engraved'} onClick={() => setParameters((current) => ({ ...current, labelMode: 'engraved' }))}><Minus size={17} /><strong>Engraved</strong><span>Cut into the floor</span></button></div><div className="field-grid"><NumberField label="Text size" field="labelSize" value={parameters.labelSize} min={2} max={60} {...fieldProps} /><NumberField label={parameters.labelMode === 'raised' ? 'Raise height' : 'Engrave depth'} field="labelDepth" value={parameters.labelDepth} min={0.2} max={10} {...fieldProps} /></div><p className="field-hint">Text must fit inside the cavity. Engraving must leave a solid floor underneath.</p><p className="field-hint">The included local font supports Latin letters, numbers, and common punctuation. Unsupported characters are flagged.</p></section>
              </div>
            </div>
            <div className={`inspector-footnote ${effectiveError ? 'has-error' : ''}`}>{effectiveError ? <><CircleHelp size={15} /><span>{effectiveError}</span></> : <><ShieldCheck size={16} /><span>{busy || !mesh ? 'Generating the CAD geometry…' : 'Geometry generated locally.'}<br /><strong>Review the exported STL in your slicer.</strong></span></>}</div>
          </aside>

          <section className="preview-panel" aria-label="Design preview">
            <div className="preview-topbar"><div><span className="preview-title">The shape of things to come.</span><span className="preview-tag">3D WORKSPACE</span></div><div className="preview-tools"><button className={gridVisible ? 'active' : ''} title="Toggle floor grid" aria-label="Toggle floor grid" aria-pressed={gridVisible} onClick={() => setGridVisible((value) => !value)}><Grid2X2 size={16} /></button><span /><button title="Reset view" aria-label="Reset view" onClick={() => setResetToken((value) => value + 1)}><RotateCcw size={16} /></button><button title="Fullscreen preview" aria-label="Fullscreen preview" onClick={toggleFullscreen}><Maximize2 size={16} /></button></div></div>
            <div className="viewport" ref={viewportRef}><button className="fullscreen-exit" onClick={toggleFullscreen}><Minimize2 size={15} />Exit fullscreen</button><Viewport mesh={effectiveError ? null : mesh} busy={busy} error={effectiveError} gridVisible={gridVisible} resetToken={resetToken} /><div className="viewport-measurement">{formatNumber(parameters.width)}<span>×</span>{formatNumber(parameters.depth)}<span>×</span>{formatNumber(parameters.height)}<small>mm</small></div></div>
            <div className="model-stats"><div className="model-status"><span className={effectiveError ? 'status-dot error' : busy ? 'status-dot pending' : 'status-dot'} /><strong>{effectiveError ? 'Settings need attention' : busy ? 'Building your design' : mesh ? 'Geometry ready' : 'Starting CAD engine'}</strong>{mesh && !effectiveError && !busy && <span className="manifold-pill">CAD solid</span>}</div><div className="stat-values"><div><span>VOLUME</span><strong>{mesh && !effectiveError && !busy ? formatNumber(mesh.volume / 1000, 1) : '—'}<small>cm³</small></strong></div><span className="stat-divider" /><div><span>TRIANGLES</span><strong>{mesh && !effectiveError && !busy ? formatNumber(mesh.triangleCount, 0) : '—'}</strong></div></div></div>
            <div className="workspace-tip"><span><Box size={15} />Designed in millimetres. Made for the real world.</span><span>Binary STL<span className="tip-dot">·</span>Local by default</span></div>
          </section>
        </div>
        <footer className="app-footer"><span>LESS CLUTTER. MORE POSSIBILITY.</span><span><WifiOff size={12} /> Your ideas stay on your device.</span><span>formbox <small>v{version}</small></span></footer>
      </main>

      {toast && <div role="status" className={`toast ${toast.error ? 'toast-error' : ''}`}><span>{toast.error ? <CircleHelp size={17} /> : <Check size={17} />}{toast.text}</span><button aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={15} /></button></div>}
      {libraryOpen && <div className="modal-backdrop" onClick={() => setLibraryOpen(false)}><section className="modal library-modal" role="dialog" aria-modal="true" aria-labelledby="library-title" onClick={(event) => event.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">A LITTLE COLLECTION OF POSSIBILITIES</span><h2 id="library-title">My designs<span>.</span></h2></div><button className="icon-button" aria-label="Close design library" onClick={() => setLibraryOpen(false)}><X size={20} /></button></div><p className="modal-description">Saved in this browser, on this device.</p>{savedDesigns.length ? <div className="saved-designs">{savedDesigns.map((design) => <div className="saved-design" key={design.id}><button className="saved-design-open" onClick={() => load(design)}><span className="saved-shape"><ShapeIcon shape={design.parameters.outline} /></span><span><strong>{design.name}</strong><small>{design.parameters.width} × {design.parameters.depth} × {design.parameters.height} mm<span> · {new Date(design.updatedAt).toLocaleDateString()}</span></small></span><ChevronRight size={17} /></button><button className="delete-design" title={`Delete ${design.name}`} aria-label={`Delete ${design.name}`} onClick={() => { try { deleteDesign(design.id); setSavedDesigns(loadDesigns()); if (designId === design.id) setDesignId(null); setToast({ text: 'Design removed from your library.' }); } catch { setToast({ text: 'Couldn’t remove this design.', error: true }); } }}><Trash2 size={16} /></button></div>)}</div> : <div className="empty-library"><PackageOpen size={42} strokeWidth={1.2} /><strong>A fresh start.</strong><p>Save a design and it will be waiting here.</p></div>}<div className="modal-actions"><button className="button button-secondary" onClick={() => setLibraryOpen(false)}>Back to your box</button><button className="button button-primary" onClick={newDesign}><Plus size={16} />New design</button></div></section></div>}
      {helpOpen && <div className="modal-backdrop" onClick={() => setHelpOpen(false)}><section className="modal help-modal" role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={(event) => event.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">FROM AN IDEA TO SOMETHING USEFUL</span><h2 id="help-title">A box, your way<span>.</span></h2></div><button className="icon-button" aria-label="Close help" onClick={() => setHelpOpen(false)}><X size={20} /></button></div><ol className="help-steps"><li><span>01</span><div><strong>Find your shape</strong><p>Choose an outline and set the outside dimensions in millimetres. Adjust wall and floor thickness for your print.</p></div></li><li><span>02</span><div><strong>Add a personal touch</strong><p>Place raised or engraved text on the inside floor. Keep it small enough to fit the cavity.</p></div></li><li><span>03</span><div><strong>Make it real</strong><p>Export a binary STL and open it in your slicer. The preview and export use the same CAD geometry. Review the STL in your slicer before printing.</p></div></li></ol><p className="help-note"><WifiOff size={16} />Offline web use requires the local app cache to finish loading. Designs are stored locally in this browser. Clearing browser data removes saved designs. Export design JSON to keep an editable backup, then use Import design to reopen it.</p><button className="button button-primary help-done" onClick={() => setHelpOpen(false)}>Let’s make something<ArrowRight size={16} /></button></section></div>}
      {pendingImport && <div className="modal-backdrop" onClick={() => setPendingImport(null)}>
        <section className="modal import-modal" role="dialog" aria-modal="true" aria-labelledby="import-title" aria-describedby="import-review-note" onClick={(event) => event.stopPropagation()}>
          <div className="modal-heading"><div><span className="eyebrow">EDITABLE DESIGN FILE</span><h2 id="import-title">Review imported design<span aria-hidden="true">.</span></h2></div><button className="icon-button" aria-label="Close import review" onClick={() => setPendingImport(null)}><X size={20} /></button></div>
          <p className="modal-description">The file was read and its CAD geometry generated. Review it before importing.</p>
          <dl className="import-summary">
            <div><dt>Design name</dt><dd>{pendingImport.name}</dd></div>
            <div><dt>Outline</dt><dd>{pendingImport.parameters.outline === 'rectangle' ? 'Rectangle' : pendingImport.parameters.outline === 'rounded' ? 'Rounded' : `Polygon · ${pendingImport.parameters.polygonSides} sides`}</dd></div>
            <div><dt>Outside dimensions</dt><dd>{pendingImport.parameters.width} × {pendingImport.parameters.depth} × {pendingImport.parameters.height} mm</dd></div>
            <div><dt>Wall / floor thickness</dt><dd>{pendingImport.parameters.wallThickness} mm / {pendingImport.parameters.floorThickness} mm</dd></div>
            <div><dt>Floor label</dt><dd>{pendingImport.parameters.label || 'None'}{pendingImport.parameters.label && <small>{pendingImport.parameters.labelMode === 'raised' ? 'Raised' : 'Engraved'} · {pendingImport.parameters.labelSize} mm text · {pendingImport.parameters.labelDepth} mm depth</small>}</dd></div>
          </dl>
          <p className="import-replace-note" id="import-review-note">Importing replaces the current editor and its draft, “{name.trim() || 'Untitled box'}”. Designs already saved in My designs stay unchanged. The imported design starts as a new, unsaved design.</p>
          <div className="modal-actions"><button className="button button-secondary" onClick={() => setPendingImport(null)}>Cancel import</button><button className="button button-primary" onClick={confirmImport}><FolderOpen size={16} />Import design</button></div>
        </section>
      </div>}
    </div>
  );
}

