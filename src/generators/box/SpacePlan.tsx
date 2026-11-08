import { Grid2X2 } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { GeneratorLayoutProps } from '../../studio/types';
import { exact, exactToNumber, nudgeNumber, over, plus, sumDecimal } from '../../components/ui/precision';
import { formatMm } from '../storage-organiser/layout';
import { boxInner, boxSize, editSpaces, hasFront, type Box } from './model';
import {
  addFullWall, countSpaces, equaliseSpaces, MAX_SPACES, MIN_CLEAR, moveWall, planWalls, removeWall, snapPosition, spaceLeaves, splitSpace,
  TOO_MANY_SPACES, wallBounds, type PlanWall, type SpaceLeaf,
} from './spaces';

type Axis = 'x' | 'y';
type Bounds = { min: number; max: number };
interface Drag { pointer: number; box: Box; wall: PlanWall; pointerStart: number; bounds: Bounds; equalAt: number }
interface DragLabel { left: number; top: number; text: string }

const SPLITS: readonly (readonly [Axis, string])[] = [['x', 'left and right'], ['y', 'front and back']];
const KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
const half = (a: number, b: number) => exactToNumber(over(plus(exact(a), exact(b)), exact(2)));
/** A wall position as a clean decimal: old designs can store float steps such as 58.099999999999994. */
const decimal = (value: number) => Number(value.toFixed(6));
const wallKey = (wall: PlanWall) => wall.paths.map((path) => path.join('/') || 'root').join('|');

/** The new spaces after splitting this one, or why it cannot be split. With a
 * name front every wall runs across the whole box, through the space's clear centre. */
export function splitLeaf(box: Box, leaf: SpaceLeaf, axis: Axis): { spaces: Box['spaces'] | null; reason: string | null } {
  if (countSpaces(box.spaces) >= MAX_SPACES) return { spaces: null, reason: TOO_MANY_SPACES };
  const inner = boxInner(box), t = box.dividers.thickness;
  if (!hasFront(box)) {
    const spaces = splitSpace(box.spaces, inner, t, leaf.path, axis);
    return spaces ? { spaces, reason: null } : { spaces: null, reason: 'This space is too small to split: each side needs 0.6 mm of clear room.' };
  }
  const [start, end, size] = axis === 'x' ? [leaf.x0, leaf.x1, inner.width] : [leaf.y0, leaf.y1, inner.depth];
  const centre = half(start === 0 ? 0 : sumDecimal(start, t / 2), end === size ? end : sumDecimal(end, -t / 2));
  const spaces = addFullWall(box.spaces, inner, t, axis, centre);
  return spaces ? { spaces, reason: null } : { spaces: null, reason: `A wall across the whole box here would leave a space under 0.6 mm or make more than ${MAX_SPACES} spaces.` };
}

/** Clear room on each side of a wall at `position`, from its limits. */
function sideSizes(wall: PlanWall, bounds: Bounds, position: number): string {
  const before = sumDecimal(position, -bounds.min, MIN_CLEAR), after = sumDecimal(bounds.max, -position, MIN_CLEAR);
  return wall.axis === 'x' ? `Left ${formatMm(before)} mm · Right ${formatMm(after)} mm` : `Front ${formatMm(before)} mm · Back ${formatMm(after)} mm`;
}

