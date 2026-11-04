import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { Minus, Plus } from 'lucide-react';
import { nudgeNumber, parseNumericDraft, snapSliderValue } from './precision';
import './PrecisionControl.css';
import { InfoTip } from './InfoTip';

interface PrecisionControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  integer?: boolean;
  unit?: string;
  onChange: (value: number) => void;
  onValidity: (invalid: boolean) => void;
  onEditStart?: () => void;
  onEditEnd?: () => void;
  /** Plain-language explanation shown when the label is hovered or the field has focus. */
  info?: string;
}

function NudgeButton({ direction, label, unit, step, disabled, onNudge, onEditStart, onEditEnd }: { direction: -1 | 1; label: string; unit: string; step: number; disabled: boolean; onNudge: (count: number) => void; onEditStart?: () => void; onEditEnd?: () => void }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(onNudge);
  latest.current = onNudge;
  const end = useRef(onEditEnd);
  end.current = onEditEnd;
  const stop = () => { if (timer.current !== null) { clearTimeout(timer.current); end.current?.(); } timer.current = null; };
  useEffect(() => {
    window.addEventListener('blur', stop);
    return () => { stop(); window.removeEventListener('blur', stop); };
  }, []);
  useEffect(() => { if (disabled) stop(); }, [disabled]);
  const Icon = direction === 1 ? Plus : Minus;
  const action = direction === 1 ? 'Increase' : 'Decrease';
  return <button type="button" className="precision-nudge" aria-label={`${action} ${label}`} title={`${action} by ${step} ${unit}. Hold to repeat. Shift: ${step * 10} ${unit}.`} disabled={disabled}
    onPointerDown={(event) => {
      if (event.button !== 0) return;
      stop();
      onEditStart?.();
      event.currentTarget.setPointerCapture(event.pointerId);
      const count = direction * (event.shiftKey ? 10 : 1);
      latest.current(count);
      const repeat = () => { latest.current(count); timer.current = setTimeout(repeat, 75); };
      timer.current = setTimeout(repeat, 320);
    }}
    onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onBlur={stop}
    onClick={(event) => { if (event.detail === 0) { onEditStart?.(); latest.current(direction * (event.shiftKey ? 10 : 1)); onEditEnd?.(); } }}><Icon size={14} aria-hidden="true" /></button>;
}

export function PrecisionControl({ label, value, min, max, step, integer = false, unit = 'mm', onChange, onValidity, onEditStart, onEditEnd, info }: PrecisionControlProps) {
  const id = useId();
  const [text, setText] = useState(String(value));
  const published = useRef(value);
  // Own edits retain their exact spelling (120., 120.00, 1e2). External edits
  // synchronize the control; new/load/import also remount via the editor reset.
  useEffect(() => {
    if (Object.is(value, published.current)) return;
    published.current = value;
    setText(String(value));
    onValidity(false);
  }, [value, onValidity]);

  const parsed = parseNumericDraft(text, min, max, integer);
  const invalid = parsed === null;
  const updateText = (next: string) => {
    onEditStart?.();
    setText(next);
    const number = parseNumericDraft(next, min, max, integer);
    onValidity(number === null);
    if (number !== null) { published.current = number; onChange(number); }
  };
  const publish = (number: number) => updateText(String(number));
  const rangeValue = Math.min(max, Math.max(min, value));
  const progress = (rangeValue - min) / (max - min) * 100;
  const nudge = (count: number) => publish(nudgeNumber(parsed ?? value, step, count, min, max));
  const describedBy = [info ? `${id}-info` : '', invalid ? `${id}-error` : `${id}-range`].filter(Boolean).join(' ');
  return (
    <div className={`precision-control ${invalid ? 'invalid' : ''} ${info ? 'has-info' : ''}`}>
      <div className="precision-heading">
        <label htmlFor={`${id}-input`} className="field-label">{info ? <InfoTip id={`${id}-info`} text={info}>{label}</InfoTip> : label}</label>
        <div className="precision-value">
          <NudgeButton direction={-1} label={label} unit={unit} step={step} disabled={!invalid && rangeValue <= min} onNudge={nudge} onEditStart={onEditStart} onEditEnd={onEditEnd} />
          <div className="number-input-wrap"><input id={`${id}-input`} aria-label={label} aria-invalid={invalid} aria-describedby={describedBy} inputMode={integer ? 'numeric' : 'decimal'} value={text}
            onChange={(event) => updateText(event.target.value)} onBlur={onEditEnd} onKeyDown={(event) => {
              if (event.key === 'Enter') onEditEnd?.();
              if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
              event.preventDefault();
              nudge((event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 10 : 1));
            }} /><span className="input-unit">{unit}</span></div>
          <NudgeButton direction={1} label={label} unit={unit} step={step} disabled={!invalid && rangeValue >= max} onNudge={nudge} onEditStart={onEditStart} onEditEnd={onEditEnd} />
        </div>
      </div>
      <input className="precision-slider" type="range" aria-label={`${label} slider`} min={min} max={max} step="any" value={rangeValue} aria-valuetext={`${value} ${unit}${invalid ? '. Numeric input needs attention.' : ''}`} aria-invalid={invalid} aria-describedby={describedBy}
        onPointerDown={(event) => { if (onEditStart) { event.currentTarget.setPointerCapture(event.pointerId); onEditStart(); } }} onPointerUp={onEditEnd} onPointerCancel={onEditEnd} onLostPointerCapture={onEditEnd} onBlur={onEditEnd} onKeyUp={onEditEnd}
        style={{ '--slider-progress': `${progress}%` } as CSSProperties}
        onChange={(event) => publish(snapSliderValue(Number(event.target.value), min, max, step))}
        onKeyDown={(event) => {
          if (['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp'].includes(event.key)) {
            event.preventDefault();
            nudge((['ArrowLeft', 'ArrowDown'].includes(event.key) ? -1 : 1) * (event.shiftKey ? 10 : 1));
          } else if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); publish(event.key === 'Home' ? min : max); }
          else if (event.key === 'PageUp' || event.key === 'PageDown') { event.preventDefault(); nudge(event.key === 'PageUp' ? 10 : -10); }
        }} />
      <div className="precision-range" id={`${id}-range`}><span>{min} {unit}</span><span>{max} {unit}</span></div>
      {invalid && <p className="field-error" id={`${id}-error`}>Enter {min}–{max}{integer ? ' whole' : ''} {unit}. Your unfinished value has been kept.</p>}
    </div>
  );
}
