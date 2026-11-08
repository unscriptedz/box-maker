import { describe, expect, it } from 'vitest';
import { Ray, Vector3 } from 'three';
import { dividerDragPlane, surfaceAtPoint } from '../src/components/viewport-editing';
import { boxSurfaces } from '../src/generators/box/viewport-editing';
import { DEFAULT_BOX } from '../src/generators/box/parameters';

describe('3D picking and world-space dragging', () => {
  it('selects each clicked outer side separately and ignores the floor', () => {
    // The default box: 180 × 120 × 35 mm with 2.4 mm walls, centred on the origin.
    const surfaces = boxSurfaces(DEFAULT_BOX, 'size');
    expect(surfaceAtPoint(surfaces, new Vector3(0, -60, 20), new Vector3(0, -1, 0))?.id).toBe('side-front');
    expect(surfaceAtPoint(surfaces, new Vector3(0, 60, 20), new Vector3(0, 1, 0))?.id).toBe('side-back');
    expect(surfaceAtPoint(surfaces, new Vector3(-90, 0, 20), new Vector3(-1, 0, 0))?.id).toBe('side-left');
    expect(surfaceAtPoint(surfaces, new Vector3(90, 0, 20), new Vector3(1, 0, 0))?.id).toBe('side-right');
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
