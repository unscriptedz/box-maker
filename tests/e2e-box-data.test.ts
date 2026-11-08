import { describe, expect, it } from 'vitest';
import { BOX_KEYS as E2E_BOX_KEYS, OLD_KEYS as E2E_OLD_KEYS, PLAIN_BOX } from '../e2e/box-data';
import { BOX_KEYS, OLD_KEYS } from '../src/generators/box/library';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { parseBoxParameters } from '../src/generators/box/schema';

describe('the values the browser tests hard-code', () => {
  it('use the box maker storage keys and every old key', () => {
    expect(E2E_BOX_KEYS).toEqual(BOX_KEYS);
    expect(E2E_OLD_KEYS).toEqual(OLD_KEYS);
  });
  it('seed a valid box: the default without its walls', () => {
    expect(parseBoxParameters(PLAIN_BOX)).toEqual(PLAIN_BOX);
    expect(PLAIN_BOX).toEqual({ ...DEFAULT_BOX, spaces: { kind: 'space' } });
  });
});
