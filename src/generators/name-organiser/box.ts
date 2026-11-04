import type { Manifold } from 'manifold-3d';
import type { ManifoldModule } from '../../geometry/manifold';
import { resolveGrid } from '../storage-organiser/layout';
import { trayWithWallsSolid } from '../storage-organiser/generate';
import { isCloudBox, toTray } from './layout';
import type { NameOrganiserParameters } from './parameters';
import { plateOutline } from './plate-outline';
import type { Point2 } from '../../geometry/types';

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

/** Rim bump centres sit this share of the radius below the rim, so each bump
 * rises three quarters of its radius and its sides meet the rim steeply. */
const RIM_SINK = 0.25;
/** Bumps are spaced about this many radii apart, evenly on each side. */
const RIM_SPACING = 1.7;
/** Bumps sit this far inside every wall face (mm); invisible, but never coplanar. */
const RIM_INSET = 0.02;
const RIM_SIMPLIFY = 0.001;
/** Rounded walls are 96-gons; their inscribed radius is up to 0.02 mm smaller, so
 * the rounded trim sits 0.1 mm inside, clear of every wall facet and of the
 * dividers' 0.05 mm overlap into the wall. */
const ROUND_TRIM_INSET = 0.1;
const TRIM_SEGMENTS = 383;

interface WallPath {
  point(t: number): [number, number];
  normal(t: number): number;
  length: number;
  /** A square box's own wall rectangle [x0, y0, x1, y1]; bumps are trimmed to it so none spill round a corner. */
  wall?: [number, number, number, number];
}

/** Wall centrelines of the chosen sides (never the front), each parameterised 0..1. */
function rimPaths(p: NameOrganiserParameters, length: number, depth: number, wall: number, rounded: boolean): WallPath[] {
  const paths: WallPath[] = [];
  const line = (x0: number, y0: number, x1: number, y1: number, normal: number, own?: WallPath['wall']): WallPath => ({
    point: (t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t], normal: () => normal, length: Math.hypot(x1 - x0, y1 - y0), wall: own,
  });
  if (!rounded) {
    const [hx, hy] = [length / 2, depth / 2];
    if (p.rimCloud.back) paths.push(line(-hx, hy - wall / 2, hx, hy - wall / 2, 90, [-hx, hy - wall, hx, hy]));
    // Each corner belongs to one bump: when the back has bumps, its corner bump
    // covers the corner square and the side walls stop short of it, because two
    // crossed cylinders meeting in one corner leave collapsing slivers.
    const sideTop = p.rimCloud.back ? hy - wall : hy;
    if (p.rimCloud.left) paths.push(line(-hx + wall / 2, -hy, -hx + wall / 2, hy, 180, [-hx, -hy, -hx + wall, sideTop]));
    if (p.rimCloud.right) paths.push(line(hx - wall / 2, -hy, hx - wall / 2, hy, 0, [hx - wall, -hy, hx, sideTop]));
    return paths;
  }
  const radius = depth / 2, reach = Math.max(0, length / 2 - radius), centre = radius - wall / 2;
  const arc = (cx: number, from: number, to: number): WallPath => ({
    point: (t) => { const a = (from + (to - from) * t) * Math.PI / 180; return [cx + centre * Math.cos(a), centre * Math.sin(a)]; },
    normal: (t) => from + (to - from) * t, length: Math.PI * centre * Math.abs(to - from) / 180,
  });
  if (p.rimCloud.back && reach > 0) paths.push(line(-reach, centre, reach, centre, 90));
  if (p.rimCloud.left) paths.push(arc(-reach, 90, 270));
  if (p.rimCloud.right) paths.push(arc(reach, -90, 90));
  return paths;
}

/** Cloud bumps along the chosen rims, trimmed to the wall ring so they never
 * reach into the compartments or past the outside of the box. */
