import type { ManifoldModule } from '../../geometry/manifold';
import type { Point2 } from '../../geometry/types';
import { renderedName, trayHeight, trayLength } from './layout';
import type { NameOrganiserParameters } from './parameters';

type CrossSection = InstanceType<ManifoldModule['CrossSection']>;
type Own = <T extends { delete(): void }>(value: T) => T;

/** Closing radius that merges letters and fills counters, as a share of letter height. */
const MERGE = 0.55;
const SEGMENTS = 48;
const SIMPLIFY = 0.001;
/** Closing radius that fuses letter pieces touching at a single point, mm. */
const PINCH = 0.01;

export interface PlateOutlineResult {
  /** Plate outline in plate coordinates: u along the name (centred on the box), v up; bottom edge on v = 0. */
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

/** The plaque's 2D outline: a plate exactly as wide as the box, its bottom on
 * the desk and its sides flush with the box sides up to the rim, rising above
 * the rim only over the letters in the chosen style. */
export function plateOutline(module: ManifoldModule, p: NameOrganiserParameters, own: Own): PlateOutlineResult {
  const rendered = renderedName(p);
  if (!rendered) throw new Error('Type a name with at least one letter.');
  const b = p.plateBorder;
  const lowest = Math.min(...rendered.polygons.flat().map(([, y]) => y));
  // Some fonts' outlines carry near-duplicate points or pieces touching at a single
  // point; fuse them with a 0.01 mm closing, then merge points closer than 1 µm.
  // The letters' lowest point sits one border above the plate bottom.
  const letters = own(own(close(own(new module.CrossSection(rendered.polygons, 'Positive')), PINCH, own).simplify(SIMPLIFY)).translate([0, b - lowest]));

  // Above the rim the plate follows the letters (one solid shape covering every
  // letter, the gaps between them and their counters) or their bounding box.
  let bulge: CrossSection;
  if (p.plateOutline === 'rounded') {
    const { min, max } = letters.bounds();
    bulge = own(own(new module.CrossSection([[[min[0], min[1]], [max[0], min[1]], [max[0], max[1]], [min[0], max[1]]]], 'Positive')).offset(b, 'Round', 2, SEGMENTS));
  } else {
    const merged = joinIslands(module, fillHoles(module, close(letters, MERGE * p.letterHeight, own), own), own);
    bulge = own(merged.offset(b, 'Round', 2, SEGMENTS));
  }
  // Below it, the full box width up to the rim: square bottom corners, straight
  // sides, and top corners rounded by the border (validation keeps the rim more
  // than a border above the plate bottom).
  const W = trayLength(p), rim = trayHeight(p) - p.letterLift;
  const top = Math.max(rim, letters.bounds().max[1] + b) + 10 * b;
  const strip = own(new module.CrossSection([[[-W / 2, 0], [W / 2, 0], [W / 2, top], [-W / 2, top]]], 'Positive'));
  const core = own(new module.CrossSection([[[-W / 2 + b, -b], [W / 2 - b, -b], [W / 2 - b, rim - b], [-W / 2 + b, rim - b]]], 'Positive'));
  const body = own(own(core.offset(b, 'Round', 2, SEGMENTS)).intersect(strip));
  // Join them, soften the steps between the rim and the letters into curves, and
  // keep everything within the box width and above the desk.
  const joined = own(close(own(module.CrossSection.union([body, bulge])), b, own).intersect(strip));
  // A plate never has holes; merge points closer than 1 µm.
  const outline = own(fillHoles(module, joined, own).simplify(SIMPLIFY));
  const { min, max } = outline.bounds();
  return { outline, letters, width: max[0] - min[0], height: max[1] };
}
