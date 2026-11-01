import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const destination = new URL('../validation/organiser-stl/', import.meta.url);
const server = await createServer({ root, configFile: false, server: { middlewareMode: true }, appType: 'custom' });
try {
  const { storageOrganiserGenerator } = await server.ssrLoadModule('/src/generators/storage-organiser/definition.ts');
  const { initManifold } = await server.ssrLoadModule('/src/geometry/manifold.ts');
  const { encodeBinaryStl } = await server.ssrLoadModule('/src/geometry/stl.ts');
  const module = await initManifold({ wasmBinary: await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url)) });
  const defaults = storageOrganiserGenerator.createDefaultParameters();
  const cases = [
    ['01-open-tray', { layout: { rows: 1, columns: 1 } }],
    ['02-grid-2x2', { layout: { rows: 2, columns: 2 } }],
    ['03-grid-3x4', { layout: { rows: 3, columns: 4 } }],
    ['04-low-dividers', { layout: { rows: 3, columns: 4, dividerHeight: 0.6 } }],
    ['05-full-height-dividers', { layout: { rows: 3, columns: 4, dividerHeight: 32.6 } }],
    ['06-precision', { length: 183.456789, width: 117.123456, height: 37.55555, wallThickness: 1.23456, floorThickness: 2.34567, layout: { rows: 3, columns: 4, dividerThickness: 1.01234, dividerHeight: 13.7654321 } }],
    ['07-thin-walls', { length: 40, width: 30, height: 10, wallThickness: 0.6, floorThickness: 0.6, layout: { rows: 3, columns: 4, dividerThickness: 0.6, dividerHeight: 5 } }],
    ['08-arranged-walls', { layout: { columnPositions: [40, 120], rowPositions: [35] } }],
    ['09-matched-height', { height: 80, layout: { heightMode: 'tray' } }],
    ['10-stepped-sides', { height: 60, sideHeights: { front: 15, back: 60, left: 40, right: 25 }, layout: { heightMode: 'tray' } }],
    ['11-stepped-precision', { length: 183.456789, width: 117.123456, height: 55.678912, wallThickness: 1.23456, floorThickness: 2.34567, sideHeights: { front: 18.123456, back: 55.678912, left: 35.234567, right: 22.345678 }, layout: { columnPositions: [40.123456, 120.456789], rowPositions: [35.987654], dividerHeight: 10.765432 } }],
  ];
  await mkdir(destination, { recursive: true });
  const manifest = [];
  for (const [name, overrides] of cases) {
    const parameters = { ...defaults, ...overrides, layout: { ...defaults.layout, heightMode: 'custom', ...overrides.layout } };
    const mesh = storageOrganiserGenerator.generate(module, parameters);
    const bytes = new Uint8Array(encodeBinaryStl(mesh));
    const file = `${name}.stl`;
    await writeFile(new URL(file, destination), bytes);
    // Independent analytical material volume, including overlapping crossings.
    const l = parameters.length - 2 * parameters.wallThickness, w = parameters.width - 2 * parameters.wallThickness;
    const { rows: r, columns: c, dividerThickness: t } = parameters.layout;
    const h = parameters.layout.heightMode === 'tray' ? Math.min(...Object.values(parameters.sideHeights ?? { all: parameters.height })) - parameters.floorThickness : parameters.layout.dividerHeight;
    let shellVolume = parameters.length * parameters.width * parameters.height - l * w * (parameters.height - parameters.floorThickness);
    if (parameters.sideHeights) {
      const { front, back, left, right } = parameters.sideHeights;
      const floor = parameters.floorThickness, wall = parameters.wallThickness;
      shellVolume = parameters.length * parameters.width * floor
        + parameters.length * wall * (front + back - 2 * floor) + parameters.width * wall * (left + right - 2 * floor)
        - wall * wall * (Math.min(front, left) + Math.min(front, right) + Math.min(back, left) + Math.min(back, right) - 4 * floor);
    }
    let volumeMm3 = shellVolume + ((c - 1) * t * w + (r - 1) * t * l - (c - 1) * (r - 1) * t * t) * h;
    const min = [-parameters.length / 2, -parameters.width / 2, 0], max = [parameters.length / 2, parameters.width / 2, parameters.height];
    manifest.push({ file, parameters, sizeMm: max.map((v, i) => v - min[i]), volumeMm3, triangles: mesh.triangleCount, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), bambuStudioStatus: 'Not tested' });
  }
  await writeFile(new URL('manifest.json', destination), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Generated ${manifest.length} organiser binary STL fixtures. Bambu Studio import/slicing and physical printing remain manual checks.`);
} finally { await server.close(); }
