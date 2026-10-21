import { describe, expect, it } from 'vitest';
import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { boundsAreInFrame, boundsCorners, calculateCameraFrame, DEFAULT_VIEW_DIRECTION, significantSizeChange } from '../src/components/camera-framing';

function cameraFor(bounds: Box3, aspect: number, direction?: Vector3) {
  const frame = calculateCameraFrame(bounds, 35, aspect, direction);
  const camera = new PerspectiveCamera(35, aspect, frame.near, frame.far);
  camera.up.set(0, 0, 1);
  camera.position.copy(frame.position);
  camera.lookAt(frame.center);
  camera.updateMatrixWorld(true);
  return { camera, frame };
}

describe('camera framing, independent of printable geometry', () => {
  for (const dimensions of [[120, 90, 50], [500, 10, 5], [10, 500, 5], [10, 10, 500], [500, 500, 500], [10, 10, 5]]) {
    it.each([.4, 1, 1.8, 3.5])(`fits all corners of ${dimensions.join(' × ')} at aspect %s without clipping`, (aspect) => {
      const [x, y, z] = dimensions;
      const bounds = new Box3(new Vector3(-x / 2, -y / 2, 0), new Vector3(x / 2, y / 2, z));
      const original = bounds.clone();
      const { camera } = cameraFor(bounds, aspect);
      const projected = boundsCorners(bounds).map((corner) => corner.project(camera));
      for (const point of projected) {
        expect(Math.abs(point.x)).toBeLessThan(.9);
        expect(Math.abs(point.y)).toBeLessThan(.9);
        expect(point.z).toBeGreaterThan(-1);
        expect(point.z).toBeLessThan(1);
      }
      // At least one projected dimension uses a substantial share of the view.
      expect(Math.max(...projected.flatMap((p) => [Math.abs(p.x), Math.abs(p.y)]))).toBeGreaterThan(.6);
      expect(boundsAreInFrame(bounds, camera)).toBe(true);
      expect(bounds.equals(original)).toBe(true);
    });
  }

  it.each([new Vector3(0, 0, 1), new Vector3(.00001, -.00001, 1), new Vector3(0, 0, -1), new Vector3(-3, 2, .2)])('preserves an existing view direction, including views near Z', (direction) => {
    const bounds = new Box3(new Vector3(-250, -5, 0), new Vector3(250, 5, 50));
    const { frame, camera } = cameraFor(bounds, .7, direction);
    expect(frame.position.clone().sub(frame.center).normalize().distanceTo(direction.clone().normalize())).toBeLessThan(1e-10);
    expect(boundsAreInFrame(bounds, camera)).toBe(true);
  });

  it('uses more space than the previous bounding-sphere framing for the default model', () => {
    const bounds = new Box3(new Vector3(-60, -45, 0), new Vector3(60, 45, 50));
    const { frame } = cameraFor(bounds, 1.8);
    const oldDistance = frame.radius / Math.sin(35 / 2 * Math.PI / 180) * 1.24;
    expect(frame.distance).toBeLessThan(oldDistance * .85);
    expect(frame.position.clone().sub(frame.center).normalize().distanceTo(DEFAULT_VIEW_DIRECTION)).toBeLessThan(1e-10);
  });

  it('distinguishes small parameter edits from a major change of proportions', () => {
    const before = new Vector3(120, 90, 50);
    expect(significantSizeChange(before, new Vector3(120.1, 90, 50))).toBe(false);
    expect(significantSizeChange(before, before.clone())).toBe(false);
    expect(significantSizeChange(before, new Vector3(120, 90, 500))).toBe(true);
    expect(significantSizeChange(before, new Vector3(10, 90, 50))).toBe(true);
  });
});
