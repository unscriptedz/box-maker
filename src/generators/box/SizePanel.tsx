import { useId, type ReactNode } from 'react';
import { PrecisionControl } from '../../components/ui/PrecisionControl';
import { InfoTip } from '../../components/ui/InfoTip';
import { MoreSettings } from '../../components/ui/MoreSettings';
import { ShapeIcon } from '../storage-box/ShapeIcon';
import { Button } from '../../components/ui/Button';
import { fitWidth, matchHeight, shapeBlocker } from './front';
import { BOX_HELP } from './help';
import { boxResizeBounds, editBox, hasFront, hasLabel, MAX_BOX_SIZE, MIN_SIDE_HEIGHT, resizeBox, setBoxHeight, setShape, shiftBoxHeight, type Box, type BoxOutline, type BoxSide } from './model';
import { countSpaces } from './spaces';

export interface BoxPanelProps {
  box: Box;
  onChange: (box: Box) => void;
  onEditStart?: () => void;
  onEditEnd?: () => void;
  onValidity: (field: string, invalid: boolean) => void;
  invalidFields: ReadonlySet<string>;
}

const SIDES: readonly (readonly [BoxSide, string])[] = [['front', 'Front height'], ['back', 'Back height'], ['left', 'Left height'], ['right', 'Right height']];
const sideKey = (side: BoxSide) => `${side}Height` as const;
const SHAPES: readonly (readonly [BoxOutline, string])[] = [['rectangle', 'Square corners'], ['rounded', 'Rounded corners'], ['polygon', 'Polygon']];
const MORE_FIELDS = ['wallThickness', 'floorThickness', ...SIDES.map(([side]) => sideKey(side)), 'labelSize', 'labelDepth'];

/** Why the floor label cannot be added to this box, in the validation's words, or null. */
export function floorLabelBlocker(box: Box): string | null {
  if (countSpaces(box.spaces) > 1) return 'A floor label needs a box with one space. Remove the walls or clear the label.';
  if (hasFront(box)) return 'A floor label cannot be combined with a name front.';
  if (box.sideHeights) return 'A floor label cannot be combined with different wall heights.';
  return null;
}

function withSideHeight(box: Box, side: BoxSide, value: number): Box {
  const sideHeights = { ...box.sideHeights!, [side]: value };
  return { ...box, sideHeights, height: Math.max(...Object.values(sideHeights)) };
}

