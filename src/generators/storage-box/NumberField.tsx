import { PrecisionControl } from '../../components/ui/PrecisionControl';
import type { BoxParameters } from './parameters';
import { BOX_HELP } from './help';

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

/** Generator adapter: limits remain those already used by the storage box. */
export function NumberField({ label, field, value, min = 0.1, max = 1000, step = 0.1, unit = 'mm', onChange, onValidity }: NumberFieldProps) {
  const increment = ['wallThickness', 'floorThickness', 'labelDepth'].includes(field) ? 0.01 : step;
  return <PrecisionControl label={label} value={value} min={min} max={max} step={increment} integer={step === 1} unit={unit} info={BOX_HELP[field]}
    onChange={(number) => onChange(field, number)} onValidity={(invalid) => onValidity(field, invalid)} />;
}
