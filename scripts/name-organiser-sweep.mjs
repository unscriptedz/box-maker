// Generate many random name organiser designs and check every exported part with
// the independent STL inspector: closed, oriented, non-degenerate Float32 meshes
// with the expected number of pieces. Usage: node scripts/name-organiser-sweep.mjs --count 300 --seed 1
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const argument = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? Number(process.argv[index + 1]) : fallback;
};
const count = argument('count', 300);
const seed = argument('seed', 1);
if (!Number.isInteger(count) || count < 1 || !Number.isInteger(seed)) throw new Error('Usage: --count <positive integer> --seed <integer>');

/** mulberry32: a small seeded PRNG, so a seed always gives the same designs. */
function mulberry32(state) {
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = mulberry32(seed);
const between = (min, max) => Math.round((min + random() * (max - min)) * 1000) / 1000;
const integer = (min, max) => min + Math.floor(random() * (max - min + 1));
const pick = (values) => values[Math.floor(random() * values.length)];

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** 1–10 capitals; inner characters may be spaces, and there is always a letter. */
function randomName() {
  const length = integer(1, 10);
  const characters = Array.from({ length }, (_, index) => (index > 0 && index < length - 1 && random() < 0.15 ? ' ' : pick(LETTERS)));
  return characters.join('');
}

const root = fileURLToPath(new URL('../', import.meta.url));
const server = await createServer({ root, configFile: false, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let failures = 0, designs = 0, skipped = 0;
const kinds = {};
try {
  const { nameOrganiserGenerator } = await server.ssrLoadModule('/src/generators/name-organiser/definition.ts');
  const { renderedName, validateNameOrganiser } = await server.ssrLoadModule('/src/generators/name-organiser/layout.ts');
  const { FONT_IDS } = await server.ssrLoadModule('/src/fonts/index.ts');
  const { initManifold } = await server.ssrLoadModule('/src/geometry/manifold.ts');
  const { encodeBinaryStl } = await server.ssrLoadModule('/src/geometry/stl.ts');
  const { inspectStl } = await server.ssrLoadModule('/tests/helpers/inspect-stl.ts');
  const module = await initManifold({ wasmBinary: await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url)) });
  const defaults = nameOrganiserGenerator.createDefaultParameters();

  function randomDesign() {
    const style = pick(['block', 'plaque']);
    const common = {
      name: randomName(), font: pick(FONT_IDS), frontStyle: style,
      letterHeight: between(20, 80), wallThickness: between(1.6, 4),
      layout: { ...defaults.layout, rows: integer(1, 3), columns: integer(1, 6) },
    };
    if (style === 'block') {
      const spacingMode = pick(['join', 'custom']);
      return { ...defaults, ...common, spacingMode, ...(spacingMode === 'custom' ? { letterSpacing: between(0.5, 6) } : {}) };
    }
    return { ...defaults, ...common, plateOutline: pick(['follow', 'rounded']), boxShape: pick(['rounded', 'square']), plateBorder: between(3, 12), cornerRadius: between(5, 30) };
  }

  /** Separate pieces each part should have: one box or plate; one letters piece per
   * word when joined. Spaced letters give one piece per separate region of the 2D
   * outlines: some fonts draw a capital in several overlapping outlines, and some
   * letter pairs (AV, VY) touch at a small spacing. Near-zero-area slivers in the font
   * data vanish in the CAD and are not pieces. */
  function expectedComponents(p, partId) {
    if (partId !== 'letters') return 1;
    if (p.spacingMode === 'join') return p.name.split(' ').filter(Boolean).length;
    const section = new module.CrossSection(renderedName(p).polygons, 'Positive');
    const pieces = section.decompose();
    const total = pieces.filter((piece) => piece.area() > 1).length;
    for (const piece of [section, ...pieces]) piece.delete();
    return total;
  }

  let attempts = 0;
  while (designs < count) {
    if (++attempts > count * 50) throw new Error(`Only ${designs} of ${count} random designs were valid.`);
    const p = randomDesign();
    if (validateNameOrganiser(p).length) { skipped++; continue; }
    designs++;
    const kind = p.frontStyle === 'block' ? `block-${p.spacingMode}` : `plaque-${p.plateOutline}-${p.boxShape}`;
    kinds[kind] = (kinds[kind] ?? 0) + 1;
    try {
      const mesh = nameOrganiserGenerator.generate(module, p);
      for (const part of mesh.parts) {
        try {
          inspectStl(new Uint8Array(encodeBinaryStl(part.mesh)), { components: expectedComponents(p, part.id) });
        } catch (error) { throw new Error(`${part.id}: ${error.message}`); }
      }
    } catch (error) {
      failures++;
      console.log(JSON.stringify({ design: designs, error: error.message, parameters: p }));
    }
  }
} finally { await server.close(); }
console.log(`${designs} designs, ${failures} failures (seed ${seed}, ${skipped} invalid designs skipped; ${Object.entries(kinds).sort().map(([kind, n]) => `${kind} ${n}`).join(', ')})`);
if (failures) process.exitCode = 1;
