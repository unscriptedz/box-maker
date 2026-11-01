/** Immutable parameter history. Derived meshes, camera and saved-library writes
 * never enter history. A field edit/slider gesture is one transaction.
 */
export interface ParameterHistory<P> {
  present: P;
  past: P[];
  future: P[];
  transaction: { before: P; future: P[] } | null;
}

export type HistoryAction<P> =
  | { type: 'change'; value: P; record: boolean }
  | { type: 'reset'; value: P }
  | { type: 'begin' | 'end' | 'cancel' | 'undo' | 'redo' };

const same = <P>(a: P, b: P) => JSON.stringify(a) === JSON.stringify(b);
const append = <P>(values: P[], value: P) => [...values.slice(-99), value];

export function createHistory<P>(present: P): ParameterHistory<P> {
  return { present, past: [], future: [], transaction: null };
}

function finish<P>(state: ParameterHistory<P>): ParameterHistory<P> {
  if (!state.transaction) return state;
  return {
    ...state, transaction: null,
    future: same(state.transaction.before, state.present) ? state.transaction.future : state.future,
    past: same(state.transaction.before, state.present) ? state.past : append(state.past, state.transaction.before),
  };
}

export function canUndo<P>(state: ParameterHistory<P>) {
  return state.past.length > 0 || Boolean(state.transaction && !same(state.transaction.before, state.present));
}

export function historyReducer<P>(state: ParameterHistory<P>, action: HistoryAction<P>): ParameterHistory<P> {
  switch (action.type) {
    case 'reset': return createHistory(action.value);
    case 'begin': return state.transaction ? state : { ...state, transaction: { before: state.present, future: state.future } };
    case 'end': return finish(state);
    case 'cancel': return state.transaction ? { ...state, present: state.transaction.before, future: state.transaction.future, transaction: null } : state;
    case 'change': {
      if (same(state.present, action.value)) return state;
      if (!action.record) return createHistory(action.value);
      return { ...state, present: action.value, future: [], past: state.transaction ? state.past : append(state.past, state.present) };
    }
    case 'undo': {
      const current = finish(state);
      if (!current.past.length) return current;
      return { present: current.past.at(-1)!, past: current.past.slice(0, -1), future: append(current.future, current.present), transaction: null };
    }
    case 'redo': {
      const current = finish(state);
      if (!current.future.length) return current;
      return { present: current.future.at(-1)!, past: append(current.past, current.present), future: current.future.slice(0, -1), transaction: null };
    }
  }
}
