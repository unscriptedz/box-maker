import { Grid2X2 } from 'lucide-react';
import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import type { GeneratorLayoutProps } from '../../studio/types';
import { nudgeNumber, snapTravel } from '../../components/ui/precision';
import type { OrganiserParameters } from './parameters';
import { compartmentSpans, dividerBounds, editablePositions, equaliseCompartments, formatMm, gridMeasurements, moveDivider, resolveGrid, validateOrganiser, type DividerAxis } from './layout';

interface WallSelection { axis: DividerAxis; index: number }
interface Drag extends WallSelection { pointer: number; parameters: OrganiserParameters; pointerStart: number; positionStart: number }

/** A rectangle path with square front corners (y = y0) and back corners rounded by `radius`. */
function roundedBackPath(x: number, y: number, length: number, width: number, radius: number): string {
  const r = Math.min(radius, length / 2, width / 2), right = x + length, back = y + width;
  return `M${x} ${y}H${right}V${back - r}A${r} ${r} 0 0 1 ${right - r} ${back}H${x + r}A${r} ${r} 0 0 1 ${x} ${back - r}Z`;
}

/** `shellRadius` draws a box with rounded back corners (exterior radius, mm); compartments are clipped to match. */
export function OrganiserLayout({ parameters: p, error, disabled, onChange, onEditStart, onEditEnd, onEditCancel, selectedId, onSelect, shellRadius = 0 }: GeneratorLayoutProps<OrganiserParameters> & { shellRadius?: number }) {
  const titleId = useId(), descriptionId = useId();
  const insideId = `${useId().replace(/:/g, '')}-inside`;
  const insideRadius = Math.max(0.5, shellRadius - p.wallThickness);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const callbacks = useRef({ onChange, onEditStart, onEditEnd, onEditCancel });
  callbacks.current = { onChange, onEditStart, onEditEnd, onEditCancel };
  const selected: WallSelection | null = selectedId && /^(column|row)-\d+$/.test(selectedId) ? { axis: selectedId.startsWith('column-') ? 'column' : 'row', index: Number(selectedId.split('-')[1]) - 1 } : null;
  const setSelected = (selection: WallSelection | null) => onSelect(selection ? `${selection.axis}-${selection.index + 1}` : null);
  const [cellId, setCellId] = useState('1.1');
  const [dragging, setDragging] = useState(false);
  const issue = error ?? validateOrganiser(p).join(' ');
  const m = gridMeasurements(p);
  const walls = issue ? [] : resolveGrid(p);
  const pad = Math.max(p.length, p.width) * 0.13;
  const columns = issue ? [] : compartmentSpans(p, 'column');
  const rows = issue ? [] : compartmentSpans(p, 'row');
  const cells = rows.flatMap((row, r) => columns.map((column, c) => ({
    id: `${r + 1}.${c + 1}`, x: p.wallThickness + column.start, y: p.wallThickness + row.start,
    length: column.size, width: row.size,
  })));
  const cell = cells.find(({ id }) => id === cellId) ?? cells[0];
  const customSpacing = Boolean(p.layout.columnPositions || p.layout.rowPositions);
  const selectedValid = selected && selected.index < (selected.axis === 'column' ? p.layout.columns : p.layout.rows) - 1 ? selected : null;
  useEffect(() => {
    if (!selectedId || !/^(column|row)-\d+$/.test(selectedId)) return;
    const [axis, index] = selectedId.split('-');
    setCellId(axis === 'column' ? `1.${index}` : `${index}.1`);
  }, [selectedId]);

  const finish = (cancel = false) => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    if (cancel) callbacks.current.onEditCancel(); else callbacks.current.onEditEnd();
  };
  useEffect(() => {
    const cancel = () => finish(true);
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && drag.current) { event.preventDefault(); event.stopPropagation(); cancel(); } };
    window.addEventListener('blur', cancel);
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('blur', cancel);
      window.removeEventListener('keydown', escape);
      if (drag.current) callbacks.current.onEditCancel();
    };
  }, []);
  useEffect(() => { if (disabled || issue) finish(true); }, [disabled, issue]);

  const coordinate = (event: PointerEvent<SVGElement>, axis: DividerAxis) => {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return null;
    const point = svg.createSVGPoint();
    point.x = event.clientX; point.y = event.clientY;
    const local = point.matrixTransform(matrix.inverse());
    return axis === 'column' ? local.x - p.wallThickness : p.width - local.y - p.wallThickness;
  };
  const begin = (event: PointerEvent<SVGGElement>, selection: WallSelection) => {
    if (disabled || issue || drag.current || event.button !== 0) return;
    const pointerStart = coordinate(event, selection.axis);
    if (pointerStart === null) return;
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelected(selection);
    drag.current = { ...selection, pointer: event.pointerId, parameters: p, pointerStart, positionStart: editablePositions(p, selection.axis)[selection.index] };
    callbacks.current.onEditStart();
    setDragging(true);
  };
  const move = (event: PointerEvent<SVGGElement>) => {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    const position = coordinate(event, active.axis);
    if (position === null) return;
    // 0.1 mm travel added with exact decimals to the stored wall position.
    callbacks.current.onChange(moveDivider(active.parameters, active.axis, active.index, snapTravel(active.positionStart, position - active.pointerStart)));
  };

  return <section className="organiser-layout" aria-label="Top-down compartment layout">
    <div className="layout-heading"><Grid2X2 size={16} /><div><h2>Top-down layout</h2><span>{issue ? 'Check your measurements' : `${m.compartmentCount} ${m.compartmentCount === 1 ? 'space' : customSpacing ? 'spaces' : 'equal spaces'}`}</span></div></div>
    <div className="layout-edit-tools"><p>{dragging ? 'Release to place · Escape to cancel' : 'Drag a wall to resize the spaces. Click a space to measure it.'}</p><button type="button" disabled={disabled || dragging || !customSpacing} onClick={() => onChange(equaliseCompartments(p))}>Make spaces equal</button></div>
    {issue ? <div className="layout-invalid"><Grid2X2 size={30} aria-hidden="true" /><p>Adjust your measurements to see the current layout.</p></div> : <>
      <svg ref={svgRef} className="organiser-plan" viewBox={`${-pad} ${-pad} ${p.length + 2 * pad} ${p.width + 2 * pad}`} role="group" aria-labelledby={titleId} aria-describedby={descriptionId}>
        <title id={titleId}>{p.layout.rows} rows × {p.layout.columns} columns: {m.compartmentCount} compartments</title>
        <desc id={descriptionId}>Drag divider walls or use their arrow keys to resize spaces. Click a compartment to read its clear measurements. Front is at the bottom.</desc>
        <g transform={`translate(0 ${p.width}) scale(1 -1)`}>
          {shellRadius > 0 ? <path className="plan-shell" d={roundedBackPath(0, 0, p.length, p.width, shellRadius)} /> : <rect className="plan-shell" width={p.length} height={p.width} rx={0} ry={0} />}
          {shellRadius > 0 && <clipPath id={insideId}><path d={roundedBackPath(p.wallThickness, p.wallThickness, p.length - 2 * p.wallThickness, p.width - 2 * p.wallThickness, insideRadius)} /></clipPath>}
          <g clipPath={shellRadius > 0 ? `url(#${insideId})` : undefined}>
          {cells.map(({ id, x, y, length, width }) => <rect key={id} className={`plan-cell ${cell?.id === id ? 'selected' : ''}`} data-compartment={id} role="button" aria-label={`Select compartment ${id}`} aria-pressed={cell?.id === id} tabIndex={disabled ? -1 : 0} x={x} y={y} width={length} height={width} onClick={() => { if (!disabled) { setCellId(id); setSelected(null); } }} onKeyDown={(event) => { if (!disabled && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); setCellId(id); setSelected(null); } }} />)}
          {walls.map((wall) => <line className="plan-divider" key={wall.id} x1={p.wallThickness + wall.start.x} y1={p.wallThickness + wall.start.y} x2={p.wallThickness + wall.end.x} y2={p.wallThickness + wall.end.y} strokeWidth={wall.thickness} />)}
          </g>
        </g>
        {m.compartmentCount <= 24 && cells.map(({ id, x, y, length, width }) => <text key={id} className="plan-cell-label" x={x + length / 2} y={p.width - y - width / 2} fontSize={Math.min(8, length / 4, width / 3)}>{id}</text>)}
        {walls.map((wall) => {
          const axis: DividerAxis = wall.id.startsWith('column') ? 'column' : 'row';
          const index = Number(wall.id.split('-')[1]) - 1;
          const position = editablePositions(p, axis)[index];
          const bounds = dividerBounds(p, axis, index);
          const x1 = p.wallThickness + wall.start.x, y1 = p.width - p.wallThickness - wall.start.y;
          const x2 = p.wallThickness + wall.end.x, y2 = p.width - p.wallThickness - wall.end.y;
          const isSelected = selectedValid?.axis === axis && selectedValid.index === index;
          const cx = axis === 'column' ? x1 : p.wallThickness + m.innerLength * .15;
          const cy = axis === 'column' ? p.width - p.wallThickness - m.innerWidth * .15 : y1;
          return <g key={wall.id} data-divider={wall.id} role="slider" tabIndex={disabled ? -1 : 0} aria-disabled={disabled} aria-label={`${axis === 'column' ? 'Column' : 'Row'} divider ${index + 1}`} aria-valuemin={bounds.min} aria-valuemax={bounds.max} aria-valuenow={position} aria-valuetext={`${formatMm(position)} mm from the inside ${axis === 'column' ? 'left' : 'front'} edge, measured to wall centre`} aria-orientation={axis === 'column' ? 'horizontal' : 'vertical'}
            className={`plan-wall-control ${axis} ${isSelected ? 'selected' : ''}`} onFocus={() => setSelected({ axis, index })}
            onPointerDown={(event) => begin(event, { axis, index })} onPointerMove={move}
            onPointerUp={(event) => { if (drag.current?.pointer === event.pointerId) finish(); }} onPointerCancel={() => finish(true)} onLostPointerCapture={() => finish(true)}
            onKeyDown={(event) => {
              if (disabled || drag.current || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
              event.preventDefault(); event.stopPropagation();
              const count = ['ArrowLeft', 'ArrowDown'].includes(event.key) ? -1 : 1;
              const next = event.key === 'Home' ? bounds.min : event.key === 'End' ? bounds.max : nudgeNumber(position, event.altKey ? .1 : event.shiftKey ? 10 : 1, count, bounds.min, bounds.max);
              onEditStart(); onChange(moveDivider(p, axis, index, next)); onEditEnd();
            }}>
            <title>Drag to move. Arrow keys: 1 mm; Shift: 10 mm; Alt: 0.1 mm. Escape cancels a drag.</title>
            <line className="plan-wall-hit" x1={x1} y1={y1} x2={x2} y2={y2} />
            <line className="plan-wall-highlight" x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={wall.thickness} />
            <circle className="plan-wall-handle" cx={cx} cy={cy} r={pad * .25} />
            <text className="plan-wall-arrow" x={cx} y={cy} fontSize={pad * .38}>{axis === 'column' ? '↔' : '↕'}</text>
          </g>;
        })}
        <text className="plan-dimension" x={p.length / 2} y={-pad * 0.35} fontSize={pad * 0.38}>Length {formatMm(p.length)} mm</text>
        <text className="plan-dimension" x={p.length / 2} y={p.width + pad * 0.65} fontSize={pad * 0.32}>FRONT · width {formatMm(p.width)} mm</text>
      </svg>
      <dl className="layout-measurements">
        <div><dt>{customSpacing ? `Space ${cell?.id}` : 'Each clear space'} <small>length × width</small></dt><dd data-testid="compartment-clearance">{formatMm(cell?.length ?? m.clearLength)} × {formatMm(cell?.width ?? m.clearWidth)} <small>mm</small></dd></div>
        <div><dt>Wall centre <small>from inside edge</small></dt><dd data-testid="wall-position">{selectedValid ? <>{formatMm(editablePositions(p, selectedValid.axis)[selectedValid.index])} <small>mm</small></> : 'Select a wall'}</dd></div>
        <div><dt>Inside the tray <small>length × width</small></dt><dd>{formatMm(m.innerLength)} × {formatMm(m.innerWidth)} <small>mm</small></dd></div>
        <div><dt>{p.sideHeights ? 'Lowest inside height' : 'Inside height'}</dt><dd>{formatMm(m.insideHeight)} <small>mm</small></dd></div>
        {m.wallCount > 0 && <><div><dt>Dividers above floor</dt><dd>{formatMm(m.dividerHeight)} <small>mm</small></dd></div><div><dt>Rim above dividers</dt><dd>{formatMm(Math.max(0, m.rimClearance))} <small>mm</small></dd></div></>}
      </dl>
      <p className="layout-note">{m.wallCount ? 'Clear sizes are the usable space between wall faces.' : 'An open tray: no internal dividers.'} Shown to 0.001 mm.</p>
    </>}
  </section>;
}
