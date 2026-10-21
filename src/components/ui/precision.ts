/** Input precision is independent of slider increments. Keep the user's text in the UI. */
export function parseNumericDraft(text: string, min: number, max: number, integer = false): number | null {
  const value = Number(text);
  return text.trim() !== '' && Number.isFinite(value) && value >= min && value <= max && (!integer || Number.isInteger(value)) ? value : null;
}

function decimal(value: number) {
  const [mantissa, exponent = '0'] = String(value).split('e');
  const fraction = mantissa.split('.')[1]?.length ?? 0;
  const scale = Math.max(0, fraction - Number(exponent));
  const coefficient = BigInt(mantissa.replace('.', '')) * 10n ** BigInt(Math.max(0, Number(exponent) - fraction));
  return { coefficient, scale };
}

/** Decimal arithmetic avoids binary stepping noise without rounding typed values. */
function addSteps(value: number, step: number, count: number): number {
  const a = decimal(value), b = decimal(step);
  const scale = Math.max(a.scale, b.scale);
  const sum = a.coefficient * 10n ** BigInt(scale - a.scale) + b.coefficient * BigInt(count) * 10n ** BigInt(scale - b.scale);
  const digits = (sum < 0n ? -sum : sum).toString().padStart(scale + 1, '0');
  return Number(`${sum < 0n ? '-' : ''}${scale ? `${digits.slice(0, -scale)}.${digits.slice(-scale)}` : digits}`);
}

export function nudgeNumber(value: number, step: number, count: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, addSteps(value, step, count)));
}

export function snapSliderValue(value: number, min: number, max: number, step: number): number {
  return Math.min(max, Math.max(min, addSteps(min, step, Math.round((value - min) / step))));
}
