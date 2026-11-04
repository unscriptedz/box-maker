import type { ReactNode } from 'react';
import './InfoTip.css';

/** A setting name with a plain-language explanation. The explanation shows when
 * the word is hovered or the setting's field has focus (touch and keyboard).
 * Give the field `aria-describedby={id}` so screen readers read it too. Use
 * placement="below" for a setting at the top of a scrolling panel. */
export function InfoTip({ id, text, children, placement = "above" }: { id: string; text: string; children: ReactNode; placement?: "above" | "below" }) {
  return <span className={`info-tip info-tip-${placement}`}>
    <span className="info-tip-term">{children}</span>
    <span className="info-tip-bubble" role="tooltip" id={id}>{text}</span>
  </span>;
}