/** Top-down plan of the box, front at the bottom: split spaces, drag or nudge walls, remove them or even them out. */
export function SpacePlan({ parameters: box, error, disabled, onChange, onEditStart, onEditEnd, onEditCancel }: GeneratorLayoutProps<Box>) {
  const titleId = useId(), descriptionId = useId();
  const clipId = `${useId().replace(/:/g, '')}-inside`;
  const svgRef = useRef<SVGSVGElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [label, setLabel] = useState<DragLabel | null>(null);
  const callbacks = useRef({ onChange, onEditEnd, onEditCancel });
  callbacks.current = { onChange, onEditEnd, onEditCancel };

  const { width: W, depth: D } = boxSize(box);
  const wt = box.wallThickness, t = box.dividers.thickness;
  const inner = boxInner(box);
  const drawable = !error && [W, D, wt, t, inner.width, inner.depth].every((value) => Number.isFinite(value) && value > 0);

  /** A pointer position along a wall's axis, in mm from the inside left or front edge. */
  const along = (clientX: number, clientY: number, axis: Axis, from: Box) => {
    const matrix = svgRef.current?.getScreenCTM();
    if (!svgRef.current || !matrix) return null;
    const point = svgRef.current.createSVGPoint();
    point.x = clientX; point.y = clientY;
    const local = point.matrixTransform(matrix.inverse());
    return axis === 'x' ? local.x - from.wallThickness : boxSize(from).depth - from.wallThickness - local.y;
  };
  const place = (clientX: number, clientY: number, text: string) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (rect) setLabel({ left: clientX - rect.left, top: clientY - rect.top, text });
  };
  const finish = (cancel: boolean) => {
    if (!drag.current) return;
    drag.current = null;
    setLabel(null);
    if (cancel) callbacks.current.onEditCancel(); else callbacks.current.onEditEnd();
  };

  useEffect(() => {
    const move = (event: PointerEvent) => {
      const active = drag.current;
      if (!active || active.pointer !== event.pointerId) return;
      const pointer = along(event.clientX, event.clientY, active.wall.axis, active.box);
      if (pointer === null) return;
      const raw = active.wall.position + pointer - active.pointerStart;
      const position = snapPosition(raw, active.bounds, { step: event.altKey ? 0.1 : event.shiftKey ? 5 : 1, equalAt: active.equalAt });
      const spaces = moveWall(active.box.spaces, boxInner(active.box), active.box.dividers.thickness, active.wall, position);
      callbacks.current.onChange(editSpaces(active.box, spaces));
      place(event.clientX, event.clientY, sideSizes(active.wall, active.bounds, position));
    };
    const up = (event: PointerEvent) => { if (drag.current?.pointer === event.pointerId) finish(false); };
    const cancel = () => finish(true);
    const escape = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape' && drag.current) { event.preventDefault(); event.stopPropagation(); finish(true); } };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('blur', cancel);
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('blur', cancel);
      window.removeEventListener('keydown', escape, true);
      if (drag.current) callbacks.current.onEditCancel();
    };
  }, []);
  useEffect(() => { if (disabled || !drawable) finish(true); }, [disabled, drawable]);

  const count = countSpaces(box.spaces);
  const heading = <div className="layout-heading"><Grid2X2 size={16} aria-hidden="true" /><div><h2>Top-down plan</h2><span>{drawable ? `${count} ${count === 1 ? 'space' : 'spaces'} · front at the bottom` : 'Check your measurements'}</span></div></div>;
  if (!drawable) return <section className="space-plan" aria-label="Top-down plan of the spaces">{heading}<div className="layout-invalid"><Grid2X2 size={30} aria-hidden="true" /><p>{error ?? 'Adjust your measurements to see the plan.'}</p></div></section>;

  const leaves = spaceLeaves(box.spaces, inner, t);
  const walls = planWalls(box.spaces, inner);
  const equal = JSON.stringify(equaliseSpaces(box.spaces, inner, t)) === JSON.stringify(box.spaces);
  const u = Math.max(W, D) / 60;
  const pad = u * 4;
  const radius = box.shape.outline === 'rounded' ? Math.min(box.shape.cornerRadius, W / 2, D / 2) : 0;
  const sx = (x: number) => wt + x, sy = (y: number) => D - wt - y;
  const apply = (spaces: Box['spaces']) => onChange(editSpaces(box, spaces));
  const activate = (action: () => void) => ({
    onClick: () => { if (!disabled) action(); },
    onKeyDown: (event: KeyboardEvent) => { if (!disabled && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); action(); } },
  });

  const beginDrag = (event: ReactPointerEvent<SVGGElement>, wall: PlanWall) => {
    if (disabled || drag.current || event.button !== 0) return;
    const pointerStart = along(event.clientX, event.clientY, wall.axis, box);
    if (pointerStart === null) return;
    event.preventDefault();
    event.currentTarget.focus();
    const bounds = wallBounds(box.spaces, inner, t, wall);
    drag.current = { pointer: event.pointerId, box, wall, pointerStart, bounds, equalAt: half(bounds.min, bounds.max) };
    onEditStart();
    place(event.clientX, event.clientY, sideSizes(wall, bounds, wall.position));
  };
  const nudge = (event: KeyboardEvent, wall: PlanWall, bounds: Bounds) => {
    if (disabled || drag.current || !KEYS.includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    const direction = event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 1;
    const next = event.key === 'Home' ? bounds.min : event.key === 'End' ? bounds.max : nudgeNumber(decimal(wall.position), event.altKey ? 0.1 : event.shiftKey ? 5 : 1, direction, bounds.min, bounds.max);
    if (next === wall.position) return;
    onEditStart(); apply(moveWall(box.spaces, inner, t, wall, next)); onEditEnd();
  };

  return <section className="space-plan" aria-label="Top-down plan of the spaces">
    {heading}
    <div className="layout-edit-tools"><p>{label ? 'Release to place · Escape to cancel' : 'Split a space with its buttons, drag a wall’s round handle to resize the spaces beside it, or focus a wall and use the arrow keys. Shift: 5 mm · Alt: 0.1 mm.'}</p>
      <button type="button" disabled={disabled || Boolean(label) || equal} title={equal ? 'The spaces are already even.' : undefined} onClick={() => apply(equaliseSpaces(box.spaces, inner, t))}>Make equal</button></div>
    <div className="space-plan-canvas" ref={canvasRef}>
      <svg ref={svgRef} className="space-plan-svg" viewBox={`${-pad} ${-pad} ${W + 2 * pad} ${D + 2 * pad}`} role="group" aria-labelledby={titleId} aria-describedby={descriptionId}>
        <title id={titleId}>{`Plan of the box: ${count} ${count === 1 ? 'space' : 'spaces'}`}</title>
        <desc id={descriptionId}>Seen from above with the front at the bottom. Each space shows its clear width × depth in millimetres.</desc>
        <rect className="space-plan-shell" width={W} height={D} rx={radius} />
        <clipPath id={clipId}><rect x={wt} y={wt} width={inner.width} height={inner.depth} rx={Math.max(0, radius - wt)} /></clipPath>
        <g clipPath={`url(#${clipId})`}>
          {leaves.map((leaf) => <rect key={leaf.path.join('/')} className="space-plan-cell" x={sx(leaf.x0)} y={sy(leaf.y1)} width={leaf.x1 - leaf.x0} height={leaf.y1 - leaf.y0} />)}
          {walls.map((wall) => wall.axis === 'x'
            ? <line key={wallKey(wall)} className="space-plan-wall" x1={sx(wall.position)} x2={sx(wall.position)} y1={sy(wall.start)} y2={sy(wall.end)} strokeWidth={t} />
            : <line key={wallKey(wall)} className="space-plan-wall" y1={sy(wall.position)} y2={sy(wall.position)} x1={sx(wall.start)} x2={sx(wall.end)} strokeWidth={t} />)}
        </g>
        {leaves.map((leaf) => {
          const w = leaf.clearWidth, h = leaf.clearDepth;
          const cx = sx(half(leaf.x0, leaf.x1)), cy = sy(half(leaf.y0, leaf.y1));
          const font = Math.min(u * 1.4, w / 6.5, h / 3);
          const button = Math.min(u * 2.2, w / 2.6, h / 2.6);
          return <g key={leaf.path.join('/')} className="space-plan-space">
            <text className="space-plan-size" data-testid={`space-size-${leaf.number}`} x={cx} y={cy - button * 0.75} fontSize={font}>{`${formatMm(w)} × ${formatMm(h)}`}</text>
            {SPLITS.map(([axis, words], i) => {
              const { spaces, reason } = splitLeaf(box, leaf, axis);
              const name = `Split space ${leaf.number} into ${words}`;
              const bx = cx + (i === 0 ? -1.15 : 0.15) * button, by = cy - button * 0.3;
              const blocked = disabled || Boolean(reason);
              // SVG has no title attribute in its types; the attribute carries the reason for tests and assistive tools, the <title> child the tooltip.
              return <g key={axis} className="space-plan-split" role="button" tabIndex={disabled ? -1 : 0} aria-label={name} aria-disabled={blocked}
                {...(reason ? { title: reason } as Record<string, string> : {})}
                {...activate(() => { if (spaces) apply(spaces); })}>
                <title>{reason ?? name}</title>
                <rect x={bx} y={by} width={button} height={button} rx={button * 0.2} />
                {axis === 'x' ? <line x1={bx + button / 2} x2={bx + button / 2} y1={by + button * 0.2} y2={by + button * 0.8} /> : <line y1={by + button / 2} y2={by + button / 2} x1={bx + button * 0.2} x2={bx + button * 0.8} />}
              </g>;
            })}
          </g>;
        })}
        {walls.map((wall) => {
          const bounds = wallBounds(box.spaces, inner, t, wall);
          const at = (fraction: number) => wall.start + (wall.end - wall.start) * fraction;
          const line = wall.axis === 'x'
            ? { x1: sx(wall.position), x2: sx(wall.position), y1: sy(wall.start), y2: sy(wall.end) }
            : { x1: sx(wall.start), x2: sx(wall.end), y1: sy(wall.position), y2: sy(wall.position) };
          // The handle sits towards the back or left end, the remove button towards the other.
          const [hx, hy] = wall.axis === 'x' ? [sx(wall.position), sy(at(0.8))] : [sx(at(0.2)), sy(wall.position)];
          const [rx, ry] = wall.axis === 'x' ? [sx(wall.position), sy(at(0.2))] : [sx(at(0.8)), sy(wall.position)];
          const edge = wall.axis === 'x' ? 'left' : 'front';
          return <g key={wallKey(wall)}>
            <g className={`space-plan-wall-control ${wall.axis}`} role="slider" tabIndex={disabled ? -1 : 0} aria-disabled={disabled} aria-label={`Wall ${wall.number}`}
              aria-orientation={wall.axis === 'x' ? 'horizontal' : 'vertical'} aria-valuemin={bounds.min} aria-valuemax={bounds.max} aria-valuenow={decimal(wall.position)}
              aria-valuetext={`${formatMm(wall.position)} mm from the inside ${edge} edge`}
              onPointerDown={(event) => beginDrag(event, wall)} onKeyDown={(event) => nudge(event, wall, bounds)}>
              <title>{`Wall ${wall.number}: drag to move. Arrow keys: 1 mm; Shift: 5 mm; Alt: 0.1 mm. Escape cancels a drag.`}</title>
              <line className="space-plan-wall-hit" {...line} />
              <line className="space-plan-wall-highlight" {...line} strokeWidth={t} />
              <circle className="space-plan-handle" cx={hx} cy={hy} r={u * 1.3} />
              <text className="space-plan-arrow" x={hx} y={hy} fontSize={u * 1.8}>{wall.axis === 'x' ? '↔' : '↕'}</text>
            </g>
            <g className="space-plan-remove" role="button" tabIndex={disabled ? -1 : 0} aria-label={`Remove wall ${wall.number}`} aria-disabled={disabled}
              {...activate(() => apply(removeWall(box.spaces, inner, wall)))}>
              <title>{`Remove wall ${wall.number}: the spaces on both sides join.`}</title>
              <circle cx={rx} cy={ry} r={u * 0.95} />
              <line x1={rx - u * 0.45} x2={rx + u * 0.45} y1={ry} y2={ry} />
            </g>
          </g>;
        })}
        <text className="space-plan-dimension" x={W / 2} y={-pad * 0.35} fontSize={u * 1.5}>{`Width ${formatMm(W)} mm`}</text>
        <text className="space-plan-dimension" x={W / 2} y={D + pad * 0.55} fontSize={u * 1.3}>{`FRONT · depth ${formatMm(D)} mm`}</text>
      </svg>
      {label && <div className="space-plan-drag-sizes" data-testid="drag-sizes" role="status" style={{ left: label.left, top: label.top }}>{label.text}</div>}
    </div>
  </section>;
}
