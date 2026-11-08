import type { ManifoldModule } from '../../geometry/manifold';
import type { Point2 } from '../../geometry/types';
import { renderedName } from './layout';
import type { NameOrganiserParameters } from './parameters';

type CrossSection = InstanceType<ManifoldModule['CrossSection']>;
type Own = <T extends { delete(): void }>(value: T) => T;

/** Closing radius that merges letters and fills counters, as a share of letter height. */
const MERGE = 0.55;
/** Valley softening radius, mm. */
const SOFTEN = 0.5;
/** Corner rounding of the straight base, mm (at most half the border). */
const BASE_CORNER = 2;
/** The straight bottom cut, as a share of the border (at least 1 mm). */
const BOTTOM_CUT = 0.4;
const SEGMENTS = 48;
const SIMPLIFY = 0.001;
/** Closing radius that fuses letter pieces touching at a single point, mm. */
const PINCH = 0.01;

export interface PlateOutlineResult {
  /** Plate outline in plate coordinates: u along the name (centred), v up; bottom edge on v = 0. */
  outline: CrossSection;
  /** The letters in the same coordinates, their lowest point one border above the bottom. */
  letters: CrossSection;
  width: number;
  height: number;
}

const signedArea = (polygon: readonly Point2[]) => polygon.reduce((sum, [x, y], i) => {
  const [nx, ny] = polygon[(i + 1) % polygon.length];
  return sum + x * ny - nx * y;
}, 0) / 2;

/** Morphological closing: grow then shrink, filling gaps narrower than 2 × radius. */
function close(section: CrossSection, radius: number, own: Own): CrossSection {
  return own(own(section.offset(radius, 'Round', 2, SEGMENTS)).offset(-radius, 'Round', 2, SEGMENTS));
}

/** Keep only outer contours: every hole and counter becomes solid. */
function fillHoles(module: ManifoldModule, section: CrossSection, own: Own): CrossSection {
  const outers = section.toPolygons().filter((polygon) => signedArea(polygon as Point2[]) > 0);
  return own(new module.CrossSection(outers, 'Positive'));
}

/** Join separate islands (very wide spacing) with the hull of each neighbouring pair. */
function joinIslands(module: ManifoldModule, section: CrossSection, own: Own): CrossSection {
  const pieces = section.decompose().map((piece) => own(piece));
  if (pieces.length < 2) return section;
  const centre = (piece: CrossSection) => { const { min, max } = piece.bounds(); return (min[0] + max[0]) / 2; };
  pieces.sort((a, b) => centre(a) - centre(b));
  const bridges = pieces.slice(1).map((piece, index) => own(module.CrossSection.hull([pieces[index], piece])));
  return own(module.CrossSection.union([section, ...bridges]));
}

/** The plaque's 2D outline around the name, in the chosen style. */
export function plateOutline(module: ManifoldModule, p: NameOrganiserParameters, own: Own): PlateOutlineResult {
  const rendered = renderedName(p);
  if (!rendered) throw new Error('Type a name with at least one letter.');
  const lowest = Math.min(...rendered.polygons.flat().map(([, y]) => y));
  // The follow outline is built a little lower, then cut off straight at
  // v = cut: a flat bottom with angled, softened corners.
  const cut = p.plateOutline === 'rounded' ? 0 : Math.max(1, BOTTOM_CUT * p.plateBorder);
  // Some fonts' outlines carry near-duplicate points or pieces touching at a single
  // point; fuse them with a 0.01 mm closing, then merge points closer than 1 µm.
  const rawLetters = own(own(close(own(new module.CrossSection(rendered.polygons, 'Positive')), PINCH, own).simplify(SIMPLIFY)).translate([0, p.plateBorder + cut - lowest]));

  // One solid shape covering every letter, the gaps between them and their counters.
  const merged = joinIslands(module, fillHoles(module, close(rawLetters, MERGE * p.letterHeight, own), own), own);
  let outline: CrossSection;
  if (p.plateOutline === 'rounded') {
    const { min, max } = rawLetters.bounds();
    const box = own(new module.CrossSection([[[min[0], min[1]], [max[0], min[1]], [max[0], max[1]], [min[0], max[1]]]], 'Positive'));
    outline = own(box.offset(p.plateBorder, 'Round', 2, SEGMENTS));
  } else {
    outline = own(merged.offset(p.plateBorder, 'Round', 2, SEGMENTS));
    // Reach below the cut line so the straight cut slices cleanly through the rounded ends.
    const reachDown = (section: CrossSection) => own(module.CrossSection.union([section, own(section.translate([0, -2 * cut]))]));
    outline = reachDown(outline);
  }
  // A straight bottom edge on v = 0, then soften the valleys and remove slivers.
  const { min, max } = outline.bounds();
  const span = Math.max(max[0] - min[0], max[1] - min[1]) + 10;
  const above = own(new module.CrossSection([[[min[0] - span, cut], [max[0] + span, cut], [max[0] + span, max[1] + span], [min[0] - span, max[1] + span]]], 'Positive'));
  let trimmed = own(close(own(outline.intersect(above)), SOFTEN, own).intersect(above));
  if (p.plateOutline !== 'rounded') {
    // Soften the cut corners (an opening rounds convex corners only). Keep the
    // original shape above the corner height, so only the bottom corners change.
    const corner = Math.min(BASE_CORNER, p.plateBorder / 2);
    const opened = own(own(trimmed.offset(-corner, 'Round', 2, SEGMENTS)).offset(corner, 'Round', 2, SEGMENTS));
    const upperBand = own(new module.CrossSection([[[min[0] - span, cut + corner], [max[0] + span, cut + corner], [max[0] + span, max[1] + span], [min[0] - span, max[1] + span]]], 'Positive'));
    const upper = own(trimmed.intersect(upperBand));
    trimmed = own(own(module.CrossSection.union([opened, upper])).intersect(above));
  }
  // A plate never has holes (the straight cut can close off a notch between letters).
  const finished = own(fillHoles(module, trimmed, own).simplify(SIMPLIFY));
  // Centre the plate on u = 0 with its bottom on v = 0; the letters move with it.
  const box = finished.bounds();
  const shift: [number, number] = [-(box.min[0] + box.max[0]) / 2, -box.min[1]];
  return {
    outline: own(finished.translate(shift)),
    letters: own(rawLetters.translate(shift)),
    width: box.max[0] - box.min[0],
    height: box.max[1] - box.min[1],
  };
}