function rimBumps(module: ManifoldModule, p: NameOrganiserParameters, outer: CrossSection, inner: CrossSection, dims: { length: number; depth: number; height: number; wall: number }, rounded: boolean, own: Own): Manifold | null {
  const r = p.rimBumpSize;
  const paths = rimPaths(p, dims.length, dims.depth, dims.wall, rounded);
  if (!paths.length) return null;
  const top = dims.height + r + 1;
  // Bumps stay inside every wall face: faces coplanar with the walls would leave
  // duplicate points in the Float32 STL. Rounded walls are trimmed by a finer,
  // odd-sided outline (TRIM_SEGMENTS, prime) so bump meeting points can never
  // land exactly on one of the wall's facet corners.
  const radius = dims.depth / 2, reach = Math.max(0, dims.length / 2 - radius);
  const trimStadium = (r0: number) => {
    const ends = (reach > 0 ? [-reach, reach] : [0]).map((x) => own(own(module.CrossSection.circle(r0, TRIM_SEGMENTS)).translate([x, 0])));
    return ends.length === 1 ? ends[0] : own(module.CrossSection.hull(ends));
  };
  const ring = rounded
    ? own(own(trimStadium(radius - ROUND_TRIM_INSET).extrude(top)).subtract(own(own(trimStadium(radius - dims.wall + ROUND_TRIM_INSET).extrude(top + 2)).translate([0, 0, -1]))))
    : own(own(own(outer.offset(-RIM_INSET, 'Miter', 2, SEGMENTS)).extrude(top)).subtract(own(own(own(inner.offset(RIM_INSET, 'Miter', 2, SEGMENTS)).extrude(top + 2)).translate([0, 0, -1]))));
  const sides: Manifold[] = [];
  for (const path of paths) {
    const bumps: Manifold[] = [];
    const count = Math.max(1, Math.round(path.length / (RIM_SPACING * r)));
    for (let i = 0; i <= count; i++) {
      const [x, y] = path.point(i / count);
      // Just longer than the wall is thick, so the trim cuts both faces cleanly.
      const cylinder = own(module.Manifold.cylinder(dims.wall + 0.2, r, r, SEGMENTS / 2, true));
      const aligned = own(own(cylinder.rotate([90, 0, 0])).rotate([0, 0, path.normal(i / count) - 90]));
      bumps.push(own(aligned.translate([x, y, dims.height - RIM_SINK * r])));
    }
    // A square wall trims to its own rectangle; a rounded box to the whole wall ring.
    const [x0, y0, x1, y1] = path.wall ?? [0, 0, 0, 0];
    const trim = path.wall
      ? own(own(new module.CrossSection([[[x0 + RIM_INSET, y0 + RIM_INSET], [x1 - RIM_INSET, y0 + RIM_INSET], [x1 - RIM_INSET, y1 - RIM_INSET], [x0 + RIM_INSET, y1 - RIM_INSET]]], 'Positive')).extrude(top))
      : ring;
    sides.push(own(own(module.Manifold.union(bumps)).intersect(trim)));
  }
  return sides.length === 1 ? sides[0] : own(module.Manifold.union(sides));
}

/** The compartment box: the organiser's square tray, or a rounded-end box whose
 * grid dividers are clipped to the rounded inside, with cloud bumps on the
 * chosen rims. Centred on X/Y, floor on Z = 0. */
