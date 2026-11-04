import assert from 'node:assert/strict';

/** Independent check of the serialized Float32 STL, without the CAD engine. */
/** Pass the expected number of separate pieces for multi-island parts such as face-down letters. */
export function inspectStl(buffer: ArrayBuffer | Uint8Array, options: { components?: number } = {}) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.ok(bytes.length >= 84, 'STL header');
  const triangles = view.getUint32(80, true);
  assert.equal(bytes.length, 84 + triangles * 50, 'STL record count');
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const vertices = new Map<string, number>();
  const edges = new Map<string, { count: number; direction: number }>();
  const parents: number[] = [];
  const root = (id: number): number => {
    while (parents[id] !== id) { parents[id] = parents[parents[id]]; id = parents[id]; }
    return id;
  };
  let volume = 0;
  for (let i = 0; i < triangles; i++) {
    const offset = 84 + i * 50;
    const points = [0, 1, 2].map((corner) => [0, 1, 2].map((axis) => view.getFloat32(offset + 12 + corner * 12 + axis * 4, true)));
    const ids = points.map((point) => {
      assert.ok(point.every(Number.isFinite), 'Finite vertices');
      point.forEach((v, axis) => { min[axis] = Math.min(min[axis], v); max[axis] = Math.max(max[axis], v); });
      const key = point.join(',');
      if (!vertices.has(key)) { const id = vertices.size; vertices.set(key, id); parents.push(id); }
      return vertices.get(key)!;
    });
    assert.equal(new Set(ids).size, 3, 'Distinct triangle vertices');
    const [a, b, c] = points;
    const u = b.map((v, axis) => v - a[axis]), v = c.map((value, axis) => value - a[axis]);
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    assert.ok(Math.hypot(...cross) > 0, 'Nonzero triangle area');
    const normal = [0, 1, 2].map((axis) => view.getFloat32(offset + axis * 4, true));
    assert.ok(Math.abs(Math.hypot(...normal) - 1) < 1e-5, 'Unit normal');
    assert.ok(cross.reduce((sum, value, axis) => sum + value * normal[axis], 0) > 0, 'Consistent normal');
    for (let side = 0; side < 3; side++) {
      const from = ids[side], to = ids[(side + 1) % 3];
      parents[root(to)] = root(from);
      const key = `${Math.min(from, to)},${Math.max(from, to)}`;
      const edge = edges.get(key) ?? { count: 0, direction: 0 };
      edge.count++; edge.direction += from < to ? 1 : -1; edges.set(key, edge);
    }
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  assert.ok([...edges.values()].every(({ count, direction }) => count === 2 && direction === 0), 'Closed, consistently oriented material surface');
  const components = new Set(parents.map((_, id) => root(id))).size;
  assert.equal(components, options.components ?? 1, 'Expected number of connected material surfaces');
  assert.ok(volume > 0, 'Positive signed volume');
  return { triangles, volume, components, size: max.map((value, axis) => value - min[axis]) };
}
