import type { ManifoldModule } from '../../geometry/manifold';
import { extractMesh } from '../../geometry/mesh';
import type { DividerWall, OrganiserParameters, TrayDimensions } from './parameters';
import { lowestSideHeight, resolveGrid, sideHeight, validateTray } from './layout';
import { TRAY_SIDES } from './parameters';

/** Grid-independent CAD: planar endpoints and physical height are separate.
 * A future custom layout can feed this function without changing the solid builder.
 */
export function buildTrayWithWalls(module: ManifoldModule, p: TrayDimensions, walls: readonly DividerWall[]) {
  const allocated: { delete(): void }[] = [];
  const own = <T extends { delete(): void }>(value: T): T => { allocated.push(value); return value; };
  try {
    const solid = trayWithWallsSolid(module, p, walls, own);
    // Stepped-side booleans can leave collinear vertices on shared top faces.
    // Remove these using Manifold's own accumulated operation tolerance before
    // Float32 conversion. Uniform legacy trays retain their original mesh path.
    return extractMesh(p.sideHeights ? own(solid.simplify()) : solid);
  } finally {
    for (let i = allocated.length - 1; i >= 0; i--) allocated[i].delete();
  }
}

/** The validated tray solid before extraction, so other generators can cut
 * into it. Every Manifold object is registered with `own` for the caller to delete. */
export function trayWithWallsSolid(module: ManifoldModule, p: TrayDimensions, walls: readonly DividerWall[], own: <T extends { delete(): void }>(value: T) => T) {
  const errors = validateTray(p);
  if (errors.length) throw new Error(errors.join(' '));
  const innerLength = p.length - 2 * p.wallThickness;
  const innerWidth = p.width - 2 * p.wallThickness;
  const ids = new Set<string>();
  for (const wall of walls) {
    const { start: a, end: b, thickness, heightAboveFloor } = wall;
    const values = [a.x, a.y, b.x, b.y, thickness, heightAboveFloor];
    if (!wall.id || ids.has(wall.id) || !values.every(Number.isFinite)) throw new Error('Each divider needs a unique identity and finite millimetre measurements.');
    ids.add(wall.id);
    const alongX = a.y === b.y && a.x !== b.x;
    const alongY = a.x === b.x && a.y !== b.y;
    if (!alongX && !alongY) throw new Error('Dividers must run along the tray length or width and have a nonzero length.');
    if (thickness < 0.6 || thickness > 100 || heightAboveFloor < 0.6 || heightAboveFloor > lowestSideHeight(p) - p.floorThickness + 1e-9) throw new Error('Divider thickness or height is outside the tray limits.');
    if ([a, b].some(({ x, y }) => x < 0 || x > innerLength || y < 0 || y > innerWidth)
      || (alongX && (a.y - thickness / 2 < 0 || a.y + thickness / 2 > innerWidth))
      || (alongY && (a.x - thickness / 2 < 0 || a.x + thickness / 2 > innerLength))) throw new Error('A divider falls outside the inside of the tray.');
  }
  {
    const shellHeight = lowestSideHeight(p);
    const outer = own(module.Manifold.cube([p.length, p.width, shellHeight], true));
    const raisedOuter = own(outer.translate([0, 0, shellHeight / 2]));
    const voidAtOrigin = own(module.Manifold.cube([innerLength, innerWidth, shellHeight], true));
    const cavity = own(voidAtOrigin.translate([0, 0, p.floorThickness + shellHeight / 2]));
    const shell = own(raisedOuter.subtract(cavity));
    const parts = [shell];
    const floorOverlap = Math.min(0.05, p.floorThickness / 2);
    const sideOverlap = Math.min(0.05, p.wallThickness / 2);
    for (const side of TRAY_SIDES) {
      const height = sideHeight(p, side);
      if (height <= shellHeight) continue;
      const alongX = side === 'front' || side === 'back';
      const extensionHeight = height - shellHeight + floorOverlap;
      const extension = own(module.Manifold.cube([alongX ? p.length : p.wallThickness, alongX ? p.wallThickness : p.width, extensionHeight], true));
      const x = side === 'left' ? (-p.length + p.wallThickness) / 2 : side === 'right' ? (p.length - p.wallThickness) / 2 : 0;
      const y = side === 'front' ? (-p.width + p.wallThickness) / 2 : side === 'back' ? (p.width - p.wallThickness) / 2 : 0;
      parts.push(own(extension.translate([x, y, height - extensionHeight / 2])));
    }
    const byHeight = new Map<number, InstanceType<ManifoldModule['CrossSection']>[]>();
    for (const wall of walls) {
      const { start: a, end: b, thickness, heightAboveFloor } = wall;
      const alongX = a.y === b.y;
      let x0 = alongX ? Math.min(a.x, b.x) : a.x - thickness / 2;
      let x1 = alongX ? Math.max(a.x, b.x) : a.x + thickness / 2;
      let y0 = alongX ? a.y - thickness / 2 : Math.min(a.y, b.y);
      let y1 = alongX ? a.y + thickness / 2 : Math.max(a.y, b.y);
      // A boundary connection penetrates the shell rather than depending on
      // independently computed coincident faces. Usable dimensions stay exact.
      if (alongX && x0 === 0) x0 -= sideOverlap;
      if (alongX && x1 === innerLength) x1 += sideOverlap;
      if (!alongX && y0 === 0) y0 -= sideOverlap;
      if (!alongX && y1 === innerWidth) y1 += sideOverlap;
      const ox = -p.length / 2 + p.wallThickness, oy = -p.width / 2 + p.wallThickness;
      const footprint = own(new module.CrossSection([[
        [ox + x0, oy + y0], [ox + x1, oy + y0], [ox + x1, oy + y1], [ox + x0, oy + y1],
      ]], 'Positive'));
      const group = byHeight.get(heightAboveFloor) ?? [];
      group.push(footprint);
      byHeight.set(heightAboveFloor, group);
    }
    // Resolve coplanar crossings in 2D before tessellation. Equal-height walls
    // form one extrusion; future height overrides form additional groups.
    for (const [height, footprints] of byHeight) {
      const section = own(module.CrossSection.union(footprints));
      const atOrigin = own(section.extrude(height + floorOverlap));
      parts.push(own(atOrigin.translate([0, 0, p.floorThickness - floorOverlap])));
    }
    return parts.length === 1 ? shell : own(module.Manifold.union(parts));
  }
}

export function buildOrganiser(module: ManifoldModule, p: OrganiserParameters) {
  const walls = resolveGrid(p);
  return buildTrayWithWalls(module, p, walls);
}
