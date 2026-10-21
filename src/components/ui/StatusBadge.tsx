import type { PropsWithChildren } from 'react';

export function StatusBadge({ tone = 'neutral', className = '', children }: PropsWithChildren<{ tone?: 'neutral' | 'ready' | 'warning' | 'danger'; className?: string }>) {
  return <span className={`status-badge status-${tone} ${className}`}>{children}</span>;
}
