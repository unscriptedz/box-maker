import { Grid2X2, Layers3, RotateCcw, Ruler, Settings2, Type } from 'lucide-react';
import { ControlSection } from '../../components/ui/ControlSection';
import { PrecisionControl } from '../../components/ui/PrecisionControl';
import { Button } from '../../components/ui/Button';
import { FONT_IDS, FONT_LABELS, isFontId } from '../../fonts';
import type { GeneratorEditorProps } from '../../studio/types';
import { formatMm, gridMeasurements, MAX_GRID_COUNT } from '../storage-organiser/layout';
import type { NameOrganiserParameters } from './parameters';
import { InfoTip } from '../../components/ui/InfoTip';
import { NAME_HELP } from './help';
import { editNameOrganiserNumber, NAME_MAX_LENGTH, NAME_RANGES, nameMetrics, nameOrganiserWarnings, toTray, trayLength, withRescaledLayout, type NameNumericKey } from './layout';

export const PRINT_INSTRUCTIONS = 'Print the tray upright and the letters face down, each in its own colour. Glue the letters into their pockets.';

export function NameOrganiserEditor(props: GeneratorEditorProps<NameOrganiserParameters>) {
  const { parameters: p, onChange, onEditStart, onEditEnd, onValidity, invalidFields, reset, onResetDefaults, resetDisabled } = props;
  const metrics = nameMetrics(p);
  const grid = gridMeasurements(toTray(p));
  const warnings = nameOrganiserWarnings(p);
  const issues = (...fields: string[]) => fields.filter((key) => invalidFields.has(key)).length;
  const change = (next: NameOrganiserParameters) => onChange(withRescaledLayout(p, next));
  const field = (key: NameNumericKey, label: string, integer = false) => {
    const [min, max] = key in NAME_RANGES ? NAME_RANGES[key as keyof typeof NAME_RANGES].slice(1) as [number, number]
      : key === 'rows' || key === 'columns' ? [1, MAX_GRID_COUNT] : key === 'dividerThickness' ? [0.6, 100] : [0.6, 500];
    const value = key === 'rows' || key === 'columns' || key === 'dividerThickness' || key === 'dividerHeight' ? p.layout[key] : key === 'trayLength' ? p.trayLength ?? trayLength(p) : p[key];
    return <PrecisionControl label={label} value={value} min={min} max={max} step={integer ? 1 : 0.1} integer={integer} unit={integer ? key : 'mm'} info={NAME_HELP[key]}
      onEditStart={onEditStart} onEditEnd={onEditEnd}
      onChange={(number) => onChange(editNameOrganiserNumber(p, key, number))}
      onValidity={(invalid) => onValidity(key, invalid)} />;
  };
  const setLengthMode = (mode: 'fit' | 'custom') => {
    if (mode === p.lengthMode) return;
    onValidity('trayLength', false);
    const next: NameOrganiserParameters = { ...p, lengthMode: mode };
    if (mode === 'custom') next.trayLength = Math.min(500, Math.max(10, Math.round(trayLength(p) * 10) / 10));
    else delete next.trayLength;
    change(next);
  };
  return <aside className="inspector organiser-inspector name-organiser-inspector" id="model-settings" aria-label="Name organiser settings" tabIndex={-1}>
    <div className="inspector-heading"><div><Settings2 size={17} /><div><h1>Model settings</h1></div></div><Button variant="ghost" className="inspector-reset" disabled={resetDisabled} onClick={onResetDefaults}><RotateCcw size={14} />Reset to Defaults</Button></div>
    <div className="inspector-scroll" key={reset.revision}>
      <ControlSection title="Name" icon={Type} issues={issues('letterHeight', 'letterDepth', 'letterSpacing')}>
        <label className="text-field"><span className="field-label"><InfoTip id="name-organiser-name-info" text={NAME_HELP.name} placement="below">Name</InfoTip></span><input aria-label="Name" aria-describedby="name-organiser-name-info" maxLength={NAME_MAX_LENGTH} placeholder="e.g. CHLOE" value={p.name} onChange={(event) => change({ ...p, name: event.target.value.toUpperCase() })} /><span className="text-counter">{p.name.length}/{NAME_MAX_LENGTH}</span></label>
        <label className="text-field has-info"><span className="field-label"><InfoTip id="name-organiser-font-info" text={NAME_HELP.font}>Font</InfoTip></span><select aria-label="Font" aria-describedby="name-organiser-font-info" className="font-select" value={p.font} onChange={(event) => { if (isFontId(event.target.value)) change({ ...p, font: event.target.value }); }}>{FONT_IDS.map((id) => <option key={id} value={id}>{FONT_LABELS[id]}</option>)}</select></label>
        <div className="precision-stack">{field('letterHeight', 'Letter height')}{field('letterDepth', 'Letter depth')}{field('letterSpacing', 'Letter spacing')}{field('letterLift', 'Letter lift')}</div>
        <p className="field-hint" data-testid="name-width">{metrics ? `Name width × height: ${formatMm(metrics.width)} × ${formatMm(metrics.height)} mm` : 'Type a name to see its size.'}</p>
      </ControlSection>
      <ControlSection title="Tray" icon={Ruler} issues={issues('trayLength', 'endMargin', 'trayDepth', 'trayHeight')}>
        <div className="has-info">
        <span className="field-label length-mode-label"><InfoTip id="name-organiser-length-info" text={NAME_HELP.lengthMode}>Tray length</InfoTip></span>
        <div className="length-mode" role="radiogroup" aria-label="Tray length" aria-describedby="name-organiser-length-info">
          <label><input type="radio" name="length-mode" checked={p.lengthMode === 'fit'} onChange={() => setLengthMode('fit')} />Fit the name</label>
          <label><input type="radio" name="length-mode" checked={p.lengthMode === 'custom'} onChange={() => setLengthMode('custom')} />Custom</label>
        </div>
        </div>
        <div className="precision-stack">{p.lengthMode === 'custom' ? field('trayLength', 'Tray length') : field('endMargin', 'End margin')}{field('trayDepth', 'Tray depth')}{field('trayHeight', 'Tray height')}</div>
        <p className="field-hint" data-testid="overall-size">{metrics ? `Overall ${formatMm(metrics.length)} × ${formatMm(metrics.overallDepth)} × ${formatMm(metrics.overallHeight)} mm (length × depth × height).` : 'The tray follows the name once it has letters.'}</p>
        {warnings.map((warning) => <p key={warning} className="field-hint plate-warning" role="note">{warning}</p>)}
      </ControlSection>
      <ControlSection title="Compartments" icon={Grid2X2} issues={issues('rows', 'columns', 'dividerThickness', 'dividerHeight')}>
        <div className="precision-stack">{field('rows', 'Rows', true)}{field('columns', 'Columns', true)}</div>
        <p className="field-hint">{grid.wallCount ? `${grid.compartmentCount} spaces. Drag a wall in the layout or 3D view to resize them.` : '1 × 1 makes an open tray with no dividers.'}</p>
        <label className="match-tray-height"><input type="checkbox" checked={p.layout.heightMode === 'tray'} onChange={(event) => {
          onValidity('dividerHeight', false);
          onChange({ ...p, layout: { ...p.layout, heightMode: event.target.checked ? 'tray' : 'custom', dividerHeight: event.target.checked ? p.layout.dividerHeight : grid.dividerHeight } });
        }} /><span><strong>Match tray height</strong><small>Internal walls reach the tray rim.</small></span></label>
        <div className="precision-stack organiser-divider-controls">{field('dividerThickness', 'Divider thickness')}{p.layout.heightMode !== 'tray' && field('dividerHeight', 'Divider height')}</div>
      </ControlSection>
      <ControlSection title="Walls, floor and fit" icon={Layers3} issues={issues('wallThickness', 'floorThickness', 'pocketDepth', 'pocketClearance')}>
        <div className="precision-stack">{field('wallThickness', 'Wall thickness')}{field('floorThickness', 'Floor thickness')}{field('pocketDepth', 'Pocket depth')}{field('pocketClearance', 'Pocket clearance')}</div>
        <p className="field-hint">Pockets in the tray front locate the letters. Clearance is the gap on each side; 0.15 mm suits most printers. Use 0 mm pocket depth for a flat front.</p>
        <p className="field-hint print-instructions">{PRINT_INSTRUCTIONS}</p>
      </ControlSection>
    </div>
  </aside>;
}
