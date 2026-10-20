import type { GeometryMesh } from './types';

/** Binary STL has no unit metadata; coordinates are exported unchanged in mm. */
export function encodeBinaryStl(mesh: GeometryMesh): ArrayBuffer {
  const { positions, indices } = mesh;
  if (!positions.length || positions.length % 3 || !indices.length || indices.length % 3) {
    throw new Error('Cannot export an empty or malformed triangle mesh.');
  }
  const triangleCount = indices.length / 3;
  const buffer = new ArrayBuffer(84 + triangleCount * 50);
  const bytes = new Uint8Array(buffer);
  bytes.set(new TextEncoder().encode('FORMBOX binary STL | coordinates in millimetres | Z up'));
  const view = new DataView(buffer);
  view.setUint32(80, triangleCount, true);

  for (let triangle = 0; triangle < triangleCount; triangle++) {
    const ids = [indices[triangle * 3], indices[triangle * 3 + 1], indices[triangle * 3 + 2]];
    if (ids.some((index) => index * 3 + 2 >= positions.length)) {
      throw new Error('Cannot export a mesh with invalid vertex indices.');
    }
    const vertices = ids.map((index) => [positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2]]);
    if (vertices.some((vertex) => vertex.some((coordinate) => !Number.isFinite(coordinate)))) {
      throw new Error('Cannot export non-finite coordinates.');
    }
    const [a, b, c] = vertices;
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const length = Math.hypot(...normal);
    if (length <= 0 || !Number.isFinite(length)) {
      throw new Error('Cannot export a degenerate triangle.');
    }
    let offset = 84 + triangle * 50;
    for (const component of normal) {
      view.setFloat32(offset, component / length, true);
      offset += 4;
    }
    for (const vertex of vertices) {
      for (const coordinate of vertex) {
        view.setFloat32(offset, coordinate, true);
        offset += 4;
      }
    }
    view.setUint16(offset, 0, true);
  }
  return buffer;
}
