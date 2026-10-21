import { useEffect, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ArrowRight, Box, Check, CircleHelp, Layers3, Minus, Plus, Settings2, ShieldCheck, Type, Scan, Ruler, RotateCcw } from 'lucide-react';
import { ControlSection } from '../../components/ui/ControlSection';
import { Button } from '../../components/ui/Button';
import type { GeneratorEditorProps } from '../../studio/types';
import type { BoxParameters, Outline } from './parameters';
import { NumberField } from './NumberField';
import { ShapeIcon } from './ShapeIcon';

export function StorageBoxEditor({ parameters, onChange, onValidity, invalidFields, reset, error, busy, hasMesh, onResetDefaults, resetDisabled }: GeneratorEditorProps<BoxParameters>) {
  const [activeTab, setActiveTab] = useState<'box' | 'label'>('box');
  useEffect(() => {
    // Library loads retain the selected tab; new/import starts at the box panel.
    if (reset.reason !== 'load') setActiveTab('box');
  }, [reset.revision, reset.reason]);

  const updateNumber = (field: keyof BoxParameters, value: number) => onChange({ ...parameters, [field]: value });
  const fieldProps = { onChange: updateNumber, onValidity };
  const issues = (...fields: (keyof BoxParameters)[]) => fields.filter((field) => invalidFields.has(field)).length;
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
          <aside className="inspector" id="model-settings" aria-label="Box settings" tabIndex={-1}>
            <div className="inspector-heading"><div><Settings2 size={17} /><div><span className="panel-eyebrow">PARAMETRIC DESIGN</span><h1>Model settings</h1></div></div><Button variant="ghost" className="inspector-reset" disabled={resetDisabled} onClick={onResetDefaults} title="Restore the generator’s default settings after confirmation"><RotateCcw size={14} aria-hidden="true" />Reset to Defaults</Button></div>
            <div className="inspector-tabs" role="tablist" aria-label="Settings group"><button id="box-tab" role="tab" tabIndex={activeTab === 'box' ? 0 : -1} onKeyDown={onTabKeyDown} aria-selected={activeTab === 'box'} aria-controls="box-panel" className={activeTab === 'box' ? 'active' : ''} onClick={() => setActiveTab('box')}><Box size={15} />Box settings</button><button id="label-tab" role="tab" tabIndex={activeTab === 'label' ? 0 : -1} onKeyDown={onTabKeyDown} aria-selected={activeTab === 'label'} aria-controls="label-panel" className={activeTab === 'label' ? 'active' : ''} onClick={() => setActiveTab('label')}><Type size={16} />Personalize{parameters.label && <i />}</button></div>
            <div className="inspector-scroll" key={reset.revision}>
              <div id="box-panel" role="tabpanel" aria-labelledby="box-tab" hidden={activeTab !== 'box'}>
                <ControlSection title="Outline" icon={Scan} issues={issues('cornerRadius', 'polygonSides')}><div className="shape-options">{(['rectangle', 'rounded', 'polygon'] as Outline[]).map((outline) => <button key={outline} className={`shape-option ${parameters.outline === outline ? 'selected' : ''}`} aria-pressed={parameters.outline === outline} onClick={() => selectOutline(outline)}><ShapeIcon shape={outline} /><span>{outline === 'rectangle' ? 'Rectangle' : outline === 'rounded' ? 'Rounded' : 'Polygon'}</span>{parameters.outline === outline && <span className="shape-check"><Check size={9} strokeWidth={3} /></span>}</button>)}</div>{parameters.outline === 'rounded' && <div className="shape-extra"><NumberField label="Corner radius" field="cornerRadius" value={parameters.cornerRadius} min={0} max={250} {...fieldProps} /><p className="field-hint">Use 0 for square corners, or at least 0.1 mm.</p></div>}{parameters.outline === 'polygon' && <div className="shape-extra"><NumberField label="Number of sides" field="polygonSides" value={parameters.polygonSides} min={3} max={12} step={1} unit="sides" {...fieldProps} /><p className="field-hint">An even-sided polygon has opposite parallel walls.</p></div>}</ControlSection>
                <ControlSection title="Dimensions" icon={Ruler} issues={issues('width', 'depth', 'height')}>
                  <p className="section-description">Outside measurements of your box.</p>
                  <div className="precision-stack">
                    <NumberField label="Width" field="width" value={parameters.width} min={10} max={500} {...fieldProps} />
                    <NumberField label="Depth" field="depth" value={parameters.depth} min={10} max={500} {...fieldProps} />
                    <NumberField label="Height" field="height" value={parameters.height} min={5} max={500} {...fieldProps} />
                  </div>
                </ControlSection>
                <ControlSection title="Construction" icon={Layers3} issues={issues('wallThickness', 'floorThickness')}>
                  <div className="precision-stack">
                    <NumberField label="Wall thickness" field="wallThickness" value={parameters.wallThickness} min={0.6} max={100} {...fieldProps} />
                    <NumberField label="Floor thickness" field="floorThickness" value={parameters.floorThickness} min={0.6} max={100} {...fieldProps} />
                  </div>
                  <p className="field-hint"><Layers3 size={14} />2.4 mm is a good starting point for everyday storage.</p>
                </ControlSection>
                <button className="personalize-callout" onClick={() => setActiveTab('label')}><span className="callout-icon"><Type size={18} /></span><span><strong>A place for your personality</strong><span>Add a label to the inside floor.</span></span><ArrowRight size={16} /></button>
              </div>
              <div id="label-panel" role="tabpanel" aria-labelledby="label-tab" hidden={activeTab !== 'label'}>
                <ControlSection title="Floor label" icon={Type} issues={issues('labelSize', 'labelDepth')}><p className="section-description">Give your box a name, a purpose, or a little personality.</p><label className="text-field"><span className="field-label">Floor label <span>optional</span></span><input aria-label="Floor label" maxLength={64} placeholder="e.g. THE LITTLE THINGS" value={parameters.label} onChange={(event) => onChange({ ...parameters, label: event.target.value })} /><span className="text-counter">{parameters.label.length}/64</span></label><div className="label-preview" aria-hidden="true"><span>{parameters.label || 'MAKE IT YOURS'}</span><small>Centered on the inside floor</small></div><span className="field-label label-style-heading">Label style</span><div className="label-mode-options"><button className={parameters.labelMode === 'raised' ? 'selected' : ''} aria-pressed={parameters.labelMode === 'raised'} onClick={() => onChange({ ...parameters, labelMode: 'raised' })}><Plus size={17} /><strong>Raised</strong><span>Built up from the floor</span></button><button className={parameters.labelMode === 'engraved' ? 'selected' : ''} aria-pressed={parameters.labelMode === 'engraved'} onClick={() => onChange({ ...parameters, labelMode: 'engraved' })}><Minus size={17} /><strong>Engraved</strong><span>Cut into the floor</span></button></div><div className="precision-stack"><NumberField label="Text size" field="labelSize" value={parameters.labelSize} min={2} max={60} {...fieldProps} /><NumberField label={parameters.labelMode === 'raised' ? 'Raise height' : 'Engrave depth'} field="labelDepth" value={parameters.labelDepth} min={0.2} max={10} {...fieldProps} /></div><p className="field-hint">Text must fit inside the cavity. Engraving must leave a solid floor underneath.</p><p className="field-hint">The included local font supports Latin letters, numbers, and common punctuation. Unsupported characters are flagged.</p></ControlSection>
              </div>
            </div>
            <div className={`inspector-footnote ${error ? 'has-error' : ''}`}>{error ? <><CircleHelp size={15} /><span>{error}</span></> : <><ShieldCheck size={16} /><span>{busy || !hasMesh ? 'Generating the CAD geometry…' : 'Geometry generated locally.'}<br /><strong>Review the exported STL in your slicer.</strong></span></>}</div>
          </aside>
  );
}