export function boxSolid(module: ManifoldModule, p: NameOrganiserParameters, own: Own): Manifold {
  if (isCloudBox(p)) return cloudBox(module, p, own);
  const tray = toTray(p);
  const { length, width: depth, height, wallThickness: wall } = tray;
  const rounded = p.frontStyle === 'plaque' && p.boxShape === 'rounded';
  const body = rounded ? roundedBox(module, p, own) : trayWithWallsSolid(module, tray, resolveGrid(tray), own);
  if (!p.rimCloud.back && !p.rimCloud.left && !p.rimCloud.right) return body;
  const outer = rounded ? stadium(module, length, depth, own) : own(new module.CrossSection([[[-length / 2, -depth / 2], [length / 2, -depth / 2], [length / 2, depth / 2], [-length / 2, depth / 2]]], 'Positive'));
  const inner = own(outer.offset(-wall, rounded ? 'Round' : 'Miter', 2, SEGMENTS));
  const bumps = rimBumps(module, p, outer, inner, { length, depth, height, wall }, rounded, own);
  // Neighbouring bumps can meet exactly on a facet corner of the wall; merge
  // points closer than 1 µm so no feature collapses in the Float32 STL.
  return bumps ? own(own(body.add(bumps)).simplify(RIM_SIMPLIFY)) : body;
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

/** A cloud box sits this far inside the plate at each end, so their edges never graze (mm). */
const FOOTPRINT_INSET = 0.5;
/** Footprint bump tips stay this far inside the stadium (mm). */
const TIP_GAP = 0.3;
/** The rectangle carrying the outline to the desk reaches this far into the plate (mm). */
const BASE_REACH = 0.5;
const BASE_INSET = 0.3;
/** Footprint bumps are spaced about this many radii apart. */
const FOOTPRINT_SPACING = 1.5;
/** Valley softening of the footprint, as a share of the bump radius. */
const FOOTPRINT_SOFTEN = 0.3;

/** A stadium footprint with a straight front for the plate, and rounded bumps
 * (radius rimBumpSize) along the chosen sides, kept inside length × depth. */
export function cloudFootprint(module: ManifoldModule, p: NameOrganiserParameters, length: number, depth: number, own: Own): CrossSection {
  const base = stadium(module, length, depth, own);
  const { back, left, right } = p.rimCloud;
  if (!back && !left && !right) return base;
  // Bump tips stay TIP_GAP inside the stadium: a tip exactly touching its edge
  // would leave near-duplicate points in the Float32 STL.
  const r = p.rimBumpSize, radius = depth / 2, reach = Math.max(0, length / 2 - radius), centre = radius - r - TIP_GAP;
  const centres: Point2[] = [];
  const place = (span: number, at: (t: number) => Point2) => {
    const count = Math.max(1, Math.round(span / (FOOTPRINT_SPACING * r)));
    for (let i = 0; i <= count; i++) centres.push(at(i / count));
  };
  if (back && reach > 0) place(2 * reach, (t) => [-reach + 2 * reach * t, centre]);
  const arc = (cx: number, from: number, to: number) => place(Math.PI * centre, (t) => {
    const a = (from + (to - from) * t) * Math.PI / 180;
    return [cx + centre * Math.cos(a), centre * Math.sin(a)];
  });
  if (left) arc(-reach, 90, 270);
  if (right) arc(reach, -90, 90);
  const rect = (x0: number, y0: number, x1: number, y1: number) => own(new module.CrossSection([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]], 'Positive'));
  const far = length + depth;
  // Unchosen sides and the front keep the plain stadium edge.
  const keep = [rect(-reach, -far, reach, 0), ...(back ? [] : [rect(-reach, 0, reach, far)]), ...(left ? [] : [rect(-far, -far, -reach, far)]), ...(right ? [] : [rect(reach, -far, far, far)])]
    .map((region) => own(base.intersect(region)));
  const circles = centres.map(([x, y]) => own(own(module.CrossSection.circle(r, SEGMENTS)).translate([x, y])));
  const bumpy = own(module.CrossSection.union([own(base.offset(-r - TIP_GAP, 'Round', 2, SEGMENTS)), ...circles, ...keep]));
  const soften = FOOTPRINT_SOFTEN * r;
  // A closing never leaves the convex stadium, so no trim against it is needed.
  return own(own(own(bumpy.offset(soften, 'Round', 2, SEGMENTS)).offset(-soften, 'Round', 2, SEGMENTS)).simplify(RIM_SIMPLIFY));
}

/** A box shaped like its plate: the footprint (straight front, cloud sides)
 * extruded up, cut by the plate's own outline extruded front to back, so every
 * wall and divider top follows the plate's cloud. */
