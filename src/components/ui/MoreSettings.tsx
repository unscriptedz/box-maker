import type { PropsWithChildren } from 'react';
import { ChevronDown } from 'lucide-react';

/** Less common settings, closed by default. Fields stay mounted while closed,
 * so an unfinished entry is kept; the summary counts the ones to fix. */
export function MoreSettings({ issues = 0, children }: PropsWithChildren<{ issues?: number }>) {
  return <details className={`more-settings ${issues ? 'has-issues' : ''}`}>
    <summary><span>More settings{issues > 0 && <span className="more-settings-issues"> · {issues} to fix</span>}</span><ChevronDown size={15} aria-hidden="true" className="more-settings-chevron" /></summary>
    <div className="more-settings-content">{children}</div>
  </details>;
}
