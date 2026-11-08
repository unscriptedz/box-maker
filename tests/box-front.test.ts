import { describe, expect, it } from 'vitest';
import { editFront, fitWidth, FRONT_DEFAULTS, frontChoices, matchHeight, setFrontStyle, shapeBlocker } from '../src/generators/box/front';
import { DEFAULT_BOX } from '../src/generators/box/parameters';
import { boxStudioModule } from '../src/generators/box/studio';
import { boxInner, boxSize, hasFront, resizeBox, setBoxHeight, setShape, type Box } from '../src/generators/box/model';
import { planWalls, spacesToGrid } from '../src/generators/box/spaces';
import { trayHeight, trayLength } from '../src/generators/name-organiser/layout';
import { toNameOrganiserParameters } from '../src/generators/box/convert';

describe('Front step', () => {
  it('adds a plaque with the name organiser defaults and fits the box to the name', () => {
    const box = setFrontStyle(DEFAULT_BOX, 'plaque');
    expect(box.front).toEqual({ ...FRONT_DEFAULTS, style: 'plaque' });
    expect(box.width).toBeCloseTo(trayLength(toNameOrganiserParameters(box)), 9);
  });
  it('keeps the walls in proportion when the name changes the width', () => {
    const before = setFrontStyle(DEFAULT_BOX, 'plaque');
    const after = editFront(before, { name: 'MELANIE' });
    expect(boxSize(after).width).toBeGreaterThan(boxSize(before).width);
    const share = (box: typeof before) => planWalls(box.spaces, boxInner(box)).filter(({ axis }) => axis === 'x').map(({ position }) => position / boxInner(box).width);
    expect(share(after)).toEqual(share(before).map((value) => expect.closeTo(value, 9)));
    expect(spacesToGrid(after.spaces, boxInner(after))).not.toBeNull();
  });
  it('explains why a front is unavailable', () => {
    expect(frontChoices(setShape(DEFAULT_BOX, 'rounded')).block).toBe('Block letters need square corners. Change the shape in Size.');
    expect(frontChoices(setShape(DEFAULT_BOX, 'polygon')).plaque).toBe('Polygon boxes have no name front.');
    expect(frontChoices(DEFAULT_BOX)).toEqual({ none: null, block: null, plaque: null });
  });
  it('removes the front and keeps the current size', () => {
    const plaque = setFrontStyle(DEFAULT_BOX, 'plaque');
    const none = setFrontStyle(plaque, 'none');
    expect(none.front).toEqual({ style: 'none' });
    expect(none.width).toBe(plaque.width);
  });
});

describe('Front choices', () => {
  const both = (box: Box) => { const { block, plaque } = frontChoices(box); expect(block).toBe(plaque); return block; };
  it('rounded boxes can still have a plaque', () => {
    expect(frontChoices(setShape(DEFAULT_BOX, 'rounded'))).toEqual({ none: null, block: 'Block letters need square corners. Change the shape in Size.', plaque: null });
  });
  it('a box with block letters cannot change to rounded corners, and says why', () => {
    const block = setFrontStyle(DEFAULT_BOX, 'block');
    expect(shapeBlocker(block, 'rounded')).toBe('Block letters need square corners. Choose a plaque or no front in Front.');
    expect(shapeBlocker(block, 'rectangle')).toBeNull();
    expect(shapeBlocker(block, 'polygon')).toBeNull();
    expect(shapeBlocker(setFrontStyle(DEFAULT_BOX, 'plaque'), 'rounded')).toBeNull();
    expect(shapeBlocker(DEFAULT_BOX, 'rounded')).toBeNull();
  });
  it('needs walls that run the whole width or depth', () => {
    // One wall across the left space only: not a grid.
    const box: Box = { ...DEFAULT_BOX, spaces: { kind: 'split', axis: 'x', at: 60, first: { kind: 'split', axis: 'y', at: 40, first: { kind: 'space' }, second: { kind: 'space' } }, second: { kind: 'space' } } };
    expect(spacesToGrid(box.spaces, boxInner(box))).toBeNull();
    expect(both(box)).toBe('A name front needs walls that run the whole width or depth of the box. Remove the short walls in Compartments first.');
  });
  it('cannot be combined with different wall heights or a floor label', () => {
    expect(both({ ...DEFAULT_BOX, sideHeights: { front: 20, back: 35, left: 35, right: 35 } })).toBe('Different wall heights cannot be combined with a name front.');
    expect(both({ ...DEFAULT_BOX, label: { ...DEFAULT_BOX.label, text: 'PENS' } })).toBe('A floor label cannot be combined with a name front.');
    expect(frontChoices(setShape(DEFAULT_BOX, 'polygon')).none).toBeNull();
  });
});

describe('Front styles', () => {
  const front = (box: Box) => { if (!hasFront(box)) throw new Error('no front'); return box.front; };
  it('new fronts sink the plate into the box', () => {
    expect(FRONT_DEFAULTS.plateInset).toBe(true);
    expect(FRONT_DEFAULTS).toMatchObject({ name: 'CHLOE', spacingMode: 'join', plateThickness: 6, letterRelief: 4, plateBorder: 5, lengthMode: 'fit', trayHeightMode: 'plate', pocketDepth: 0 });
  });
  it('switching style keeps the name and settings', () => {
    const plaque = editFront(setFrontStyle(DEFAULT_BOX, 'plaque'), { name: 'SAM', letterHeight: 30 });
    const block = setFrontStyle(plaque, 'block');
    expect(front(block)).toEqual({ ...front(plaque), style: 'block' });
  });
  it('restores a remembered front after it was removed', () => {
    const plaque = editFront(setFrontStyle(DEFAULT_BOX, 'plaque'), { name: 'MELANIE' });
    const none = setFrontStyle(plaque, 'none');
    const back = setFrontStyle(none, 'plaque', front(plaque));
    expect(back.front).toEqual(plaque.front);
    expect(back.width).toBeCloseTo(plaque.width, 9);
  });
  it('a typed width or height becomes custom, and Fit the name / Match the letters switch back', () => {
    const plaque = setFrontStyle(DEFAULT_BOX, 'plaque');
    const typed = setBoxHeight(resizeBox(plaque, 'width', 300), 70);
    expect(front(typed)).toMatchObject({ lengthMode: 'custom', trayHeightMode: 'custom' });
    expect([typed.width, typed.height]).toEqual([300, 70]);
    const fitted = matchHeight(fitWidth(typed));
    expect(front(fitted)).toMatchObject({ lengthMode: 'fit', trayHeightMode: 'plate' });
    const p = toNameOrganiserParameters(fitted);
    expect(fitted.width).toBeCloseTo(trayLength(p), 9);
    expect(fitted.height).toBeCloseTo(trayHeight(p), 9);
    expect(fitted.width).toBeCloseTo(plaque.width, 9);
  });
});

describe('Front field errors', () => {
  it('points to the step that holds the unfinished entries', () => {
    const message = (...fields: string[]) => boxStudioModule.formatFieldError(new Set(fields));
    expect(message('letterHeight', 'plateThickness')).toBe('Finish the highlighted settings on the Front step. All sizes are in millimetres.');
    expect(message('width', 'letterHeight')).toBe('Finish the highlighted settings on the Size and Front steps. All sizes are in millimetres.');
    expect(message('width', 'dividerThickness', 'letterHeight')).toBe('Finish the highlighted settings on the Size, Compartments and Front steps. All sizes are in millimetres.');
    expect(message('wallThickness')).toBe('Finish the highlighted settings on the Size step, including under More settings. All sizes are in millimetres.');
  });
});
