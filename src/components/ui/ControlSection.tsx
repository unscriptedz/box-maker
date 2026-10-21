import { useId, useState, type PropsWithChildren } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';

export function ControlSection({ title, icon: Icon, issues = 0, children }: PropsWithChildren<{ title: string; icon: LucideIcon; issues?: number }>) {
  const [open, setOpen] = useState(true);
  const id = useId();
  return (
    <section className={`control-section ${issues ? 'section-has-errors' : ''}`}>
      <h2 className="section-heading"><button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((value) => !value)}>
        <Icon size={16} aria-hidden="true" /><span>{title}</span>
        {issues > 0 && <small className="section-issues">{issues} {issues === 1 ? 'issue' : 'issues'}</small>}
        <ChevronDown size={15} aria-hidden="true" className={open ? 'section-chevron is-open' : 'section-chevron'} />
      </button></h2>
      {/* Keep controls mounted: collapsing must not erase an invalid input draft. */}
      <div className="section-content" id={id} hidden={!open}>{children}</div>
    </section>
  );
}
