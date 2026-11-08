// Regenerate the name organiser STL fixtures: two files per case (tray and
// face-down letters) plus a manifest with dimensions, piece counts and hashes.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const destination = new URL('../validation/name-organiser-stl/', import.meta.url);
const server = await createServer({ root, configFile: false, server: { middlewareMode: true }, appType: 'custom' });
try {
  const { nameOrganiserGenerator } = await server.ssrLoadModule('/src/generators/name-organiser/definition.ts');
  const { initManifold } = await server.ssrLoadModule('/src/geometry/manifold.ts');
  const { encodeBinaryStl } = await server.ssrLoadModule('/src/geometry/stl.ts');
  const { renderName } = await server.ssrLoadModule('/src/geometry/name-text.ts');
  const module = await initManifold({ wasmBinary: await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url)) });
  // Block-letter cases keep the exact parameters they were first generated with
  // (from before plaques existed), so their STL bytes never change. Plaque cases
  // and the joined block case start from the current defaults.
  const previous = JSON.parse(await readFile(new URL('manifest.json', destination), 'utf8'));
  const legacy = previous.find(({ file }) => file === '01-default-tray.stl').parameters;
  const current = nameOrganiserGenerator.createDefaultParameters();
  const cases = [
    ['01-default', {}],
    ['02-sniglet-accented', { font: 'sniglet', name: 'ÉLISE' }],
    ['03-lilita-tall-letters', { font: 'lilita-one', name: 'NOAH', letterHeight: 80, trayHeight: 50 }],
    ['04-custom-length-arranged', { lengthMode: 'custom', trayLength: 300, layout: { rows: 2, columns: 3, columnPositions: [90, 200], rowPositions: [30] } }],
    ['05-no-pockets', { pocketDepth: 0 }],
    ['06-precision', { name: 'AVA', letterHeight: 55.123456, letterLift: 1.234567, letterDepth: 17.654321, letterSpacing: 1.234567, trayDepth: 83.456789, trayHeight: 61.234567, wallThickness: 2.345678, floorThickness: 2.456789, pocketDepth: 0.876543, pocketClearance: 0.123456 }],
    ['07-plaque-default', {}, current],
    ['08-block-joined', { frontStyle: 'block' }, current],
    // 09 keeps the plate glued over the whole box front; the default (07) and 10 sink it into a pocket.
    ['09-plaque-rounded-2x2', { name: 'NOAH', font: 'bowlby-one', plateOutline: 'rounded', plateInset: false, layout: { rows: 2, columns: 2 } }, current],
    ['10-plaque-sunk-low-rim', { name: 'JUNE', plateOutline: 'rounded', boxShape: 'square', trayHeightMode: 'custom', trayHeight: 32, letterLift: 1.5, pocketClearance: 0.2 }, current],
  ];
  await mkdir(destination, { recursive: true });
  const manifest = [];
  for (const [name, overrides, base = legacy] of cases) {
    const parameters = { ...base, ...overrides, layout: { ...base.layout, ...overrides.layout } };
    const mesh = nameOrganiserGenerator.generate(module, parameters);
    // Joined block letters print as one piece per word; spaced letters one per outline.
    const pieces = parameters.frontStyle === 'block' && parameters.spacingMode === 'join'
      ? parameters.name.split(' ').filter(Boolean).length
      : renderName(parameters.name, parameters.font, parameters.letterHeight, parameters.letterSpacing).islands.length;
    for (const part of mesh.parts) {
      const bytes = new Uint8Array(encodeBinaryStl(part.mesh));
      const file = `${name}-${part.filename}.stl`;
      await writeFile(new URL(file, destination), bytes);
      const { min, max } = part.mesh.bounds;
      manifest.push({
        file, part: part.id, parameters,
        sizeMm: max.map((value, axis) => value - min[axis]),
        // Material volume from the CAD kernel; letter outlines have no closed form.
        volumeMm3: part.mesh.volume, volumeSource: 'cad',
        components: part.id === 'letters' ? pieces : 1,
        triangles: part.mesh.triangleCount, bytes: bytes.length,
        sha256: createHash('sha256').update(bytes).digest('hex'), bambuStudioStatus: 'Not tested',
      });
    }
  }
  await writeFile(new URL('manifest.json', destination), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Generated ${manifest.length} name organiser binary STL fixtures. Bambu Studio import/slicing and physical printing remain manual checks.`);
} finally { await server.close(); }
