import { describe, expect, it } from 'vitest';
import { nudgeNumber, parseNumericDraft, snapSliderValue } from '../src/components/ui/precision';

describe('precision input values', () => {
  it.each(['', ' ', '-', '.', '1e', '1e-', 'NaN', 'Infinity', '501', '9.999'])('leaves invalid or unfinished width drafts uncommitted: %j', (text) => {
    expect(parseNumericDraft(text, 10, 500)).toBeNull();
  });
  it('accepts exact decimals independently of slider step, and preserves supported notation', () => {
    expect(parseNumericDraft('123.456789012345', 10, 500)).toBe(123.456789012345);
    expect(parseNumericDraft('120.00', 10, 500)).toBe(120);
    expect(parseNumericDraft('120.', 10, 500)).toBe(120);
    expect(parseNumericDraft('1.2e2', 10, 500)).toBe(120);
    expect(parseNumericDraft('0', 0, 250)).toBe(0);
    expect(parseNumericDraft('500', 10, 500)).toBe(500);
  });
  it('keeps integer count controls distinct from millimetre controls', () => {
    expect(parseNumericDraft('7.5', 3, 12, true)).toBeNull();
    expect(parseNumericDraft('7', 3, 12, true)).toBe(7);
    expect(parseNumericDraft('7.5', 0.6, 100)).toBe(7.5);
  });
});

describe('practical decimal stepping and slider snapping', () => {
  it('avoids binary drift through repeated nudges', () => {
    let value = .6;
    for (let i = 0; i < 1000; i++) value = nudgeNumber(value, .01, 1, .6, 100);
    expect(value).toBe(10.6);
    for (let i = 0; i < 1000; i++) value = nudgeNumber(value, .01, -1, .6, 100);
    expect(value).toBe(.6);
    expect(nudgeNumber(.3, .1, -1, 0, 100)).toBe(.2);
  });
  it('retains extra typed precision during fine and coarse adjustment', () => {
    expect(nudgeNumber(123.456789, .1, 1, 10, 500)).toBe(123.556789);
    expect(nudgeNumber(2.456789, .01, 10, .6, 100)).toBe(2.556789);
    expect(nudgeNumber(1e-7, .1, 1, 0, 250)).toBe(.1000001);
  });
  it('respects the full supported endpoints', () => {
    expect(nudgeNumber(499.95, .1, 1, 10, 500)).toBe(500);
    expect(nudgeNumber(.605, .01, -1, .6, 100)).toBe(.6);
    expect(snapSliderValue(500, 10, 500, .1)).toBe(500);
    expect(snapSliderValue(100, .6, 100, .01)).toBe(100);
    expect(snapSliderValue(0, 0, 250, .1)).toBe(0);
  });
  it('snaps pointer movement to practical increments anchored at the minimum', () => {
    expect(snapSliderValue(123.4567, 10, 500, .1)).toBe(123.5);
    expect(snapSliderValue(2.4378, .6, 100, .01)).toBe(2.44);
    expect(snapSliderValue(7.4, 3, 12, 1)).toBe(7);
    expect(snapSliderValue(7.6, 3, 12, 1)).toBe(8);
  });
});
