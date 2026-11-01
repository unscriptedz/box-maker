import { CircleHelp, Grid2X2, Layers3, RotateCcw, Ruler, Settings2, ShieldCheck } from 'lucide-react';
import { ControlSection } from '../../components/ui/ControlSection';
import { PrecisionControl } from '../../components/ui/PrecisionControl';
import { Button } from '../../components/ui/Button';
import type { GeneratorEditorProps } from '../../studio/types';
import { TRAY_SIDES, type OrganiserParameters } from './parameters';
import { editOrganiserNumber, formatMm, gridMeasurements, matchSideHeights, MAX_GRID_COUNT, sideHeight } from './layout';

export function OrganiserEditor(props: GeneratorEditorProps<OrganiserParameters>) {
  const { parameters: p, onChange, onEditStart, onEditEnd, onValidity, invalidFields, reset, error, busy, hasMesh, onResetDefaults, resetDisabled } = props;
  const measurements = gridMeasurements(p);
  const selectedSide = TRAY_SIDES.find((side) => props.selectedSurfaceId === `side-${side}` || props.selectedSurfaceId === `resize-${side}`);
  const differentSideHeights = TRAY_SIDES.some((side) => sideHeight(p, side) !== p.height);
  const issues = (...fields: string[]) => fields.filter((field) => invalidFields.has(field)).length;
  const field = (key: 'length' | 'width' | 'height' | 'wallThickness' | 'floorThickness' | 'rows' | 'columns' | 'dividerThickness' | 'dividerHeight', label: string, min: number, max: number, integer = false) => {
    const inLayout = key === 'rows' || key === 'columns' || key === 'dividerThickness' || key === 'dividerHeight';
    const value = inLayout ? p.layout[key] : p[key];
    return <PrecisionControl label={label} value={value} min={min} max={max} step={integer ? 1 : 0.1} integer={integer} unit={integer ? (key === 'rows' ? 'rows' : 'columns') : 'mm'} onEditStart={onEditStart} onEditEnd={onEditEnd}
      onChange={(number) => onChange(editOrganiserNumber(p, key, number))}
      onValidity={(invalid) => onValidity(key, invalid)} />;
  };
  return <aside className="inspector organiser-inspector" id="model-settings" aria-label="Organiser settings" tabIndex={-1}>
    <div className="inspector-heading"><div><Settings2 size={17} /><div><span className="panel-eyebrow">STORAGE ORGANISER</span><h1>Model settings</h1></div></div><Button variant="ghost" className="inspector-reset" disabled={resetDisabled} onClick={onResetDefaults}><RotateCcw size={14} />Reset to Defaults</Button></div>
    <div className="organiser-intro"><span className="organiser-mode"><Grid2X2 size={14} />Storage organiser</span><p>Choose rows and columns, then drag a wall in the layout or 3D view to make each space fit.</p></div>
    <div className="inspector-scroll" key={reset.revision}>
      <ControlSection title="Tray size" icon={Ruler} issues={issues('length', 'width', 'height')}>
        <p className="section-description">Outside measurements. Length runs left to right; width runs front to back. Height sets all four sides together. Click an outer side in 3D: ↔ resizes the tray; ↕ changes that side’s height.</p>
        <div className="precision-stack">{field('length', 'Length', 10, 500)}{field('width', 'Width', 10, 500)}{field('height', 'Height', 5, 500)}</div>
        <Button className="equalise-side-heights" disabled={!selectedSide || !differentSideHeights || resetDisabled || busy || !hasMesh || Boolean(error)} onClick={() => { if (selectedSide) onChange(matchSideHeights(p, selectedSide)); }}>Make walls the same height</Button>
        <p className="field-hint">{selectedSide ? `Copy the selected ${selectedSide} side’s height (${formatMm(sideHeight(p, selectedSide))} mm) to all four outer sides. Undo brings back your individual heights.` : 'Select an outer side in the 3D view, then copy its height to all four outer sides.'}</p>
      </ControlSection>
      <ControlSection title="Compartments" icon={Grid2X2} issues={issues('rows', 'columns', 'dividerThickness', 'dividerHeight')}>
        <p className="section-description">Columns go across the length. Rows go from front to back.</p>
        <div className="precision-stack">{field('rows', 'Rows', 1, MAX_GRID_COUNT, true)}{field('columns', 'Columns', 1, MAX_GRID_COUNT, true)}</div>
        <p className="field-hint">{measurements.wallCount ? `${measurements.compartmentCount} spaces. Drag a wall in the layout to resize neighbouring spaces. Changing a count resets spacing in that direction.` : '1 row × 1 column makes an open tray with no internal dividers.'}</p>
        <label className="match-tray-height"><input type="checkbox" checked={p.layout.heightMode === 'tray'} onChange={(event) => {
          onValidity('dividerHeight', false);
          onChange({ ...p, layout: { ...p.layout, heightMode: event.target.checked ? 'tray' : 'custom', dividerHeight: event.target.checked ? p.layout.dividerHeight : measurements.dividerHeight } });
        }} /><span><strong>Match tray height</strong><small>Internal walls follow the lowest side automatically.</small></span></label>
        <div className="precision-stack organiser-divider-controls">{field('dividerThickness', 'Divider thickness', 0.6, 100)}{p.layout.heightMode !== 'tray' && field('dividerHeight', 'Divider height', 0.6, 500)}</div>
        <p className="field-hint">{p.layout.heightMode === 'tray' ? `Dividers reach the lowest rim: ${formatMm(measurements.insideHeight)} mm above the floor. Uncheck Match tray height for lower dividers.` : `Divider height starts at the inside floor. Use up to ${formatMm(measurements.insideHeight)} mm, or check Match tray height to follow the lowest rim.`}</p>
      </ControlSection>
      <ControlSection title="Walls and floor" icon={Layers3} issues={issues('wallThickness', 'floorThickness')}>
        <div className="precision-stack">{field('wallThickness', 'Wall thickness', 0.6, 100)}{field('floorThickness', 'Floor thickness', 0.6, 100)}</div>
        <p className="field-hint">2.4 mm is a useful starting point. Thicker walls and dividers leave less room inside.</p>
      </ControlSection>
    </div>
    <div className={`inspector-footnote ${error ? 'has-error' : ''}`}>{error ? <><CircleHelp size={15} /><span>{error}</span></> : <><ShieldCheck size={16} /><span>{busy || !hasMesh ? 'Generating printable geometry…' : 'One connected tray, generated locally.'}<br /><strong>Review the exported STL in your slicer.</strong></span></>}</div>
  </aside>;
}
