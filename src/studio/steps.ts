import type { StudioStep } from './types';

function neighbour<P>(steps: readonly StudioStep<P>[], parameters: P, current: string, direction: 1 | -1): string | null {
  const index = steps.findIndex(({ id }) => id === current);
  if (index < 0) return null;
  for (let i = index + direction; i >= 0 && i < steps.length; i += direction) {
    if (!steps[i].unavailable?.(parameters)) return steps[i].id;
  }
  return null;
}

/** The next step these parameters can use, or null at the end. */
export function nextStep<P>(steps: readonly StudioStep<P>[], parameters: P, current: string): string | null {
  return neighbour(steps, parameters, current, 1);
}

/** The previous step these parameters can use, or null at the start. */
export function previousStep<P>(steps: readonly StudioStep<P>[], parameters: P, current: string): string | null {
  return neighbour(steps, parameters, current, -1);
}
