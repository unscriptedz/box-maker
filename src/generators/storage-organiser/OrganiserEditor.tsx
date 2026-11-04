import { Grid2X2, Layers3, RotateCcw, Ruler, Settings2 } from 'lucide-react';
import { ControlSection } from '../../components/ui/ControlSection';
import { PrecisionControl } from '../../components/ui/PrecisionControl';
import { Button } from '../../components/ui/Button';
import type { GeneratorEditorProps } from '../../studio/types';
import { TRAY_SIDES, type OrganiserParameters } from './parameters';
import { ORGANISER_HELP } from './help';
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
    return <PrecisionControl label={label} value={value} min={min} max={max} step={integer ? 1 : 0.1} integer={integer} unit={integer ? (key === 'rows' ? 'rows' : 'columns') : 'mm'} info={ORGANISER_HELP[key]} onEditStart={onEditStart} onEditEnd={onEditEnd}
      onChange={(number) => onChange(editOrganiserNumber(p, key, number))}
      onValidity={(invalid) => onValidity(key, invalid)} />;
  };
  return <aside className="inspector organiser-inspector" id="model-settings" aria-label="Organiser settings" tabIndex={-1}>
    <div className="inspector-heading"><div><Settings2 size={17} /><div><h1>Model settings</h1></div></div><Button variant="ghost" className="inspector-reset" disabled={resetDisabled} onClick={onResetDefaults}><RotateCcw size={14} />Reset to Defaults</Button></div>
    <div className="inspector-scroll" key={reset.revision}>
      <ControlSection title="Tray size" icon={Ruler} issues={issues('length', 'width', 'height')}>
        <p className="section-description">Outside measurements. Length runs left to right; width runs front to back.</p>
        <div className="precision-stack">{field('length', 'Length', 10, 500)}{field('width', 'Width', 10, 500)}{field('height', 'Height', 5, 500)}</div>
        {selectedSide ? <>
          <Button className="equalise-side-heights" disabled={!differentSideHeights || resetDisabled || busy || !hasMesh || Boolean(error)} onClick={() => onChange(matchSideHeights(p, selectedSide))}>Make walls the same height</Button>
          <p className="field-hint">Copies the {selectedSide} side’s height ({formatMm(sideHeight(p, selectedSide))} mm) to all four sides.</p>
        </> : <p className="field-hint">Height sets all four sides. Select a side in the 3D view to change just that side.</p>}
      </ControlSection>
      <ControlSection title="Compartments" icon={Grid2X2} issues={issues('rows', 'columns', 'dividerThickness', 'dividerHeight')}>
        <p className="section-description">Columns go across the length; rows go front to back.</p>
        <div className="precision-stack">{field('rows', 'Rows', 1, MAX_GRID_COUNT, true)}{field('columns', 'Columns', 1, MAX_GRID_COUNT, true)}</div>
        <p className="field-hint">{measurements.wallCount ? `${measurements.compartmentCount} spaces. Drag a wall in the layout or 3D view to resize them. Changing a count re-spaces that direction evenly.` : '1 × 1 makes an open tray with no dividers.'}</p>
        <label className="match-tray-height"><input type="checkbox" checked={p.layout.heightMode === 'tray'} onChange={(event) => {
          onValidity('dividerHeight', false);
          onChange({ ...p, layout: { ...p.layout, heightMode: event.target.checked ? 'tray' : 'custom', dividerHeight: event.target.checked ? p.layout.dividerHeight : measurements.dividerHeight } });
        }} /><span><strong>Match tray height</strong><small>Internal walls follow the lowest side automatically.</small></span></label>
        <div className="precision-stack organiser-divider-controls">{field('dividerThickness', 'Divider thickness', 0.6, 100)}{p.layout.heightMode !== 'tray' && field('dividerHeight', 'Divider height', 0.6, 500)}</div>
        <p className="field-hint">{p.layout.heightMode === 'tray' ? `Dividers reach the lowest rim, ${formatMm(measurements.insideHeight)} mm above the floor.` : `Measured from the inside floor, up to ${formatMm(measurements.insideHeight)} mm.`}</p>
      </ControlSection>
      <ControlSection title="Walls and floor" icon={Layers3} issues={issues('wallThickness', 'floorThickness')}>
        <div className="precision-stack">{field('wallThickness', 'Wall thickness', 0.6, 100)}{field('floorThickness', 'Floor thickness', 0.6, 100)}</div>
        <p className="field-hint">2.4 mm is a good starting point for everyday storage.</p>
      </ControlSection>
    </div>
  </aside>;
}
