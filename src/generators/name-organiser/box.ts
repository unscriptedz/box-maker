import type { Manifold } from 'manifold-3d';
import type { ManifoldModule } from '../../geometry/manifold';
import { resolveGrid } from '../storage-organiser/layout';
import { trayWithWallsSolid } from '../storage-organiser/generate';
import { toTray } from './layout';
import type { NameOrganiserParameters } from './parameters';

type CrossSection = InstanceType<ManifoldModule['CrossSection']>;
type Own = <T extends { delete(): void }>(value: T) => T;

const SEGMENTS = 96;
/** Hidden overlap of dividers into the floor and walls, as in the organiser tray. */
const OVERLAP = 0.05;
/** Rounded boxes keep full-height dividers this far below the rim (mm); invisible. */
const DIVIDER_DROP = 0.05;

/** A stadium: a rectangle with half-circle ends of radius depth / 2 (a circle when length = depth). */
export function stadium(module: ManifoldModule, length: number, depth: number, own: Own): CrossSection {
  const radius = depth / 2, reach = Math.max(0, length / 2 - radius);
  if (reach === 0) return own(module.CrossSection.circle(radius, SEGMENTS));
  const ends = [-reach, reach].map((x) => own(own(module.CrossSection.circle(radius, SEGMENTS)).translate([x, 0])));
  return own(module.CrossSection.hull(ends));
}

/** The compartment box: the organiser's square tray, or a rounded-end box whose
 * grid dividers are clipped to the rounded inside. Centred on X/Y, floor on Z = 0. */
export function boxSolid(module: ManifoldModule, p: NameOrganiserParameters, own: Own): Manifold {
  const tray = toTray(p);
  const rounded = p.frontStyle === 'plaque' && p.boxShape === 'rounded';
  return rounded ? roundedBox(module, p, own) : trayWithWallsSolid(module, tray, resolveGrid(tray), own);
}

function roundedBox(module: ManifoldModule, p: NameOrganiserParameters, own: Own): Manifold {
  const tray = toTray(p);
  const walls = resolveGrid(tray);
  const { length, width: depth, height, wallThickness: wall, floorThickness: floor } = tray;
  const outer = stadium(module, length, depth, own);
  const inner = own(outer.offset(-wall, 'Round', 2, SEGMENTS));
  const parts: Manifold[] = [own(own(outer.extrude(height)).subtract(own(own(inner.extrude(height)).translate([0, 0, floor]))))];
  if (walls.length) {
    // Divider footprints in the organiser's inner-rectangle coordinates, clipped
    // to the rounded inside grown slightly so ends overlap the walls.
    const ox = -length / 2 + wall, oy = -depth / 2 + wall;
    const footprints = walls.map(({ start: a, end: b, thickness }) => {
      const alongX = a.y === b.y;
      const x0 = alongX ? Math.min(a.x, b.x) - OVERLAP : a.x - thickness / 2, x1 = alongX ? Math.max(a.x, b.x) + OVERLAP : a.x + thickness / 2;
      const y0 = alongX ? a.y - thickness / 2 : Math.min(a.y, b.y) - OVERLAP, y1 = alongX ? a.y + thickness / 2 : Math.max(a.y, b.y) + OVERLAP;
      return own(new module.CrossSection([[[ox + x0, oy + y0], [ox + x1, oy + y0], [ox + x1, oy + y1], [ox + x0, oy + y1]]], 'Positive'));
    });
    const clip = own(inner.offset(OVERLAP, 'Round', 2, SEGMENTS));
    const dividers = own(own(module.CrossSection.union(footprints)).intersect(clip));
    // Full-height dividers stop DIVIDER_DROP below the rim: a divider top exactly
    // level with a curved wall top leaves collapsing slivers where they meet.
    const rise = Math.min(walls[0].heightAboveFloor, height - floor - DIVIDER_DROP);
    parts.push(own(own(dividers.extrude(rise + OVERLAP)).translate([0, 0, floor - OVERLAP])));
  }
  return parts.length === 1 ? parts[0] : own(module.Manifold.union(parts));
}
