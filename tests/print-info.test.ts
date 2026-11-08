import { describe, expect, it } from 'vitest';
import { BOX_STEPS } from '../src/generators/box/steps';
import { BED_PRESETS, bedFit, DEFAULT_BED, filamentGrams, loadPrinter, savePrinter } from '../src/studio/print-info';

const mini = BED_PRESETS.find(({ id }) => id === 'a1-mini')!;
describe('print information', () => {
  it('fits a part that fits either way round', () => {
    expect(bedFit([170, 120, 50], mini)).toEqual({ fits: true, message: 'Fits the Bambu Lab A1 mini bed.' });
    expect(bedFit([120, 175, 50], mini).fits).toBe(true);
  });
  it('says how much room a part that is too big needs', () => {
    expect(bedFit([190, 120, 50], mini)).toEqual({ fits: false, message: 'Too big for the Bambu Lab A1 mini bed: needs 190 × 120 mm, the bed is 180 × 180 mm.' });
    expect(bedFit([100, 100, 200], mini).message).toBe('Too tall for the Bambu Lab A1 mini: 200 mm, the printer allows 180 mm.');
  });
  it('estimates grams of PLA from the solid volume', () => {
    expect(filamentGrams(72804.096)).toBe(90);
    expect(filamentGrams(1000, 1)).toBe(1);
  });
  it('falls back to the P1S bed when storage is unavailable and never throws on save', () => {
    expect(loadPrinter()).toBe(DEFAULT_BED);
    expect(() => savePrinter('a1-mini')).not.toThrow();
  });
  it('keeps Download as the last, exporting step', () => {
    expect(BOX_STEPS.at(-1)).toMatchObject({ id: 'download', exports: true });
  });
});
