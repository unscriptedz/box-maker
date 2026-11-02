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

/** Apply pointer travel to a stored measurement in whole `step` increments,
 * keeping the stored value's exact decimals (43.7 + 1.1 is 44.8, not 44.800000000000004). */
export function snapTravel(value: number, travel: number, step = 0.1): number {
  return addSteps(value, step, Math.round(travel / step));
}

/** Exact decimal sum for limits built from stored measurements. */
export function sumDecimal(...values: number[]): number {
  return values.reduce((total, value) => addSteps(total, value, 1));
}

export function snapSliderValue(value: number, min: number, max: number, step: number): number {
  return Math.min(max, Math.max(min, addSteps(min, step, Math.round((value - min) / step))));
}
