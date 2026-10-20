/** Require an exact plain schema without invoking property accessors. */
export function plainRecord(value: unknown, path: string, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${path} must be an object.`);
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) throw new Error(`${path} must be a plain object.`);
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string' || !keys.includes(key)) throw new Error(`${path} contains an unsupported field: ${String(key)}.`);
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !('value' in descriptor)) throw new Error(`${path}.${key} must be a data field.`);
  }
  for (const key of keys) if (!Object.hasOwn(value, key)) throw new Error(`${path}.${key} is required.`);
  return value as Record<string, unknown>;
}

export function singleLineText(value: unknown, path: string, maximum: number, required: boolean): string {
  if (typeof value !== 'string') throw new Error(`${path} must be a string.`);
  if (value.length > maximum || (required && !value.trim())) throw new Error(`${path} must be ${required ? 'nonblank and ' : ''}at most ${maximum} characters.`);
  if (/[\u0000-\u001f\u007f\u2028\u2029]/u.test(value)) throw new Error(`${path} must be a single line without control characters.`);
  return value;
}

export function finiteNumber(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${path} must be a finite number.`);
  return value;
}

export function enumChoice<const T extends readonly string[]>(value: unknown, path: string, choices: T): T[number] {
  if (typeof value !== 'string' || !choices.includes(value)) throw new Error(`${path} must be one of: ${choices.join(', ')}.`);
  return value;
}
