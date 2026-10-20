import { useEffect, useId, useState } from 'react';
import type { BoxParameters } from './parameters';

interface NumberFieldProps {
  label: string;
  field: keyof BoxParameters;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  onChange: (field: keyof BoxParameters, value: number) => void;
  onValidity: (field: keyof BoxParameters, invalid: boolean) => void;
}

export function NumberField({ label, field, value, min = 0.1, max = 1000, step = 0.1, unit = 'mm', onChange, onValidity }: NumberFieldProps) {
  const errorId = useId();
  const [text, setText] = useState(String(value));
  const [invalid, setInvalid] = useState(false);
  useEffect(() => { setText(String(value)); }, [value]);
  const update = (next: string) => {
    setText(next);
    const number = Number(next);
    const valid = next.trim() !== '' && Number.isFinite(number) && number >= min && number <= max && (step !== 1 || Number.isInteger(number));
    setInvalid(!valid);
    onValidity(field, !valid);
    if (valid) onChange(field, number);
  };
  return <label className={`number-field ${invalid ? 'invalid' : ''}`}><span className="field-label">{label}</span><span className="number-input-wrap"><input aria-label={label} aria-invalid={invalid} aria-describedby={invalid ? errorId : undefined} title={`${min}–${max}${unit ? ` ${unit}` : ''}`} inputMode={step === 1 ? 'numeric' : 'decimal'} value={text} onChange={(event) => update(event.target.value)} onKeyDown={(event) => { if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); update(String(Math.min(max, Math.max(min, Math.round((value + (event.key === 'ArrowUp' ? step : -step)) * 1000) / 1000)))); } }} /><span className="input-unit">{unit}</span></span>{invalid && <span id={errorId} className="field-error">Use {min}–{max}{step === 1 ? ' whole numbers' : ''}</span>}</label>;
}
