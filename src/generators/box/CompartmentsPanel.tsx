import { useId } from 'react';
import { InfoTip } from '../../components/ui/InfoTip';
import { MoreSettings } from '../../components/ui/MoreSettings';
import { PrecisionControl } from '../../components/ui/PrecisionControl';
import { BOX_HELP } from './help';
import { editBox, hasFront, type Box } from './model';
import { countSpaces, MAX_SPACES } from './spaces';
import type { BoxPanelProps } from './SizePanel';

/** The Compartments step beside the plan: what to do, the space count and the wall settings. */
export function CompartmentsPanel({ box, onChange, onEditStart, onEditEnd, onValidity, invalidFields, error }: BoxPanelProps & { error: string | null }) {
  const id = useId().replace(/:/g, '');
  const count = countSpaces(box.spaces);
  const matchRim = box.dividers.heightMode === 'tray';
  const dividers = (next: Partial<Box['dividers']>) => onChange(editBox(box, { ...box, dividers: { ...box.dividers, ...next } }));
  const setMatchRim = (on: boolean) => {
    if (on) onValidity('dividerHeight', false);
    dividers({ heightMode: on ? 'tray' : 'custom' });
  };
  return <div className="box-panel compartments-panel">
    <p className="section-description">Split the spaces on the plan and drag the walls between them. Each space shows its clear width × depth in millimetres.</p>
    <p className="compartments-count" data-testid="space-count"><strong>{count} {count === 1 ? 'space' : 'spaces'}</strong></p>
    {count > MAX_SPACES && <p className="field-hint" role="note">This design has {count} spaces. New layouts allow up to {MAX_SPACES}: you can move and remove walls, but not add more.</p>}
    {hasFront(box) && <p className="field-hint" role="note">With a name front, new walls run across the whole box.</p>}
    <div className="precision-stack">
      <div data-setting="dividerThickness">
        <PrecisionControl label="Divider thickness" value={box.dividers.thickness} min={0.6} max={100} step={0.01} unit="mm" info={BOX_HELP.dividerThickness}
          onEditStart={onEditStart} onEditEnd={onEditEnd} onChange={(thickness) => dividers({ thickness })} onValidity={(invalid) => onValidity('dividerThickness', invalid)} />
      </div>
    </div>
    {error && <p className="field-error compartments-error" role="alert">{error}</p>}
    <MoreSettings issues={invalidFields.has('dividerHeight') ? 1 : 0}>
      <label className="box-check has-info" data-setting="matchRim">
        <input type="checkbox" checked={matchRim} aria-describedby={`${id}-rim-info`} onChange={(event) => setMatchRim(event.target.checked)} />
        <span><strong><InfoTip id={`${id}-rim-info`} text={BOX_HELP.matchRim}>Match the rim</InfoTip></strong><small>{matchRim ? 'The walls inside are as tall as the lowest outside wall.' : 'The walls inside use the height below.'}</small></span>
      </label>
      {!matchRim && <div className="precision-stack" data-setting="dividerHeight">
        <PrecisionControl label="Divider height" value={box.dividers.height} min={0.6} max={500} step={0.1} unit="mm" info={BOX_HELP.dividerHeight}
          onEditStart={onEditStart} onEditEnd={onEditEnd} onChange={(height) => dividers({ height })} onValidity={(invalid) => onValidity('dividerHeight', invalid)} />
      </div>}
    </MoreSettings>
  </div>;
}
