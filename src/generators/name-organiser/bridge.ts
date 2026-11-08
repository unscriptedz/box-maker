import type { ManifoldModule } from '../../geometry/manifold';
import type { Point2 } from '../../geometry/types';

type CrossSection = InstanceType<ManifoldModule['CrossSection']>;
type Own = <T extends { delete(): void }>(value: T) => T;

const SEGMENTS = 48;
/** Islands smaller than this (mm²) are font-data slivers, not printable pieces; they are dropped. */
const SLIVER_AREA = 0.01;
/** A font fragment: an island smaller than this (mm²) lying within FRAGMENT_GAP of another piece. */
const FRAGMENT_AREA = 1;
/** See FRAGMENT_AREA, mm. Real separate parts (an accent above its letter) are millimetres apart. */
const FRAGMENT_GAP = 0.1;
/** Bridged outline vertices closer than this (mm) are merged, so none collapse in a Float32 STL. */
const SIMPLIFY = 0.001;

/** Squared distance from point p to segment ab. */
function segmentDistance2([px, py]: Point2, [ax, ay]: Point2, [bx, by]: Point2): number {
  const dx = bx - ax, dy = by - ay;
  const length2 = dx * dx + dy * dy;
  const t = length2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length2)) : 0;
  const x = ax + t * dx - px, y = ay + t * dy - py;
  return x * x + y * y;
}

/** Smallest distance between the outlines of two separate shapes. */
function gap(a: readonly Point2[][], b: readonly Point2[][]): number {
  let best = Infinity;
  for (const [from, to] of [[a, b], [b, a]] as const)
    for (const polygon of to)
      polygon.forEach((start, index) => {
        const end = polygon[(index + 1) % polygon.length];
        for (const contour of from) for (const point of contour) best = Math.min(best, segmentDistance2(point, start, end));
      });
  return Math.sqrt(best);
}

/** The hull bridge joining `island` to `target` across their closest gap, reaching
 * `reach` into each beyond it. */
function hullBridge(module: ManifoldModule, target: CrossSection, island: CrossSection, distance: number, reach: number, own: Own): CrossSection {
  const near = (shape: CrossSection, other: CrossSection) => own(shape.intersect(own(other.offset(distance + reach, 'Round', 2, SEGMENTS))));
  return own(module.CrossSection.hull([near(target, island), near(island, target)]));
}

/** Fuse font fragments into the piece they almost touch. Some fonts draw part of a
 * mark as a separate fragment a few hundredths of a millimetre from it (Extra
 * block's diaeresis dots), which would print as a loose stick. The shape is
 * returned unchanged when it has no such fragment. */
export function fuseFragments(module: ManifoldModule, section: CrossSection, own: Own): CrossSection {
  const pieces = section.decompose().map((piece) => own(piece));
  const outlines = pieces.map((piece) => piece.toPolygons() as Point2[][]);
  const bridges: CrossSection[] = [];
  pieces.forEach((piece, index) => {
    const area = piece.area();
    if (area < SLIVER_AREA || area >= FRAGMENT_AREA) return;
    const gaps = pieces.map((other, j) => j === index || other.area() < SLIVER_AREA ? Infinity : gap(outlines[index], outlines[j]));
    const nearest = gaps.indexOf(Math.min(...gaps));
    if (gaps[nearest] < FRAGMENT_GAP) bridges.push(hullBridge(module, pieces[nearest], piece, gaps[nearest], FRAGMENT_GAP, own));
  });
  if (!bridges.length) return section;
  return own(own(module.CrossSection.union([section, ...bridges])).simplify(SIMPLIFY));
}

/** Join every island of a shape into one piece with local hull bridges. Each island
 * is bridged straight to the largest one (the letters) by the hull of the parts of
 * each that lie within the reach of the other's closest approach, so a bridge only fills
 * the gap where the two come closest (an accent to the top of its letter, a quote
 * mark to its neighbour) and never the shapes' own hollows or the space between
 * two islands. Every bridge touches the largest island, so the result is one piece. */
export function bridgeIslands(module: ManifoldModule, section: CrossSection, reach: number, own: Own): CrossSection {
  // Fragments join their own mark first, so they never get a bridge of their own.
  const fused = fuseFragments(module, section, own);
  const pieces = fused.decompose().map((piece) => own(piece)).filter((piece) => piece.area() >= SLIVER_AREA);
  if (pieces.length < 2) return fused;
  pieces.sort((a, b) => b.area() - a.area());
  const [body, ...islands] = pieces;
  const outline = body.toPolygons() as Point2[][];
  const bridges = islands.map((island) => hullBridge(module, body, island, gap(outline, island.toPolygons() as Point2[][]), reach, own));
  return own(own(module.CrossSection.union([...pieces, ...bridges])).simplify(SIMPLIFY));
}
