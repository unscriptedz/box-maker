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

/** An exact fraction of decimal measurements, for derived values such as equal spacing. */
export interface Exact { n: bigint; d: bigint }

export function exact(value: number): Exact {
  const { coefficient, scale } = decimal(value);
  return { n: coefficient, d: 10n ** BigInt(scale) };
}
export const plus = (a: Exact, b: Exact): Exact => ({ n: a.n * b.d + b.n * a.d, d: a.d * b.d });
export const minus = (a: Exact, b: Exact): Exact => ({ n: a.n * b.d - b.n * a.d, d: a.d * b.d });
export const times = (a: Exact, b: Exact): Exact => ({ n: a.n * b.n, d: a.d * b.d });
export const over = (a: Exact, b: Exact): Exact => ({ n: b.n < 0n ? -a.n * b.d : a.n * b.d, d: b.n < 0n ? -a.d * b.n : a.d * b.n });

/** A terminating fraction becomes its exact decimal (58.1, not 58.099999999999994);
 * a repeating one (100 / 3) becomes the correctly rounded double, never a shortened value. */
export function exactToNumber({ n, d }: Exact): number {
  if (!d) return NaN;
  let twos = 0, fives = 0, rest = d / gcd(n < 0n ? -n : n, d);
  while (rest % 2n === 0n) { rest /= 2n; twos++; }
  while (rest % 5n === 0n) { rest /= 5n; fives++; }
  // 60 fractional digits exceed double precision for any millimetre measurement.
  const places = rest === 1n ? Math.max(twos, fives) : 60;
  const scaled = n * 10n ** BigInt(places) / d;
  const digits = (scaled < 0n ? -scaled : scaled).toString().padStart(places + 1, '0');
  return Number(`${scaled < 0n ? '-' : ''}${places ? `${digits.slice(0, -places)}.${digits.slice(-places)}` : digits}`);
}

function gcd(a: bigint, b: bigint): bigint {
  while (b) [a, b] = [b, a % b];
  return a || 1n;
}

export function snapSliderValue(value: number, min: number, max: number, step: number): number {
  return Math.min(max, Math.max(min, addSteps(min, step, Math.round((value - min) / step))));
}
