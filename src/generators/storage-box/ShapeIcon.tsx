import type { Outline } from './parameters';

export function ShapeIcon({ shape }: { shape: Outline }) {
  return <svg width="30" height="26" viewBox="0 0 30 26" fill="none" aria-hidden="true">{shape === 'rectangle' ? <rect x="4" y="4" width="22" height="18" rx="1" /> : shape === 'rounded' ? <rect x="4" y="4" width="22" height="18" rx="6" /> : <path d="M9 3h12l7 10-7 10H9L2 13 9 3Z" />}</svg>;
}