function cloudBox(module: ManifoldModule, p: NameOrganiserParameters, own: Own): Manifold {
  const plate = plateOutline(module, p, own);
  const tray = { ...toTray(p), length: plate.width - 2 * FOOTPRINT_INSET };
  const walls = resolveGrid(tray);
  const { length, width: depth, wallThickness: wall, floorThickness: floor } = tray;
  const top = p.letterLift + plate.height;
  const footprint = cloudFootprint(module, p, length, depth, own);
  // The plate's outline at the letter lift, carried down past the desk by a
  // rectangle under its straight bottom edge (a shifted copy could graze itself).
  const lifted = own(plate.outline.translate([0, p.letterLift]));
  // Measure the plate's straight bottom edge and keep the rectangle BASE_INSET
  // inside it, so no rectangle corner lands on the plate's curved corners.
  const bottom = own(lifted.intersect(own(new module.CrossSection([[[-1e4, p.letterLift - 1], [1e4, p.letterLift - 1], [1e4, p.letterLift + 0.01], [-1e4, p.letterLift + 0.01]]], 'Positive')))).bounds();
  const [x0, x1] = [bottom.min[0] + BASE_INSET, bottom.max[0] - BASE_INSET];
  const base = own(new module.CrossSection([[[x0, -1], [x1, -1], [x1, p.letterLift + BASE_REACH], [x0, p.letterLift + BASE_REACH]]], 'Positive'));
  const silhouette = own(own(module.CrossSection.union([lifted, base])).simplify(RIM_SIMPLIFY));
  // Extrude the silhouette along +Z, then turn it so it runs front to back (Y).
  const prism = (section: CrossSection) => own(own(own(section.extrude(depth + 2)).rotate([90, 0, 0])).translate([0, depth / 2 + 1, 0]));
  // Insetting a bumpy outline leaves points closer than Float32 can separate; merge them.
  const inside = own(own(footprint.offset(-wall, 'Round', 2, SEGMENTS)).simplify(RIM_SIMPLIFY));
  const outer = own(own(footprint.extrude(top + 1)).intersect(prism(silhouette)));
  // The cavity is inset from the silhouette too, so where the plate's outline
  // slopes in at the ends the walls keep their full thickness. A copy of the
  // outline shifted up keeps the cavity open at the top while following its sides.
  const raised = own(lifted.translate([0, plate.height - p.plateBorder]));
  const cavitySilhouette = own(own(own(module.CrossSection.union([silhouette, raised])).offset(-wall, 'Round', 2, SEGMENTS)).simplify(RIM_SIMPLIFY));
  const cavity = own(own(own(inside.extrude(top + 2)).translate([0, 0, floor])).intersect(prism(cavitySilhouette)));
  const parts: Manifold[] = [own(outer.subtract(cavity))];
  if (walls.length) {
    const ox = -length / 2 + wall, oy = -depth / 2 + wall;
    const footprints = walls.map(({ start: a, end: b, thickness }) => {
      const alongX = a.y === b.y;
      const x0 = alongX ? Math.min(a.x, b.x) - OVERLAP : a.x - thickness / 2, x1 = alongX ? Math.max(a.x, b.x) + OVERLAP : a.x + thickness / 2;
      const y0 = alongX ? a.y - thickness / 2 : Math.min(a.y, b.y) - OVERLAP, y1 = alongX ? a.y + thickness / 2 : Math.max(a.y, b.y) + OVERLAP;
      return own(new module.CrossSection([[[ox + x0, oy + y0], [ox + x1, oy + y0], [ox + x1, oy + y1], [ox + x0, oy + y1]]], 'Positive'));
    });
    const clip = own(own(inside.offset(OVERLAP, 'Round', 2, SEGMENTS)).simplify(RIM_SIMPLIFY));
    const dividers = own(own(own(module.CrossSection.union(footprints)).intersect(clip)).simplify(RIM_SIMPLIFY));
    // Divider tops follow the cloud DIVIDER_DROP below the walls' tops (never coplanar).
    const rise = Math.min(walls[0].heightAboveFloor, top - floor);
    const raised = own(own(dividers.extrude(rise + OVERLAP)).translate([0, 0, floor - OVERLAP]));
    parts.push(own(raised.intersect(prism(own(silhouette.translate([0, -DIVIDER_DROP]))))));
  }
  const solid = parts.length === 1 ? parts[0] : own(module.Manifold.union(parts));
  return own(solid.simplify(RIM_SIMPLIFY));
}
