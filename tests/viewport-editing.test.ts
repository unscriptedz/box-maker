import { describe, expect, it } from 'vitest';
import { Ray, Vector3 } from 'three';
import { dividerDragPlane, surfaceAtPoint } from '../src/components/viewport-editing';
import { organiserSurfaces, moveOrganiserSurface } from '../src/generators/storage-organiser/viewport-editing';
import { storageOrganiserDescriptor } from '../src/generators/storage-organiser/parameters';
import { dividerPositions } from '../src/generators/storage-organiser/layout';

describe('3D wall picking and world-space dragging', () => {
  it('maps validated wall bounds and movement to the same editable grid', () => {
    const p = storageOrganiserDescriptor.createDefaultParameters();
    const surfaces = organiserSurfaces(p);
    expect(surfaces.filter((surface) => surface.pickable !== false)).toHaveLength(7);
    const column = surfaces.find(({ id }) => id === 'column-1')!;
    const row = surfaces.find(({ id }) => id === 'row-1')!;
    expect(column.axis).toBe('x'); expect(row.axis).toBe('y');
    expect(column.bounds.min[2]).toBe(2.4); expect(column.bounds.max[2]).toBe(35);
    const moved = moveOrganiserSurface(p, column.id, column.position + 10.123456);
    expect(dividerPositions(moved, 'column')[0]).toBeCloseTo(dividerPositions(p, 'column')[0] + 10.123456, 8);
    expect(dividerPositions(moved, 'row')).toEqual(dividerPositions(p, 'row'));
    expect(moved.layout.dividerHeight).toBe(p.layout.dividerHeight);
  });

  it('selects the clicked face at a divider crossing and selects outer sides separately', () => {
    const surfaces = organiserSurfaces(storageOrganiserDescriptor.createDefaultParameters());
    const column = surfaces[0], row = surfaces[2];
    const point = new Vector3(column.position, row.position, 20);
    expect(surfaceAtPoint(surfaces, point, new Vector3(1, 0, 0))?.id).toBe(column.id);
    expect(surfaceAtPoint(surfaces, point, new Vector3(0, 1, 0))?.id).toBe(row.id);
    expect(surfaceAtPoint(surfaces, new Vector3(0, -60, 20), new Vector3(0, -1, 0))?.id).toBe('side-front');
    expect(surfaceAtPoint(surfaces, new Vector3(0, 0, 0), new Vector3(0, 0, -1))).toBeNull();
  });

  for (const direction of [new Vector3(1, -2, -3), new Vector3(-3, 2, -1), new Vector3(0, 0, -1)]) {
    it.each((direction.x === 0 && direction.y === 0 ? ['x', 'y'] : ['x', 'y', 'z']) as ('x' | 'y' | 'z')[])(`constrains %s dragging after viewing from ${direction.toArray().join(',')}`, (axis) => {
      const anchor = new Vector3(12, 5, 20);
      const plane = dividerDragPlane(direction.normalize(), axis, anchor)!;
      const moved = anchor.clone(); moved[axis] += 25;
      expect(Math.abs(plane.distanceToPoint(moved))).toBeLessThan(1e-10);
      const ray = new Ray(moved.clone().addScaledVector(plane.normal, 100), plane.normal.clone().negate());
      expect(ray.intersectPlane(plane, new Vector3())!.distanceTo(moved)).toBeLessThan(1e-8);
    });
  }
  it('rejects an end-on view where the movement axis has no screen direction', () => {
    expect(dividerDragPlane(new Vector3(1, 0, 0), 'x', new Vector3())).toBeNull();
    expect(dividerDragPlane(new Vector3(0, 0, -1), 'z', new Vector3())).toBeNull();
  });
});
