import type { Manifold } from 'manifold-3d';
import type { ManifoldModule } from '../../geometry/manifold';
import { extractMesh } from '../../geometry/mesh';
import type { GeometryMesh } from '../../geometry/types';
import { outlinePoints } from '../storage-box/outline';
import { boxWalls, toStorageBoxParameters } from './convert';
import type { Box } from './model';
import { LEAF } from './spaces';

/** Hidden overlap of dividers into the floor and walls, as in the organiser tray. */
const OVERLAP = 0.05;
/** Full-height dividers stop this far below the rim (mm): a divider top level with a
 * curved wall top leaves collapsing slivers where they meet. Invisible. */
const DIVIDER_DROP = 0.05;
/** Drops near-duplicate points that would collapse in a Float32 STL. */
const SIMPLIFY = 0.001;

/** A rounded box with compartments: the Storage Box shell, its walls clipped to the
 * curved inside (as the name organiser's rounded-back box clips its grid). Centred on X/Y, floor on Z = 0. */
export function buildRoundedTray(module: ManifoldModule, box: Box): GeometryMesh {
  const allocated: { delete(): void }[] = [];
  const own = <T extends { delete(): void }>(value: T): T => { allocated.push(value); return value; };
  try {
    const { width, depth, height, wallThickness: wall, floorThickness: floor } = box;
    // The Storage Box outline: its walls are the box's sides.
    const outer = own(new module.CrossSection([outlinePoints(toStorageBoxParameters({ ...box, spaces: LEAF }))], 'Positive'));
    const cavity = own(outer.offset(-wall, 'Miter', 10));
    const shell = own(own(outer.extrude(height)).subtract(own(own(cavity.extrude(height)).translate([0, 0, floor]))));
    const walls = boxWalls(box);
    if (!walls.length) return extractMesh(shell);
    // Divider footprints from the inside front-left corner, each end carried into the walls.
    const ox = -width / 2 + wall, oy = -depth / 2 + wall;
    const footprints = walls.map(({ start: a, end: b, thickness }) => {
      const alongX = a.y === b.y;
      const x0 = alongX ? Math.min(a.x, b.x) - OVERLAP : a.x - thickness / 2, x1 = alongX ? Math.max(a.x, b.x) + OVERLAP : a.x + thickness / 2;
      const y0 = alongX ? a.y - thickness / 2 : Math.min(a.y, b.y) - OVERLAP, y1 = alongX ? a.y + thickness / 2 : Math.max(a.y, b.y) + OVERLAP;
      return own(new module.CrossSection([[[ox + x0, oy + y0], [ox + x1, oy + y0], [ox + x1, oy + y1], [ox + x0, oy + y1]]], 'Positive'));
    });
    const clip = own(own(cavity.offset(OVERLAP, 'Round')).simplify(SIMPLIFY));
    const dividers = own(own(own(module.CrossSection.union(footprints)).intersect(clip)).simplify(SIMPLIFY));
    const rise = Math.min(walls[0].heightAboveFloor, height - floor - DIVIDER_DROP);
    const raised: Manifold = own(own(dividers.extrude(rise + OVERLAP)).translate([0, 0, floor - OVERLAP]));
    return extractMesh(own(module.Manifold.union([shell, raised])));
  } finally {
    for (let i = allocated.length - 1; i >= 0; i--) allocated[i].delete();
  }
}
