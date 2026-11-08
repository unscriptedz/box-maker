import type { Manifold } from 'manifold-3d';
import type { ManifoldModule } from '../../geometry/manifold';
import { resolveGrid } from '../storage-organiser/layout';
import { trayWithWallsSolid } from '../storage-organiser/generate';
import { effectiveCornerRadius, isPlateInset, pocketLip, toTray } from './layout';
import type { NameOrganiserParameters } from './parameters';

type CrossSection = InstanceType<ManifoldModule['CrossSection']>;
type Own = <T extends { delete(): void }>(value: T) => T;

/** Segments per back-corner quarter circle. */
const ARC_SEGMENTS = 24;
/** Hidden overlap of dividers into the floor and walls, as in the organiser tray. */
const OVERLAP = 0.05;
/** Rounded boxes keep full-height dividers this far below the rim (mm); invisible. */
const DIVIDER_DROP = 0.05;
/** Smallest inside radius of a back corner, mm. */
const MIN_INNER_RADIUS = 0.5;
/** Drops near-duplicate points that would collapse in a Float32 STL. */
const SIMPLIFY = 0.001;

/** A centred rectangle whose front corners (−Y) are square and back corners (+Y)
 * are rounded by `radius` (clamped to fit). `front` carries the front edge that much further forward. */
export function roundedBackFootprint(module: ManifoldModule, length: number, depth: number, radius: number, own: Own, front = 0): CrossSection {
  const x = length / 2, y = depth / 2;
  const r = Math.min(radius, x, depth);
  const points: [number, number][] = [[-x, -y - front], [x, -y - front]];
  // Back-right corner from the side wall round to the back wall, then back-left.
  for (const [cx, start] of [[x - r, 0], [-x + r, Math.PI / 2]] as const) {
    for (let i = 0; i <= ARC_SEGMENTS; i++) {
      const angle = start + (i / ARC_SEGMENTS) * (Math.PI / 2);
      points.push([cx + r * Math.cos(angle), y - r + r * Math.sin(angle)]);
    }
  }
  return own(own(new module.CrossSection([points], 'Positive')).simplify(SIMPLIFY));
}

/** The compartment box: the organiser's square tray, or a box with rounded back
 * corners whose grid dividers are clipped to the inside. Centred on X/Y, floor on Z = 0. */
export function boxSolid(module: ManifoldModule, p: NameOrganiserParameters, own: Own): Manifold {
  const tray = toTray(p);
  // A radius shrunk below the smallest buildable arc gives the square box.
  const radius = effectiveCornerRadius(p);
  if (radius > 0) return roundedBackBox(module, p, radius, own);
  const box = trayWithWallsSolid(module, tray, resolveGrid(tray), own);
  return isPlateInset(p) ? own(own(box.add(pocketFrame(module, p, own))).simplify(SIMPLIFY)) : box;
}

/** A sunk plate's pocket on the square box: the side walls and floor carried forward
 * of the front wall by the plate thickness, square at the front corners. A U-shape
 * seen from the front (sides one wall wide, the lip one wall tall on the letter lift),
 * open on top and at the front. It reaches OVERLAP into the solid front wall so the
 * two fuse. Built from axis-aligned cubes so its outside faces land exactly on the
 * box's: faces a hair apart leave slivers that collapse in Float32 STL. */
function pocketFrame(module: ManifoldModule, p: NameOrganiserParameters, own: Own): Manifold {
  const { length, width: depth, height, wallThickness: wall } = toTray(p);
  const reach = p.plateThickness + OVERLAP, y = -depth / 2 + OVERLAP - reach / 2, lip = pocketLip(p);
  const bar = (x: number, width: number, z: number, tall: number) => own(own(module.Manifold.cube([width, reach, tall], true)).translate([x, y, z + tall / 2]));
  return own(module.Manifold.union([bar(-(length - wall) / 2, wall, 0, height), bar((length - wall) / 2, wall, 0, height), bar(0, length, 0, lip)]));
}

/** The sunk plate's pocket as a cut: inside the side walls, above the lip, reaching
 * past the front and the rim, its back on the front wall's outside face. */
function pocketCut(module: ManifoldModule, p: NameOrganiserParameters, own: Own): Manifold {
  const { length, width: depth, height, wallThickness: wall } = toTray(p);
  const lip = pocketLip(p), reach = p.plateThickness + 1, tall = height - lip + 1;
  return own(own(module.Manifold.cube([length - 2 * wall, reach, tall], true)).translate([0, -depth / 2 - reach / 2, lip + tall / 2]));
}

/** A square front for the plate to cover, rounded back corners. */
function roundedBackBox(module: ManifoldModule, p: NameOrganiserParameters, radius: number, own: Own): Manifold {
  const tray = toTray(p);
  const walls = resolveGrid(tray);
  const { length, width: depth, height, wallThickness: wall, floorThickness: floor } = tray;
  // A sunk plate's box reaches forward by the plate thickness, less its pocket, so
  // its sides stay single flat faces.
  const inset = isPlateInset(p);
  const outer = roundedBackFootprint(module, length, depth, radius, own, inset ? p.plateThickness : 0);
  const inner = roundedBackFootprint(module, length - 2 * wall, depth - 2 * wall, Math.max(MIN_INNER_RADIUS, radius - wall), own);
  let shell = own(own(outer.extrude(height)).subtract(own(own(inner.extrude(height)).translate([0, 0, floor]))));
  if (inset) shell = own(shell.subtract(pocketCut(module, p, own)));
  const parts: Manifold[] = [shell];
  if (walls.length) {
    // Divider footprints in the organiser's inner-rectangle coordinates, clipped
    // to the inside grown slightly so ends overlap (fuse into) the walls.
    const ox = -length / 2 + wall, oy = -depth / 2 + wall;
    const footprints = walls.map(({ start: a, end: b, thickness }) => {
      const alongX = a.y === b.y;
      const x0 = alongX ? Math.min(a.x, b.x) - OVERLAP : a.x - thickness / 2, x1 = alongX ? Math.max(a.x, b.x) + OVERLAP : a.x + thickness / 2;
      const y0 = alongX ? a.y - thickness / 2 : Math.min(a.y, b.y) - OVERLAP, y1 = alongX ? a.y + thickness / 2 : Math.max(a.y, b.y) + OVERLAP;
      return own(new module.CrossSection([[[ox + x0, oy + y0], [ox + x1, oy + y0], [ox + x1, oy + y1], [ox + x0, oy + y1]]], 'Positive'));
    });
    const clip = own(own(inner.offset(OVERLAP, 'Round', 2, ARC_SEGMENTS * 4)).simplify(SIMPLIFY));
    const dividers = own(own(own(module.CrossSection.union(footprints)).intersect(clip)).simplify(SIMPLIFY));
    // Full-height dividers stop DIVIDER_DROP below the rim: a divider top exactly
    // level with a curved wall top leaves collapsing slivers where they meet.
    const rise = Math.min(walls[0].heightAboveFloor, height - floor - DIVIDER_DROP);
    parts.push(own(own(dividers.extrude(rise + OVERLAP)).translate([0, 0, floor - OVERLAP])));
  }
  return parts.length === 1 ? parts[0] : own(module.Manifold.union(parts));
}
