import { Grid2X2, Layers3, RotateCcw, Ruler, Settings2, Shapes, Type } from 'lucide-react';
import { useId } from 'react';
import { ControlSection } from '../../components/ui/ControlSection';
import { PrecisionControl } from '../../components/ui/PrecisionControl';
import { Button } from '../../components/ui/Button';
import { InfoTip } from '../../components/ui/InfoTip';
import { FONT_IDS, FONT_LABELS, isFontId } from '../../fonts';
import type { GeneratorEditorProps } from '../../studio/types';
import { formatMm, gridMeasurements, MAX_GRID_COUNT } from '../storage-organiser/layout';
import type { FrontStyle, NameOrganiserParameters } from './parameters';
import { NAME_HELP } from './help';
import { editNameOrganiserNumber, isPlateInset, NAME_MAX_LENGTH, NAME_RANGES, nameMetrics, nameOrganiserWarnings, toTray, trayHeight, trayLength, withRescaledLayout, type NameNumericKey } from './layout';

export const blockPrintInstructions = (p: NameOrganiserParameters) =>
  `Print the tray upright and the letters face down, each in its own colour. ${p.pocketDepth > 0 ? 'Glue the letters into their pockets.' : 'Glue the front flat onto the tray front.'}`;
export const plaquePrintInstructions = (p: NameOrganiserParameters) =>
  `Print the box upright. Print the plate flat and change filament at ${formatMm(p.plateThickness)} mm so the letters come out in their own colour. No supports are needed. ${isPlateInset(p) ? 'Drop the plate into the front pocket and glue it to the box front.' : 'Glue the plate to the front of the box.'}`;

/** A labelled group of radio buttons with a hover explanation. */
function Choice<T extends string>({ label, info, value, options, onChange }: { label: string; info: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void }) {
  const id = useId().replace(/:/g, '');
  return <div className="has-info choice-group">
    <span className="field-label length-mode-label"><InfoTip id={`${id}-info`} text={info}>{label}</InfoTip></span>
    <div className="length-mode" role="radiogroup" aria-label={label} aria-describedby={`${id}-info`}>
      {options.map(([option, text]) => <label key={option}><input type="radio" name={id} checked={value === option} onChange={() => onChange(option)} />{text}</label>)}
    </div>
  </div>;
}

