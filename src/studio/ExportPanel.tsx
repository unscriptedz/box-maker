import { AlertCircle, ArrowDownToLine, Check, ChevronDown, FileJson, Info, Link, LoaderCircle, LockKeyhole } from 'lucide-react';
import type { GeometryMesh, GeometryPart } from '../geometry/types';
import type { ExportSummary } from './types';
import type { ExportReadiness, FileOperation } from './export-state';
import './ExportPanel.css';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/ui/StatusBadge';

interface ExportPanelProps {
  readiness: ExportReadiness;
  currentMesh: GeometryMesh | null;
  summary: ExportSummary;
  operation: FileOperation;
  onExportStl: () => void;
  onExportPart: (part: GeometryPart) => void;
  onExportJson: () => void;
  /** Copies a link that opens this design; absent where links are not offered. */
  onCopyLink?: () => void;
  /** The link, shown for manual copying when the clipboard was unavailable. */
  manualLink?: string | null;
}

const number = (value: number, digits = 1) => new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(value);

/** Metadata comes from the active generator; this panel knows no box parameters. */
export function ExportPanel({ readiness, currentMesh, summary, operation, onExportStl, onExportPart, onExportJson, onCopyLink, manualLink }: ExportPanelProps) {
  const StateIcon = readiness.phase === 'generating' ? LoaderCircle : readiness.phase === 'ready' ? Check : readiness.phase === 'blocked' ? LockKeyhole : AlertCircle;
  const dimensions = currentMesh?.bounds.max.map((value, axis) => value - currentMesh.bounds.min[axis]);

  return (
    <section className="export-panel" aria-labelledby="export-title" data-phase={readiness.phase}>
      <div className="export-panel-header">
        <div className="export-heading">
          <h2 id="export-title"><ArrowDownToLine size={17} aria-hidden="true" />Export</h2>
          <div className="export-readiness" aria-live="polite" aria-atomic="true">
            <StatusBadge className="export-badge" tone={readiness.phase === 'ready' ? 'ready' : readiness.phase === 'error' || readiness.phase === 'invalid' ? 'danger' : 'warning'}><StateIcon size={13} aria-hidden="true" className={readiness.phase === 'generating' ? 'spin' : undefined} />{readiness.label}</StatusBadge>
            <span className="sr-only">{readiness.message}</span>
          </div>
        </div>
        <div className="export-actions">
          {currentMesh?.parts || summary.partLabels ? (currentMesh?.parts ?? summary.partLabels!.map((label) => ({ id: label, label, part: null }))).map((entry) => {
            const part = 'mesh' in entry ? entry : null;
            return <Button key={entry.id} variant="primary" className="export-stl" aria-label={`Export ${entry.label} STL`} aria-describedby="export-message" aria-busy={operation === 'stl'} disabled={!readiness.canExport || !part} onClick={() => { if (part) onExportPart(part); }}>
              {operation === 'stl' ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <ArrowDownToLine size={16} aria-hidden="true" />}
              {operation === 'stl' ? 'Exporting…' : `Export ${entry.label} STL`}<span className="button-unit">.stl</span>
            </Button>;
          }) : <Button variant="primary" className="export-stl" aria-label="Export STL" aria-describedby="export-message" aria-busy={operation === 'stl'} disabled={!readiness.canExport} onClick={onExportStl}>
            {operation === 'stl' ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <ArrowDownToLine size={16} aria-hidden="true" />}
            {operation === 'stl' ? 'Exporting…' : 'Export STL'}<span className="button-unit">.stl</span>
          </Button>}
          <Button className="export-json" aria-label="Export design JSON" aria-describedby="export-message" aria-busy={operation === 'json'} disabled={!readiness.canExport} onClick={onExportJson}>
            {operation === 'json' ? <LoaderCircle size={15} className="spin" aria-hidden="true" /> : <FileJson size={15} aria-hidden="true" />}
            {operation === 'json' ? 'Exporting…' : 'Export design JSON'}
          </Button>
          {onCopyLink && <Button className="export-link" aria-describedby="export-message" disabled={!readiness.canExport} onClick={onCopyLink}>
            <Link size={15} aria-hidden="true" />Copy link
          </Button>}
        </div>
        {onCopyLink && manualLink && <label className="export-link-field"><span>Design link</span><input readOnly value={manualLink} onFocus={(event) => event.currentTarget.select()} /></label>}
      </div>

      <dl className="export-metrics" aria-label="Print summary">
        <div className="export-dimensions"><dt>Overall dimensions</dt><dd>{dimensions ? dimensions.map((value) => number(value, 2)).join(' × ') : '—'}{dimensions && <small>mm</small>}</dd></div>
        <div><dt>Material volume</dt><dd>{currentMesh ? number(currentMesh.volume / 1000) : '—'}{currentMesh && <small>cm³</small>}</dd></div>
        <div><dt>Printable parts</dt><dd>{currentMesh ? number(currentMesh.parts?.length ?? summary.partCount, 0) : '—'}</dd></div>
      </dl>

      <div className="export-properties" aria-label="Design summary">
        {summary.properties.map((property) => <span key={property.label}><span>{property.label}</span><strong>{property.value}</strong></span>)}
      </div>

      <p className="export-message" id="export-message"><StateIcon size={14} aria-hidden="true" className={readiness.phase === 'generating' ? 'spin' : undefined} /><span>{readiness.message}</span></p>
      <div className="export-panel-footer">
        <p className="export-slicer-note"><Info size={13} aria-hidden="true" />Review the STL in your slicer before printing.</p>
        <details className="export-details">
          <summary>Details<ChevronDown size={13} aria-hidden="true" /></summary>
          <div className="export-details-content">
            <dl><div><dt>STL format</dt><dd>Binary · millimetres</dd></div><div><dt>Triangles</dt><dd>{currentMesh ? number(currentMesh.triangleCount, 0) : '—'}</dd></div><div><dt>Design JSON</dt><dd>Editable parameters</dd></div></dl>
            <p>STL uses the same CAD mesh as the preview. Design JSON reopens the editable design. Both exports run on this device.</p>
          </div>
        </details>
      </div>
    </section>
  );
}
