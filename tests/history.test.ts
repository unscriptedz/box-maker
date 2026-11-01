import { describe, expect, it } from 'vitest';
import { canUndo, createHistory, historyReducer } from '../src/studio/history';

describe('parameter edit history', () => {
  it('cancels a gesture without losing the redo branch', () => {
    let h = createHistory(1);
    h = historyReducer(h, { type: 'change', value: 2, record: true });
    h = historyReducer(h, { type: 'undo' });
    h = historyReducer(h, { type: 'begin' });
    h = historyReducer(h, { type: 'change', value: 3, record: true });
    h = historyReducer(h, { type: 'cancel' });
    expect(h.present).toBe(1);
    expect(h.future).toEqual([2]);
    h = historyReducer(h, { type: 'redo' });
    expect(h.present).toBe(2);
  });
  it('groups a complete edit, undoes it once, and redoes it exactly', () => {
    let history = createHistory({ value: 120 });
    history = historyReducer(history, { type: 'begin' });
    for (const value of [1, 12, 123, 123.456789]) history = historyReducer(history, { type: 'change', value: { value }, record: true });
    expect(canUndo(history)).toBe(true);
    history = historyReducer(history, { type: 'end' });
    expect(history.past).toHaveLength(1);
    history = historyReducer(history, { type: 'undo' });
    expect(history.present.value).toBe(120);
    history = historyReducer(history, { type: 'redo' });
    expect(history.present.value).toBe(123.456789);
  });

  it('finishes pending edits before undo and clears redo when editing a new branch', () => {
    let h = createHistory(1);
    h = historyReducer(h, { type: 'begin' });
    h = historyReducer(h, { type: 'change', value: 2, record: true });
    h = historyReducer(h, { type: 'undo' });
    expect(h.present).toBe(1);
    expect(h.future).toEqual([2]);
    h = historyReducer(h, { type: 'change', value: 3, record: true });
    expect(h.future).toEqual([]);
    h = historyReducer(h, { type: 'redo' });
    expect(h.present).toBe(3);
  });

  it('ignores unchanged values and clears history on document reset', () => {
    let h = createHistory({ layout: { rows: 1 } });
    h = historyReducer(h, { type: 'begin' });
    h = historyReducer(h, { type: 'change', value: { layout: { rows: 1 } }, record: true });
    h = historyReducer(h, { type: 'end' });
    expect(canUndo(h)).toBe(false);
    h = historyReducer(h, { type: 'change', value: { layout: { rows: 2 } }, record: true });
    h = historyReducer(h, { type: 'reset', value: { layout: { rows: 4 } } });
    expect(h).toEqual(createHistory({ layout: { rows: 4 } }));
  });

  it('bounds history memory and retains nested immutable snapshots', () => {
    let h = createHistory({ layout: { rows: 0 } });
    for (let rows = 1; rows <= 150; rows++) h = historyReducer(h, { type: 'change', value: { layout: { rows } }, record: true });
    expect(h.past).toHaveLength(100);
    expect(h.past[0].layout.rows).toBe(50);
    for (let i = 0; i < 100; i++) h = historyReducer(h, { type: 'undo' });
    expect(h.present.layout.rows).toBe(50);
    for (let i = 0; i < 100; i++) h = historyReducer(h, { type: 'redo' });
    expect(h.present.layout.rows).toBe(150);
  });
});