export function NameOrganiserEditor(props: GeneratorEditorProps<NameOrganiserParameters>) {
  const { parameters: p, onChange, onEditStart, onEditEnd, onValidity, invalidFields, reset, onResetDefaults, resetDisabled } = props;
  const plaque = p.frontStyle === 'plaque';
  const joined = !plaque && p.spacingMode === 'join';
  const pockets = !plaque && p.pocketDepth > 0;
  const inset = isPlateInset(p);
  const metrics = nameMetrics(p);
  const grid = gridMeasurements(toTray(p));
  const warnings = nameOrganiserWarnings(p);
  const issues = (...fields: string[]) => fields.filter((key) => invalidFields.has(key)).length;
  const change = (next: NameOrganiserParameters) => onChange(withRescaledLayout(p, next));
  const field = (key: NameNumericKey, label: string, integer = false, info: string = NAME_HELP[key]) => {
    const [min, max] = key in NAME_RANGES ? NAME_RANGES[key as keyof typeof NAME_RANGES].slice(1) as [number, number]
      : key === 'rows' || key === 'columns' ? [1, MAX_GRID_COUNT] : key === 'dividerThickness' ? [0.6, 100] : [0.6, 500];
    const value = key === 'rows' || key === 'columns' || key === 'dividerThickness' || key === 'dividerHeight' ? p.layout[key] : key === 'trayLength' ? p.trayLength ?? trayLength(p) : p[key];
    return <PrecisionControl label={label} value={value} min={min} max={max} step={integer ? 1 : 0.1} integer={integer} unit={integer ? key : 'mm'} info={info}
      onEditStart={onEditStart} onEditEnd={onEditEnd}
      onChange={(number) => {
        // No pockets hides the clearance; drop its unfinished entry.
        if (key === 'pocketDepth' && number === 0) onValidity('pocketClearance', false);
        onChange(editNameOrganiserNumber(p, key, number));
      }}
      onValidity={(invalid) => onValidity(key, invalid)} />;
  };
  const setLengthMode = (mode: 'fit' | 'custom') => {
    if (mode === p.lengthMode) return;
    onValidity('trayLength', false);
    onValidity('endMargin', false);
    const next: NameOrganiserParameters = { ...p, lengthMode: mode };
    if (mode === 'custom') next.trayLength = Math.min(500, Math.max(10, Math.round(trayLength(p) * 10) / 10));
    else delete next.trayLength;
    change(next);
  };
  const setFrontStyle = (frontStyle: FrontStyle) => {
    if (frontStyle === p.frontStyle) return;
    // Clear the errors of every field the other style hides; their unfinished entries are dropped.
    // The clearance stays for block pockets and for a sunk plate.
    const hidden = frontStyle === 'plaque'
      ? ['letterDepth', 'letterOverlap', 'pocketDepth', ...(p.plateInset ? [] : ['pocketClearance'])]
      : ['plateBorder', 'plateThickness', 'letterRelief', 'plateEdgeRadius', 'cornerRadius', ...(p.pocketDepth > 0 ? [] : ['pocketClearance'])];
    for (const key of hidden) onValidity(key, false);
    change({ ...p, frontStyle });
  };
  const setHeightMode = (match: boolean) => {
    onValidity('trayHeight', false);
    // Switching to a custom height starts from the matched height, so nothing jumps.
    change({ ...p, trayHeightMode: match ? 'plate' : 'custom', trayHeight: match ? p.trayHeight : Math.round(trayHeight(p) * 10) / 10 });
  };
  return <aside className="inspector organiser-inspector name-organiser-inspector" id="model-settings" aria-label="Name organiser settings" tabIndex={-1}>
    <div className="inspector-heading"><div><Settings2 size={17} /><div><h1>Model settings</h1></div></div><Button variant="ghost" className="inspector-reset" disabled={resetDisabled} onClick={onResetDefaults}><RotateCcw size={14} />Reset to Defaults</Button></div>
    <div className="inspector-scroll" key={reset.revision}>
      <ControlSection title="Name" icon={Type} issues={issues('letterHeight', 'letterDepth', 'letterSpacing', 'letterLift')}>
        <label className="text-field"><span className="field-label"><InfoTip id="name-organiser-name-info" text={NAME_HELP.name} placement="below">Name</InfoTip></span><input aria-label="Name" aria-describedby="name-organiser-name-info" maxLength={NAME_MAX_LENGTH} placeholder="e.g. CHLOE" value={p.name} onChange={(event) => change({ ...p, name: event.target.value.toUpperCase() })} /><span className="text-counter">{p.name.length}/{NAME_MAX_LENGTH}</span></label>
        <Choice label="Front style" info={NAME_HELP.frontStyle} value={p.frontStyle} options={[['plaque', 'Plaque'], ['block', 'Block letters']]} onChange={setFrontStyle} />
        <label className="text-field has-info"><span className="field-label"><InfoTip id="name-organiser-font-info" text={NAME_HELP.font}>Font</InfoTip></span><select aria-label="Font" aria-describedby="name-organiser-font-info" className="font-select" value={p.font} onChange={(event) => { if (isFontId(event.target.value)) change({ ...p, font: event.target.value }); }}>{FONT_IDS.map((id) => <option key={id} value={id}>{FONT_LABELS[id]}</option>)}</select></label>
        <div className="precision-stack">{field('letterHeight', 'Letter height')}{!plaque && field('letterDepth', 'Letter depth')}{joined ? field('letterSpacing', 'Word gap', false, NAME_HELP.wordGap) : field('letterSpacing', 'Letter spacing')}{joined && field('letterOverlap', 'Letter overlap')}{field('letterLift', 'Letter lift')}</div>
        {!plaque && <label className="match-tray-height has-info"><input type="checkbox" checked={p.spacingMode === 'join'} aria-describedby="name-organiser-join-info" onChange={(event) => { onValidity('letterSpacing', false); onValidity('letterOverlap', false); change({ ...p, spacingMode: event.target.checked ? 'join' : 'custom' }); }} /><span><strong><InfoTip id="name-organiser-join-info" text={NAME_HELP.spacingMode}>Join letters</InfoTip></strong><small>{joined ? 'Letters in each word overlap into one piece.' : 'Use the letter spacing above.'}</small></span></label>}
        <p className="field-hint" data-testid="name-width">{metrics ? `Name width × height: ${formatMm(metrics.width)} × ${formatMm(metrics.height)} mm` : 'Type a name to see its size.'}</p>
      </ControlSection>
      {plaque && <ControlSection title="Plate" icon={Shapes} issues={issues('plateBorder', 'plateThickness', 'letterRelief', 'plateEdgeRadius')}>
        <Choice label="Plate outline" info={NAME_HELP.plateOutline} value={p.plateOutline} options={[['follow', 'Follow the letters'], ['rounded', 'Rounded rectangle']]} onChange={(plateOutline) => change({ ...p, plateOutline })} />
        <label className="match-tray-height has-info"><input type="checkbox" checked={p.plateInset} aria-describedby="name-organiser-inset-info" onChange={(event) => {
          // A plate glued on the face hides the clearance; drop its unfinished entry.
          if (!event.target.checked) onValidity('pocketClearance', false);
          change({ ...p, plateInset: event.target.checked });
        }} /><span><strong><InfoTip id="name-organiser-inset-info" text={NAME_HELP.plateInset}>Sink the plate into the box</InfoTip></strong><small>The box wraps the plate's sides and bottom so it sits flush.</small></span></label>
        <div className="precision-stack">{field('plateBorder', 'Plate border')}{field('plateThickness', 'Plate thickness')}{field('letterRelief', 'Letter relief')}{field('plateEdgeRadius', 'Plate edge rounding')}</div>
        <p className="field-hint print-instructions">{plaquePrintInstructions(p)}</p>
      </ControlSection>}
      <ControlSection title={plaque ? 'Box' : 'Tray'} icon={Ruler} issues={issues('cornerRadius', 'trayLength', 'endMargin', 'trayDepth', 'trayHeight')}>
        {plaque && <Choice label="Box shape" info={NAME_HELP.boxShape} value={p.boxShape} options={[['rounded', 'Rounded back'], ['square', 'Square']]} onChange={(boxShape) => { onValidity('cornerRadius', false); change({ ...p, boxShape }); }} />}
        {plaque && p.boxShape === 'rounded' && <div className="precision-stack">{field('cornerRadius', 'Corner radius')}</div>}
        <Choice label="Tray length" info={NAME_HELP.lengthMode} value={p.lengthMode} options={[['fit', 'Fit the name'], ['custom', 'Custom']]} onChange={setLengthMode} />
        <div className="precision-stack">{p.lengthMode === 'custom' ? field('trayLength', 'Tray length') : field('endMargin', 'End margin')}{field('trayDepth', 'Tray depth')}{p.trayHeightMode === 'custom' && field('trayHeight', 'Tray height')}</div>
        <label className="match-tray-height has-info"><input type="checkbox" checked={p.trayHeightMode === 'plate'} aria-describedby="name-organiser-height-info" onChange={(event) => setHeightMode(event.target.checked)} /><span><strong><InfoTip id="name-organiser-height-info" text={NAME_HELP.trayHeightMode}>{plaque ? 'Match the plate' : 'Match the letters'}</InfoTip></strong><small>{p.trayHeightMode === 'plate' ? `The rim lines up with the ${plaque ? 'plate' : 'letter'} top, ${formatMm(trayHeight(p))} mm high.` : 'Use the tray height above.'}</small></span></label>
        <p className="field-hint" data-testid="overall-size">{metrics ? `Overall ${formatMm(metrics.length)} × ${formatMm(metrics.overallDepth)} × ${formatMm(metrics.overallHeight)} mm (length × depth × height).` : 'The tray follows the name once it has letters.'}</p>
        {warnings.map((warning) => <p key={warning} className="field-hint plate-warning" role="note">{warning}</p>)}
      </ControlSection>
      <ControlSection title="Compartments" icon={Grid2X2} issues={issues('rows', 'columns', 'dividerThickness', 'dividerHeight')}>
        <div className="precision-stack">{field('rows', 'Rows', true)}{field('columns', 'Columns', true)}</div>
        <p className="field-hint">{grid.wallCount ? `${grid.compartmentCount} spaces. Drag a wall in the layout or 3D view to resize them.${plaque && p.boxShape === 'rounded' ? ' Back corner spaces follow the rounded corners.' : ''}` : '1 × 1 makes an open tray with no dividers.'}</p>
        <label className="match-tray-height"><input type="checkbox" checked={p.layout.heightMode === 'tray'} onChange={(event) => {
          onValidity('dividerHeight', false);
          onChange({ ...p, layout: { ...p.layout, heightMode: event.target.checked ? 'tray' : 'custom', dividerHeight: event.target.checked ? p.layout.dividerHeight : grid.dividerHeight } });
        }} /><span><strong>Match tray height</strong><small>Internal walls reach the tray rim.</small></span></label>
        <div className="precision-stack organiser-divider-controls">{field('dividerThickness', 'Divider thickness')}{p.layout.heightMode !== 'tray' && field('dividerHeight', 'Divider height')}</div>
      </ControlSection>
      <ControlSection title={plaque ? 'Walls and floor' : 'Walls, floor and fit'} icon={Layers3} issues={issues('wallThickness', 'floorThickness', 'pocketDepth', 'pocketClearance')}>
        <div className="precision-stack">{field('wallThickness', 'Wall thickness')}{field('floorThickness', 'Floor thickness')}{!plaque && field('pocketDepth', 'Pocket depth')}{(pockets || inset) && field('pocketClearance', 'Pocket clearance', false, inset ? NAME_HELP.plateClearance : NAME_HELP.pocketClearance)}</div>
        {inset && <p className="field-hint">The plate drops into a pocket framed by the side walls and floor. Clearance is the gap at each side and below the plate; 0.15 mm suits most printers.</p>}
        {pockets && <p className="field-hint">Pockets in the tray front locate the letters. Clearance is the gap on each side; 0.15 mm suits most printers. Use 0 mm pocket depth for a flat front.</p>}
        {!plaque && <p className="field-hint print-instructions">{blockPrintInstructions(p)}</p>}
      </ControlSection>
    </div>
  </aside>;
}
