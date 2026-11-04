import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const folder = process.argv.includes('--name-organiser') ? 'name-organiser-stl' : process.argv.includes('--organiser') ? 'organiser-stl' : 'stl';
const directory = new URL(`../validation/${folder}/`, import.meta.url);
const fixtures = JSON.parse(await readFile(new URL('manifest.json', directory), 'utf8'));
const results = [];

for (const fixture of fixtures) {
  const bytes = await readFile(new URL(fixture.file, directory));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.ok(bytes.length >= 84, `${fixture.file}: missing binary STL header`);
  const triangles = view.getUint32(80, true);
  assert.equal(bytes.length, 84 + triangles * 50, `${fixture.file}: incorrect STL length`);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), fixture.sha256, `${fixture.file}: bytes differ from fixture manifest`);
  const vertices = new Map();
  const parents = [];
  const edges = new Map();
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let volume = 0;
  const root = (id) => {
    while (parents[id] !== id) { parents[id] = parents[parents[id]]; id = parents[id]; }
    return id;
  };
  for (let triangle = 0; triangle < triangles; triangle++) {
    const offset = 84 + triangle * 50;
    const normal = [0, 1, 2].map((axis) => view.getFloat32(offset + axis * 4, true));
    const points = [0, 1, 2].map((corner) => [0, 1, 2].map((axis) => view.getFloat32(offset + 12 + corner * 12 + axis * 4, true)));
    const ids = points.map((point) => {
      assert.ok(point.every(Number.isFinite), `${fixture.file}: non-finite vertex`);
      point.forEach((value, axis) => { min[axis] = Math.min(min[axis], value); max[axis] = Math.max(max[axis], value); });
      const key = point.join(',');
      if (!vertices.has(key)) { const id = vertices.size; vertices.set(key, id); parents.push(id); }
      return vertices.get(key);
    });
    assert.equal(new Set(ids).size, 3, `${fixture.file}: repeated triangle vertex`);
    const [a, b, c] = points;
    const u = b.map((value, axis) => value - a[axis]);
    const v = c.map((value, axis) => value - a[axis]);
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    assert.ok(Math.hypot(...cross) > 0, `${fixture.file}: zero-area triangle`);
    assert.ok(Math.abs(Math.hypot(...normal) - 1) < 1e-5, `${fixture.file}: non-unit normal`);
    assert.ok(cross.reduce((sum, value, axis) => sum + value * normal[axis], 0) > 0, `${fixture.file}: reversed normal`);
    for (let side = 0; side < 3; side++) {
      const from = ids[side];
      const to = ids[(side + 1) % 3];
      parents[root(to)] = root(from);
      const key = `${Math.min(from, to)},${Math.max(from, to)}`;
      const edge = edges.get(key) || { count: 0, direction: 0 };
      edge.count++;
      edge.direction += from < to ? 1 : -1;
      edges.set(key, edge);
    }
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  assert.ok([...edges.values()].every((edge) => edge.count === 2 && edge.direction === 0), `${fixture.file}: open/non-manifold or inconsistently wound edge`);
  // Face-down letters are several separate pieces; every other fixture is one body.
  const components = new Set(parents.map((_, id) => root(id))).size;
  assert.equal(components, fixture.components ?? 1, `${fixture.file}: expected ${fixture.components ?? 1} connected piece(s), found ${components}`);
  assert.ok(volume > 0 && Math.abs(volume - fixture.volumeMm3) <= Math.max(0.05, fixture.volumeMm3 * 1e-5), `${fixture.file}: wrong signed material volume`);
  const sizeMm = max.map((value, axis) => value - min[axis]);
  sizeMm.forEach((value, axis) => assert.ok(Math.abs(value - fixture.sizeMm[axis]) <= 1e-4, `${fixture.file}: wrong exterior bounds`));
  results.push({ file: fixture.file, triangles, sizeMm, signedMaterialVolumeMm3: volume, pairedOrientedEdges: true, components, bambuStudioStatus: 'Not tested' });
}
await writeFile(new URL('checks.json', directory), `${JSON.stringify(results, null, 2)}\n`);
console.log(`Independently checked ${results.length} saved binary STL files: records, nonzero triangles, normals, paired oriented edges, connectivity, dimensions and signed volume. Bambu Studio remains untested.`);
