import { useId, useRef, useState } from 'react';
import { PrecisionControl } from '../../components/ui/PrecisionControl';
import { InfoTip } from '../../components/ui/InfoTip';
import { MoreSettings } from '../../components/ui/MoreSettings';
import { FONT_IDS, FONT_LABELS, isFontId } from '../../fonts';
import { NAME_HELP } from '../name-organiser/help';
import { NAME_MAX_LENGTH, NAME_RANGES } from '../name-organiser/layout';
import { editFront, FRONT_FIELDS, frontChoices, setFrontStyle, type FrontField } from './front';
import { hasFront, type FrontStyle, type NameFront } from './model';
import type { BoxPanelProps } from './SizePanel';

const CHOICES: readonly (readonly ['none' | FrontStyle, string])[] = [['none', 'None'], ['block', 'Block letters'], ['plaque', 'Plaque']];
const VISIBLE: readonly FrontField[] = ['letterHeight'];

/** Fields the new choice hides: their unfinished entries are dropped. */
function hiddenBy(front: NameFront | null, style: 'none' | FrontStyle): readonly FrontField[] {
  if (style === 'none' || !front) return FRONT_FIELDS;
  // The clearance stays for a sunk plate and for block pockets.
  return style === 'plaque'
    ? ['letterDepth', 'letterOverlap', 'pocketDepth', ...(front.plateInset ? [] : ['pocketClearance' as const])]
    : ['plateBorder', 'plateThickness', 'letterRelief', 'plateEdgeRadius', ...(front.pocketDepth > 0 ? [] : ['pocketClearance' as const])];
}

