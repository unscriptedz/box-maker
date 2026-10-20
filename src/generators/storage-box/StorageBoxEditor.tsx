import { useEffect, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ArrowRight, Box, Check, CircleHelp, Layers3, Minus, Plus, Settings2, ShieldCheck, Type } from 'lucide-react';
import type { GeneratorEditorProps } from '../../studio/types';
import type { BoxParameters, Outline } from './parameters';
import { NumberField } from './NumberField';
import { ShapeIcon } from './ShapeIcon';

export function StorageBoxEditor({ parameters, onChange, onValidity, reset, error, busy, hasMesh }: GeneratorEditorProps<BoxParameters>) {
  const [activeTab, setActiveTab] = useState<'box' | 'label'>('box');
  useEffect(() => {
    // Library loads retain the selected tab; new/import starts at the box panel.
    if (reset.reason !== 'load') setActiveTab('box');
  }, [reset.revision, reset.reason]);

  const updateNumber = (field: keyof BoxParameters, value: number) => onChange({ ...parameters, [field]: value });
  const fieldProps = { onChange: updateNumber, onValidity };
  const selectOutline = (outline: Outline) => {
    if (parameters.outline === outline) return;
    onChange({ ...parameters, outline });
    onValidity('cornerRadius', false);
    onValidity('polygonSides', false);
  };
  const onTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'box' : event.key === 'End' ? 'label' : activeTab === 'box' ? 'label' : 'box';
    setActiveTab(next);
    document.getElementById(`${next}-tab`)?.focus();
  };
  return (
          <aside className="inspector" aria-label="Box settings">
            <div className="inspector-heading"><div><Settings2 size={17} /><h1>Make it yours</h1></div><span>mm</span></div>
            <div className="inspector-tabs" role="tablist" aria-label="Settings group"><button id="box-tab" role="tab" tabIndex={activeTab === 'box' ? 0 : -1} onKeyDown={onTabKeyDown} aria-selected={activeTab === 'box'} aria-controls="box-panel" className={activeTab === 'box' ? 'active' : ''} onClick={() => setActiveTab('box')}><Box size={15} />Box settings</button><button id="label-tab" role="tab" tabIndex={activeTab === 'label' ? 0 : -1} onKeyDown={onTabKeyDown} aria-selected={activeTab === 'label'} aria-controls="label-panel" className={activeTab === 'label' ? 'active' : ''} onClick={() => setActiveTab('label')}><Type size={16} />Personalize{parameters.label && <i />}</button></div>
            <div className="inspector-scroll" key={reset.revision}>
              <div id="box-panel" role="tabpanel" aria-labelledby="box-tab" hidden={activeTab !== 'box'}>
                <section className="control-section shape-section"><div className="section-heading"><h2>Outline</h2><span>01</span></div><div className="shape-options">{(['rectangle', 'rounded', 'polygon'] as Outline[]).map((outline) => <button key={outline} className={`shape-option ${parameters.outline === outline ? 'selected' : ''}`} aria-pressed={parameters.outline === outline} onClick={() => selectOutline(outline)}><ShapeIcon shape={outline} /><span>{outline === 'rectangle' ? 'Rectangle' : outline === 'rounded' ? 'Rounded' : 'Polygon'}</span>{parameters.outline === outline && <span className="shape-check"><Check size={9} strokeWidth={3} /></span>}</button>)}</div>{parameters.outline === 'rounded' && <div className="shape-extra"><NumberField label="Corner radius" field="cornerRadius" value={parameters.cornerRadius} min={0} max={250} {...fieldProps} /><p className="field-hint">Use 0 for square corners, or at least 0.1 mm.</p></div>}{parameters.outline === 'polygon' && <div className="shape-extra"><NumberField label="Number of sides" field="polygonSides" value={parameters.polygonSides} min={3} max={12} step={1} unit="sides" {...fieldProps} /><p className="field-hint">An even-sided polygon has opposite parallel walls.</p></div>}</section>
                <section className="control-section"><div className="section-heading"><h2>Dimensions</h2><span>02</span></div><div className="dimension-diagram" aria-hidden="true"><svg viewBox="0 0 270 76"><path className="diagram-back" d="m93 28 58-17 52 26-58 19z" /><path className="diagram-front" d="m93 28 52 28v25L93 53z" transform="translate(0 -12)" /><path className="diagram-side" d="m145 56 58-19v25l-58 19z" transform="translate(0 -12)" /><path className="dimension-line" d="m81 26-1 26m-4-26h8m-8 26h8m13 10 43 23m-45-26 0 7m45 15 0 7m13-2 48-17m-50 13 2 8m46-25 2 8" transform="translate(0 -11)" /><text x="62" y="30">H</text><text x="109" y="74">W</text><text x="180" y="71">D</text></svg><span>Outside measurements</span></div><div className="field-grid three-columns"><NumberField label="Width" field="width" value={parameters.width} min={10} max={500} {...fieldProps} /><NumberField label="Depth" field="depth" value={parameters.depth} min={10} max={500} {...fieldProps} /><NumberField label="Height" field="height" value={parameters.height} min={5} max={500} {...fieldProps} /></div></section>
                <section className="control-section construction-section"><div className="section-heading"><h2>Construction</h2><span>03</span></div><div className="field-grid"><NumberField label="Wall thickness" field="wallThickness" value={parameters.wallThickness} min={0.6} max={100} {...fieldProps} /><NumberField label="Floor thickness" field="floorThickness" value={parameters.floorThickness} min={0.6} max={100} {...fieldProps} /></div><p className="field-hint"><Layers3 size={13} />2.4 mm is a good starting point for everyday storage.</p></section>
                <button className="personalize-callout" onClick={() => setActiveTab('label')}><span className="callout-icon"><Type size={18} /></span><span><strong>A place for your personality</strong><span>Add a label to the inside floor.</span></span><ArrowRight size={16} /></button>
              </div>
              <div id="label-panel" role="tabpanel" aria-labelledby="label-tab" hidden={activeTab !== 'label'}>
                <section className="control-section"><div className="section-heading"><h2>Your finishing touch</h2><span><Type size={14} /></span></div><p className="section-description">Give your box a name, a purpose, or a little personality.</p><label className="text-field"><span className="field-label">Floor label <span>optional</span></span><input aria-label="Floor label" maxLength={64} placeholder="e.g. THE LITTLE THINGS" value={parameters.label} onChange={(event) => onChange({ ...parameters, label: event.target.value })} /><span className="text-counter">{parameters.label.length}/64</span></label><div className="label-preview" aria-hidden="true"><span>{parameters.label || 'MAKE IT YOURS'}</span><small>Centered on the inside floor</small></div><span className="field-label label-style-heading">Label style</span><div className="label-mode-options"><button className={parameters.labelMode === 'raised' ? 'selected' : ''} aria-pressed={parameters.labelMode === 'raised'} onClick={() => onChange({ ...parameters, labelMode: 'raised' })}><Plus size={17} /><strong>Raised</strong><span>Built up from the floor</span></button><button className={parameters.labelMode === 'engraved' ? 'selected' : ''} aria-pressed={parameters.labelMode === 'engraved'} onClick={() => onChange({ ...parameters, labelMode: 'engraved' })}><Minus size={17} /><strong>Engraved</strong><span>Cut into the floor</span></button></div><div className="field-grid"><NumberField label="Text size" field="labelSize" value={parameters.labelSize} min={2} max={60} {...fieldProps} /><NumberField label={parameters.labelMode === 'raised' ? 'Raise height' : 'Engrave depth'} field="labelDepth" value={parameters.labelDepth} min={0.2} max={10} {...fieldProps} /></div><p className="field-hint">Text must fit inside the cavity. Engraving must leave a solid floor underneath.</p><p className="field-hint">The included local font supports Latin letters, numbers, and common punctuation. Unsupported characters are flagged.</p></section>
              </div>
            </div>
            <div className={`inspector-footnote ${error ? 'has-error' : ''}`}>{error ? <><CircleHelp size={15} /><span>{error}</span></> : <><ShieldCheck size={16} /><span>{busy || !hasMesh ? 'Generating the CAD geometry…' : 'Geometry generated locally.'}<br /><strong>Review the exported STL in your slicer.</strong></span></>}</div>
          </aside>
  );
}
