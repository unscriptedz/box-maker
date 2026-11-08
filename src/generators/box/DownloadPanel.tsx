import { Printer } from 'lucide-react';
import type { Box } from './model';

export const BOX_PRINT_NOTE = 'Print the box upright, open side up. No supports are needed.';

/** The last step: the export panel beside the preview does the downloading. */
export function DownloadPanel(_props: { box: Box }) {
  return <div className="box-panel download-panel">
    <p className="section-description">Your box is ready. Export the STL from the panel beside the preview and open it in your slicer.</p>
    <p className="field-hint print-instructions"><Printer size={14} aria-hidden="true" />{BOX_PRINT_NOTE}</p>
  </div>;
}