export function FrontPanel({ box, onChange, onEditStart, onEditEnd, onValidity, invalidFields }: BoxPanelProps) {
  const id = useId().replace(/:/g, '');
  // The last front, so None → Plaque brings it back within this session.
  const remembered = useRef<NameFront | undefined>(undefined);
  const front = hasFront(box) ? box.front : null;
  // Block fronts are flat unless the design already has pockets; once shown, the pocket fields stay while it is edited.
  const [pocketsShown, setPocketsShown] = useState(false);
  if (front?.style === 'block' && front.pocketDepth > 0 && !pocketsShown) setPocketsShown(true);
  const choices = frontChoices(box);
  const reasons = [...new Set(Object.values(choices).filter((reason): reason is string => reason !== null))];

  const choose = (style: 'none' | FrontStyle) => {
    if (style === box.front.style) return;
    for (const key of hiddenBy(front, style)) onValidity(key, false);
    if (front) remembered.current = front;
    onChange(setFrontStyle(box, style, remembered.current));
  };
  const edit = (patch: Partial<NameFront>) => onChange(editFront(box, patch));

  if (!front) return <div className="box-panel front-panel">
    <p className="section-description">Put a name on the front of the box: block letters or a plaque.</p>
    <FrontChoice id={id} value="none" choices={choices} reasons={reasons} onChoose={choose} />
  </div>;

  const plaque = front.style === 'plaque';
  const joined = !plaque && front.spacingMode === 'join';
  const number = (key: FrontField, label: string, info: string = NAME_HELP[key]) => {
    const [, min, max] = NAME_RANGES[key];
    return <div data-setting={key}>
      <PrecisionControl label={label} value={front[key]} min={min} max={max} step={key === 'pocketClearance' ? 0.01 : 0.1} unit="mm" info={info}
        onEditStart={onEditStart} onEditEnd={onEditEnd}
        onChange={(value) => {
          // No pockets hides the clearance; drop its unfinished entry.
          if (key === 'pocketDepth' && value === 0) onValidity('pocketClearance', false);
          edit({ [key]: value });
        }}
        onValidity={(invalid) => onValidity(key, invalid)} />
    </div>;
  };
  const check = (key: string, checked: boolean, label: string, info: string, detail: string, onToggle: (checked: boolean) => void) =>
    <label className="box-check has-info" data-setting={key}>
      <input type="checkbox" checked={checked} aria-describedby={`${id}-${key}-info`} onChange={(event) => onToggle(event.target.checked)} />
      <span><strong><InfoTip id={`${id}-${key}-info`} text={info}>{label}</InfoTip></strong><small>{detail}</small></span>
    </label>;
  const moreIssues = FRONT_FIELDS.filter((key) => !VISIBLE.includes(key) && invalidFields.has(key)).length;

  return <div className="box-panel front-panel">
    <p className="section-description">{plaque ? 'Raised letters on a plate at the front of the box.' : 'The letters themselves make the front of the box.'}</p>
    <FrontChoice id={id} value={front.style} choices={choices} reasons={reasons} onChoose={choose} />
    <label className="text-field has-info" data-setting="name">
      <span className="field-label"><InfoTip id={`${id}-name-info`} text={NAME_HELP.name}>Name</InfoTip></span>
      <input aria-label="Name" aria-describedby={`${id}-name-info`} maxLength={NAME_MAX_LENGTH} placeholder="e.g. CHLOE" value={front.name} onChange={(event) => edit({ name: event.target.value.toUpperCase() })} />
      <span className="text-counter">{front.name.length}/{NAME_MAX_LENGTH}</span>
    </label>
    <label className="text-field has-info" data-setting="font">
      <span className="field-label"><InfoTip id={`${id}-font-info`} text={NAME_HELP.font}>Font</InfoTip></span>
      <select aria-label="Font" aria-describedby={`${id}-font-info`} className="font-select" value={front.font} onChange={(event) => { if (isFontId(event.target.value)) edit({ font: event.target.value }); }}>
        {FONT_IDS.map((font) => <option key={font} value={font}>{FONT_LABELS[font]}</option>)}
      </select>
    </label>
    <div className="precision-stack">{number('letterHeight', 'Letter size')}</div>

    <MoreSettings issues={moreIssues}>
      {plaque ? <>
        <div className="box-choice has-info" data-setting="plateOutline">
          <span className="field-label"><InfoTip id={`${id}-outline-info`} text={NAME_HELP.plateOutline}>Plate outline</InfoTip></span>
          <div className="box-radio-row" role="radiogroup" aria-label="Plate outline" aria-describedby={`${id}-outline-info`}>
            {([['follow', 'Follow the letters'], ['rounded', 'Rounded rectangle']] as const).map(([outline, text]) =>
              <label key={outline}><input type="radio" name={`${id}-outline`} checked={front.plateOutline === outline} onChange={() => edit({ plateOutline: outline })} />{text}</label>)}
          </div>
        </div>
        {check('plateInset', front.plateInset, 'Sink the plate into the box', NAME_HELP.plateInset, 'The box wraps the plate’s sides and bottom so it sits flush.', (plateInset) => {
          // A plate glued on the face hides the clearance; drop its unfinished entry.
          if (!plateInset) onValidity('pocketClearance', false);
          edit({ plateInset });
        })}
        <div className="precision-stack">
          {front.plateInset && number('pocketClearance', 'Pocket clearance', NAME_HELP.plateClearance)}
          {number('plateThickness', 'Plate thickness')}
          {number('letterRelief', 'Letter relief')}
          {number('plateBorder', 'Plate border')}
          {number('plateEdgeRadius', 'Plate edge rounding')}
          {number('letterSpacing', 'Letter spacing')}
          {number('letterLift', 'Letter lift')}
          {number('endMargin', 'End margin')}
        </div>
      </> : <>
        {check('spacingMode', joined, 'Join letters', NAME_HELP.spacingMode, joined ? 'Letters in each word overlap into one piece.' : 'Use the letter spacing below.', (join) => {
          onValidity('letterSpacing', false);
          onValidity('letterOverlap', false);
          edit({ spacingMode: join ? 'join' : 'custom' });
        })}
        <div className="precision-stack">
          {joined && number('letterOverlap', 'Letter overlap')}
          {joined ? number('letterSpacing', 'Word gap', NAME_HELP.wordGap) : number('letterSpacing', 'Letter spacing')}
          {number('letterDepth', 'Letter depth')}
          {number('letterLift', 'Letter lift')}
          {pocketsShown && number('pocketDepth', 'Pocket depth')}
          {pocketsShown && front.pocketDepth > 0 && number('pocketClearance', 'Pocket clearance')}
          {number('endMargin', 'End margin')}
        </div>
      </>}
    </MoreSettings>
  </div>;
}

function FrontChoice({ id, value, choices, reasons, onChoose }: { id: string; value: 'none' | FrontStyle; choices: Record<'none' | FrontStyle, string | null>; reasons: readonly string[]; onChoose: (style: 'none' | FrontStyle) => void }) {
  return <div className="box-choice has-info" data-setting="front">
    <span className="field-label"><InfoTip id={`${id}-front-info`} text={NAME_HELP.frontStyle}>Front</InfoTip></span>
    <div className="box-radio-row" role="radiogroup" aria-label="Front" aria-describedby={`${id}-front-info`}>
      {CHOICES.map(([style, text]) => <label key={style} className={choices[style] ? 'unavailable' : undefined}>
        <input type="radio" name={`${id}-front`} checked={value === style} disabled={choices[style] !== null} onChange={() => onChoose(style)} />{text}
      </label>)}
    </div>
    {reasons.map((reason) => <p key={reason} className="field-hint" role="note">{reason}</p>)}
  </div>;
}
