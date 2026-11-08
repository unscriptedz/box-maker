import { describe, expect, it } from 'vitest';
import { BOX_STEPS } from '../src/generators/box/steps';
import { nextStep, previousStep } from '../src/studio/steps';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import type { StudioStep } from '../src/studio/types';
import { describeBox, formatBoxError } from '../src/generators/box/studio';
import { validateBox } from '../src/generators/box/generate';
import { setShape } from '../src/generators/box/model';
import { LEAF } from '../src/generators/box/spaces';

describe('box steps', () => {
  it('starts at Size and ends at Download', () => {
    // Later tasks insert steps between these two.
    expect(BOX_STEPS[0].label).toBe('Size');
    expect(BOX_STEPS.at(-1)!.label).toBe('Download');
    expect(BOX_STEPS.filter(({ exports }) => exports).map(({ id }) => id)).toEqual(['download']);
  });
  it('moves forward and back through available steps in BOX_STEPS order', () => {
    const ids = BOX_STEPS.map(({ id }) => id);
    ids.forEach((id, index) => {
      expect(nextStep(BOX_STEPS, DEFAULT_BOX, id)).toBe(ids[index + 1] ?? null);
      expect(previousStep(BOX_STEPS, DEFAULT_BOX, id)).toBe(ids[index - 1] ?? null);
    });
  });
  it('skips steps that are unavailable for these parameters', () => {
    const steps: StudioStep<{ skip: boolean }>[] = [
      { id: 'a', label: 'A', view: 'model' },
      { id: 'b', label: 'B', view: 'plan', unavailable: (p) => p.skip ? 'Not for this one.' : null },
      { id: 'c', label: 'C', view: 'model', exports: true },
    ];
    expect(nextStep(steps, { skip: true }, 'a')).toBe('c');
    expect(previousStep(steps, { skip: true }, 'c')).toBe('a');
    expect(nextStep(steps, { skip: false }, 'a')).toBe('b');
    expect(nextStep(steps, { skip: false }, 'missing')).toBeNull();
  });
});
describe('box studio wording', () => {
  it('names designs by kind in My designs', () => {
    expect(describeBox(DEFAULT_BOX)).toBe('Box · 6 spaces');
    expect(describeBox({ ...DEFAULT_BOX, spaces: LEAF })).toBe('Box · 1 space');
    expect(describeBox(setShape(DEFAULT_BOX, 'polygon'))).toBe('Polygon box');
  });
  it('shows tray size limits with the box’s own Width and Depth labels', () => {
    const box = { ...DEFAULT_BOX, width: 600, depth: 700 };
    const message = validateBox(box).join(' ');
    expect(message).toContain('Length must be between 10 and 500 mm.');
    expect(formatBoxError(message, box)).toBe('Width must be between 10 and 500 mm. Depth must be between 10 and 500 mm.');
  });
  it('keeps Storage Box wording, which already uses Width and Depth', () => {
    const box = { ...setShape(DEFAULT_BOX, 'polygon'), depth: 700 };
    const message = validateBox(box).join(' ');
    expect(formatBoxError(message, box)).toBe(message);
    expect(message).toContain('Depth must be between 10 and 500 mm.');
  });
});
