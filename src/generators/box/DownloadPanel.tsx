import { Printer } from 'lucide-react';
import { useState } from 'react';
import type { GeometryMesh } from '../../geometry/types';
import { BED_PRESETS, bedFit, filamentGrams, loadPrinter, partSize, savePrinter } from '../../studio/print-info';
import { formatMm } from '../storage-organiser/layout';
import { blockPrintInstructions, plaquePrintInstructions } from '../name-organiser/NameOrganiserEditor';
import { toNameOrganiserParameters } from './convert';
import { hasFront, type Box } from './model';

export const BOX_PRINT_NOTE = 'Print the box upright, open side up. No supports are needed.';

const capitalise = (text: string) => `${text[0].toUpperCase()}${text.slice(1)}`;

/** The printed notes for this box: the plain box note, or the front's own. */
function printNote(box: Box): string {
  if (!hasFront(box)) return BOX_PRINT_NOTE;
  const p = toNameOrganiserParameters(box);
  return box.front.style === 'plaque' ? plaquePrintInstructions(p) : blockPrintInstructions(p);
}

/** The last step: what to print, whether it fits the printer, and how to print it. The export panel beside the preview does the downloading. */
export function DownloadPanel({ box, mesh }: { box: Box; mesh?: GeometryMesh | null }) {
  const [printer, setPrinter] = useState(loadPrinter);
  const bed = BED_PRESETS.find(({ id }) => id === printer) ?? BED_PRESETS[0];
  const parts = mesh ? mesh.parts ?? [{ id: 'box', label: 'box', mesh }] : [];
  const grams = parts.reduce((total, part) => total + filamentGrams(part.mesh.volume), 0);
  return <div className="box-panel download-panel">
    <p className="section-description">Your box is ready. Export the STL from the panel beside the preview and open it in your slicer.</p>
    <label className="download-printer"><span>Printer</span>
      <select value={printer} onChange={(event) => { setPrinter(event.target.value); savePrinter(event.target.value); }}>
        {BED_PRESETS.map(({ id, label, size }) => <option key={id} value={id}>{label} ({size.join(' × ')} mm)</option>)}
      </select>
    </label>
    {mesh ? <>
      <ul className="download-parts" aria-label="Parts">
        {parts.map((part) => {
          const size = partSize(part.mesh);
          const fit = bedFit(size, bed);
          return <li key={part.id} className={fit.fits ? undefined : 'too-big'}>
            <strong>{capitalise(part.label)}</strong>
            <span>{size.map(formatMm).join(' × ')} mm</span>
            <span data-testid={`bed-fit-${part.id}`}>{fit.message}</span>
            <span>about {filamentGrams(part.mesh.volume)} g (solid)</span>
          </li>;
        })}
      </ul>
      <p className="field-hint" data-testid="filament-total">Total: about {grams} g of PLA (solid).</p>
    </> : <p className="field-hint">Parts and sizes appear once the geometry is ready.</p>}
    <p className="field-hint print-instructions"><Printer size={14} aria-hidden="true" />{printNote(box)}</p>
  </div>;
}
