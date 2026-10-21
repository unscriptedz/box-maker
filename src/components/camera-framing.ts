import { Box3, MathUtils, PerspectiveCamera, Vector3 } from 'three';

export const DEFAULT_VIEW_DIRECTION = new Vector3(1.28, -1.6, 1.4).normalize();

export function boundsCorners(bounds: Box3): Vector3[] {
  return [bounds.min.x, bounds.max.x].flatMap((x) =>
    [bounds.min.y, bounds.max.y].flatMap((y) =>
      [bounds.min.z, bounds.max.z].map((z) => new Vector3(x, y, z))));
}

/** Fit projected bounds rather than a sphere. This changes only the camera. */
export function calculateCameraFrame(bounds: Box3, verticalFov: number, aspect: number, viewDirection = DEFAULT_VIEW_DIRECTION) {
  const center = bounds.getCenter(new Vector3());
  const radius = Math.max(bounds.getSize(new Vector3()).length() / 2, .001);
  const backward = viewDirection.lengthSq() > 0 ? viewDirection.clone().normalize() : DEFAULT_VIEW_DIRECTION.clone();
  const right = new Vector3(0, 0, 1).cross(backward);
  // Match Three.js's Z-up lookAt basis, including a view directly down Z.
  if (right.lengthSq() === 0) right.set(0, 1, 0);
  right.normalize();
  const up = backward.clone().cross(right).normalize();
  const tanVertical = Math.tan(MathUtils.degToRad(verticalFov / 2));
  const tanHorizontal = tanVertical * Math.max(aspect, .001);
  const padding = 1.12;
  let distance = .01;
  for (const corner of boundsCorners(bounds)) {
    const relative = corner.sub(center);
    const depth = relative.dot(backward);
    distance = Math.max(distance, depth + Math.abs(relative.dot(right)) * padding / tanHorizontal, depth + Math.abs(relative.dot(up)) * padding / tanVertical);
  }
  return {
    center, radius, distance,
    position: center.clone().addScaledVector(backward, distance),
    near: Math.max(.01, (distance - radius) * .1),
    far: Math.max(1000, distance + radius * 10),
  };
}

export function significantSizeChange(previous: Vector3, next: Vector3): boolean {
  return (['x', 'y', 'z'] as const).some((axis) => {
    const before = Math.max(previous[axis], .001), after = Math.max(next[axis], .001);
    return after / before > 1.75 || before / after > 1.75;
  });
}

export function boundsAreInFrame(bounds: Box3, camera: PerspectiveCamera): boolean {
  camera.updateMatrixWorld(true);
  return boundsCorners(bounds).every((corner) => {
    const point = corner.project(camera);
    return Math.abs(point.x) <= .94 && Math.abs(point.y) <= .94 && point.z >= -1 && point.z <= 1;
  });
}