export function SizePanel({ box, onChange, onEditStart, onEditEnd, onValidity, invalidFields }: BoxPanelProps) {
  const id = useId().replace(/:/g, '');
  const edit = (next: Box) => onChange(editBox(box, next));
  // Width, depth and height edits already scale the walls and turn fitted front sizes into custom ones.
  const sized = new Set(['width', 'depth', 'height']);
  const outline = box.shape.outline;
  const number = (key: string, label: string, value: number, min: number, max: number, apply: (value: number) => Box, integer = false, info: string = BOX_HELP[key as keyof typeof BOX_HELP]): ReactNode =>
    <div data-setting={key}>
      <PrecisionControl label={label} value={value} min={min} max={max} step={integer ? 1 : key === 'wallThickness' || key === 'floorThickness' || key === 'labelDepth' ? 0.01 : 0.1} integer={integer} unit={integer ? 'sides' : 'mm'} info={info}
        onEditStart={onEditStart} onEditEnd={onEditEnd} onChange={(next) => sized.has(key) ? onChange(apply(next)) : edit(apply(next))} onValidity={(invalid) => onValidity(key, invalid)} />
    </div>;
  const chooseShape = (next: BoxOutline) => {
    if (next === outline) return;
    // The other shapes' fields are hidden: drop their unfinished entries.
    onValidity('cornerRadius', false);
    onValidity('polygonSides', false);
    if (next !== 'rectangle') for (const [side] of SIDES) onValidity(sideKey(side), false);
    edit(setShape(box, next));
  };
  const setDifferentHeights = (on: boolean) => {
    if (on) { edit({ ...box, sideHeights: { front: box.height, back: box.height, left: box.height, right: box.height } }); return; }
    for (const [side] of SIDES) onValidity(sideKey(side), false);
    const { sideHeights: _dropped, ...rest } = box;
    edit(rest);
  };
  const labelBlocker = floorLabelBlocker(box);
  // A label that is already there stays editable so it can be cleared.
  const labelDisabled = labelBlocker !== null && !hasLabel(box);
  const sideHeightsAvailable = (outline === 'rectangle' && !hasFront(box)) || Boolean(box.sideHeights);
  const moreIssues = MORE_FIELDS.filter((key) => invalidFields.has(key)).length;
  const raised = box.label.mode === 'raised';
  const front = hasFront(box) ? box.front : null;
  const topOf = front?.style === 'plaque' ? 'plate' : 'letters';

  return <div className="box-panel size-panel">
    <p className="section-description">Outside measurements of your box, in millimetres.</p>
    <div className="precision-stack">
      {number('width', 'Width', box.width, boxResizeBounds(box, 'width').min, MAX_BOX_SIZE, (width) => resizeBox(box, 'width', width))}
      {number('depth', 'Depth', box.depth, boxResizeBounds(box, 'depth').min, MAX_BOX_SIZE, (depth) => resizeBox(box, 'depth', depth))}
      {number('height', 'Height', box.height, MIN_SIDE_HEIGHT, MAX_BOX_SIZE, (height) => box.sideHeights ? editBox(box, shiftBoxHeight(box, height)) : setBoxHeight(box, height))}
    </div>
    {front && <div className="box-front-size">
      {front.lengthMode === 'fit' ? <p className="field-hint">The width follows the name.</p>
        : <p className="field-hint">The width is your own.<Button variant="ghost" onClick={() => { onValidity('width', false); onChange(fitWidth(box)); }}>Fit the name</Button></p>}
      {front.trayHeightMode === 'plate' ? <p className="field-hint">The height matches the {topOf}.</p>
        : <p className="field-hint">The height is your own.<Button variant="ghost" onClick={() => { onValidity('height', false); onChange(matchHeight(box)); }}>Match the {topOf}</Button></p>}
    </div>}
    <div className="box-choice has-info" data-setting="shape">
      <span className="field-label"><InfoTip id={`${id}-shape-info`} text={BOX_HELP.shape}>Shape</InfoTip></span>
      <div className="box-shape-options" role="radiogroup" aria-label="Shape" aria-describedby={`${id}-shape-info`}>
        {SHAPES.map(([value, text]) => <label key={value} className={outline === value ? 'selected' : shapeBlocker(box, value) ? 'unavailable' : ''}>
          <input type="radio" name={`${id}-shape`} checked={outline === value} disabled={outline !== value && shapeBlocker(box, value) !== null} onChange={() => chooseShape(value)} />
          <ShapeIcon shape={value} /><span>{text}</span>
        </label>)}
      </div>
      {SHAPES.map(([value]) => outline !== value && shapeBlocker(box, value)).filter(Boolean).map((note) => <p key={note as string} className="field-hint" role="note">{note}</p>)}
    </div>
    {outline === 'rounded' && <div className="precision-stack">{number('cornerRadius', 'Corner radius', box.shape.cornerRadius, 0, 250, (cornerRadius) => ({ ...box, shape: { ...box.shape, cornerRadius } }))}</div>}
    {outline === 'polygon' && <div className="precision-stack">{number('polygonSides', 'Number of sides', box.shape.polygonSides, 3, 12, (polygonSides) => ({ ...box, shape: { ...box.shape, polygonSides } }), true)}</div>}

    <MoreSettings issues={moreIssues}>
      <div className="precision-stack">
        {number('wallThickness', 'Wall thickness', box.wallThickness, 0.6, 100, (wallThickness) => ({ ...box, wallThickness }))}
        {number('floorThickness', 'Floor thickness', box.floorThickness, 0.6, 100, (floorThickness) => ({ ...box, floorThickness }))}
      </div>
      {sideHeightsAvailable && <label className="box-check has-info" data-setting="sideHeights">
        <input type="checkbox" checked={Boolean(box.sideHeights)} aria-describedby={`${id}-sides-info`} onChange={(event) => setDifferentHeights(event.target.checked)} />
        <span><strong><InfoTip id={`${id}-sides-info`} text={BOX_HELP.sideHeights}>Different wall heights</InfoTip></strong><small>{box.sideHeights ? 'Each wall uses its own height below.' : 'Every wall uses the height above.'}</small></span>
      </label>}
      {box.sideHeights && <div className="precision-stack">
        {SIDES.map(([side, label]) => <div key={side} className="box-side-height">{number(sideKey(side), label, box.sideHeights![side], 5, 500, (value) => withSideHeight(box, side, value))}</div>)}
      </div>}
      <fieldset className="box-floor-label" disabled={labelDisabled} aria-describedby={labelDisabled ? `${id}-label-blocked` : undefined}>
        <legend className="field-label">Floor label</legend>
        {labelDisabled && <p className="field-hint" id={`${id}-label-blocked`} role="note">{labelBlocker}</p>}
        <label className="text-field has-info" data-setting="label">
          <span className="field-label"><InfoTip id={`${id}-label-info`} text={BOX_HELP.label}>Floor label</InfoTip> <span>optional</span></span>
          <input aria-label="Floor label" aria-describedby={`${id}-label-info`} maxLength={64} placeholder="e.g. THE LITTLE THINGS" value={box.label.text} onChange={(event) => edit({ ...box, label: { ...box.label, text: event.target.value } })} />
          <span className="text-counter">{box.label.text.length}/64</span>
        </label>
        <div className="box-choice has-info" data-setting="labelMode">
          <span className="field-label"><InfoTip id={`${id}-mode-info`} text={BOX_HELP.labelMode}>Label style</InfoTip></span>
          <div className="box-radio-row" role="radiogroup" aria-label="Label style" aria-describedby={`${id}-mode-info`}>
            {(['raised', 'engraved'] as const).map((mode) => <label key={mode}><input type="radio" name={`${id}-mode`} checked={box.label.mode === mode} onChange={() => edit({ ...box, label: { ...box.label, mode } })} />{mode === 'raised' ? 'Raised' : 'Engraved'}</label>)}
          </div>
        </div>
        <div className="precision-stack">
          {number('labelSize', 'Text size', box.label.size, 2, 60, (size) => ({ ...box, label: { ...box.label, size } }))}
          {number('labelDepth', raised ? 'Raise height' : 'Engrave depth', box.label.depth, 0.2, 10, (depth) => ({ ...box, label: { ...box.label, depth } }))}
        </div>
      </fieldset>
    </MoreSettings>
  </div>;
}
