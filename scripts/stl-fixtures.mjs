import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const destination = new URL('../validation/stl/', import.meta.url);
const server = await createServer({ root, configFile: false, server: { middlewareMode: true }, appType: 'custom' });

try {
  const { storageBoxGenerator } = await server.ssrLoadModule('/src/generators/storage-box/definition.ts');
  const { generateGeometry } = await server.ssrLoadModule('/src/generators/index.ts');
  const { initManifold } = await server.ssrLoadModule('/src/geometry/manifold.ts');
  const { encodeBinaryStl } = await server.ssrLoadModule('/src/geometry/stl.ts');
  const module = await initManifold({ wasmBinary: await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url)) });
  const cases = [
    ['01-rectangle', {}],
    ['02-rounded-r12', { outline: 'rounded', cornerRadius: 12 }],
    ['03-rounded-r45', { outline: 'rounded', cornerRadius: 45 }],
    ['04-triangle', { outline: 'polygon', polygonSides: 3 }],
    ['05-hexagon', { outline: 'polygon', polygonSides: 6 }],
    ['06-raised-B8O', { label: 'B8O', labelSize: 15, labelMode: 'raised' }],
    ['07-engraved-B8O', { label: 'B8O', labelSize: 15, labelMode: 'engraved' }],
    ['08-thin-walls', { width: 40, depth: 30, height: 15, wallThickness: 0.6, floorThickness: 0.6 }],
    ['09-fractional-dimensions', { width: 123.45, depth: 81.25, height: 37.5, wallThickness: 1.8, floorThickness: 2.35 }],
    ['10-small-text-I', { width: 40, depth: 30, height: 15, label: 'I', labelSize: 2, labelDepth: 0.2 }],
  ];
  await mkdir(destination, { recursive: true });
  const manifest = [];
  for (const [name, overrides] of cases) {
    const parameters = { ...storageBoxGenerator.createDefaultParameters(), ...overrides };
    const mesh = generateGeometry(module, storageBoxGenerator.id, parameters);
    const bytes = new Uint8Array(encodeBinaryStl(mesh));
    const file = `${name}.stl`;
    await writeFile(new URL(file, destination), bytes);
    manifest.push({ file, parameters, sizeMm: mesh.bounds.max.map((value, axis) => value - mesh.bounds.min[axis]), volumeMm3: mesh.volume, triangles: mesh.triangleCount, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), bambuStudioStatus: 'Not tested' });
  }
  await writeFile(new URL('manifest.json', destination), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Generated ${manifest.length} real binary STL fixtures in validation/stl. Bambu Studio import and slicing have NOT been performed.`);
} finally {
  await server.close();
}
