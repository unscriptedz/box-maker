// Generate many random name organiser designs and check every exported part with
// the independent STL inspector: closed, oriented, non-degenerate Float32 meshes
// with the expected number of pieces. Each design runs in a worker thread and
// counts as a failure if it takes longer than the timeout.
// Usage: node scripts/name-organiser-sweep.mjs --count 300 --seed 1 [--timeout 60]
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));

if (isMainThread) await main();
else await worker();

async function main() {
  const argument = (name, fallback) => {
    const index = process.argv.indexOf(`--${name}`);
    return index >= 0 ? Number(process.argv[index + 1]) : fallback;
  };
  const count = argument('count', 300);
  const seed = argument('seed', 1);
  const timeout = argument('timeout', 60);
  if (!Number.isInteger(count) || count < 1 || !Number.isInteger(seed) || !(timeout > 0)) throw new Error('Usage: --count <positive integer> --seed <integer> [--timeout <seconds>]');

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
  /** Accented capitals and punctuation that make loose pieces in some fonts. */
  const EXTRAS = ['É', 'Ë', 'Ö', "'", '-', '"'];
  /** 1–10 capitals; inner characters may be spaces, and about one in ten is an accent or mark. */
  function randomName() {
    const length = integer(1, 10);
    return Array.from({ length }, (_, index) => {
      if (index > 0 && index < length - 1 && random() < 0.15) return ' ';
      return random() < 0.1 ? pick(EXTRAS) : pick(LETTERS);
    }).join('');
  }

  // The worker sends the defaults and fonts once it is ready.
  let current = null;
  const start = () => new Promise((resolve, reject) => {
    const thread = new Worker(new URL(import.meta.url));
    thread.once('message', (ready) => { current = thread; resolve(ready); });
    thread.once('error', reject);
  });
  const { defaults, fonts } = await start();

  /** A random design. Custom lengths are resolved in the worker from the fitted
   * length plus `extraLength`, so they are always long enough for the name. */
  function randomDesign() {
    const style = pick(['block', 'plaque']);
    const letterHeight = between(20, 80), letterLift = between(0, 5);
    const common = {
      name: randomName(), font: pick(fonts), frontStyle: style,
      letterHeight, letterLift, wallThickness: between(1.6, 4), trayDepth: between(30, 150), endMargin: between(0, 10),
      trayHeightMode: random() < 0.25 ? 'custom' : 'plate', trayHeight: between(letterLift + 8, letterLift + letterHeight + 20),
      layout: { ...defaults.layout, rows: integer(1, 3), columns: integer(1, 6) },
    };
    const extraLength = random() < 0.2 ? between(0, 40) : null;
    if (style === 'block') {
      const spacingMode = pick(['join', 'custom']);
      const spacing = spacingMode === 'custom' ? { letterSpacing: between(0.5, 6) } : { letterSpacing: between(-20, 10), letterOverlap: between(0.5, 10) };
      return { parameters: { ...defaults, ...common, spacingMode, ...spacing }, extraLength };
    }
    // Sunk plates drop into a pocket with 0–1 mm clearance; flat plates cover the box front.
    return { parameters: { ...defaults, ...common, plateOutline: pick(['follow', 'rounded']), boxShape: pick(['rounded', 'square']), plateBorder: between(3, 12), cornerRadius: between(5, 30), plateInset: random() < 0.6, pocketClearance: between(0, 1) }, extraLength };
  }

  /** Run one job in the worker. A job slower than the timeout, or one that crashes
   * the worker, fails with the job's own parameters and the worker is replaced. */
  async function run(job) {
    const thread = current;
    let timer, onMessage, onError;
    const result = await new Promise((resolve) => {
      onMessage = resolve;
      onError = (error) => resolve({ crashed: true, parameters: job.parameters, error: `Worker crashed: ${error.message}` });
      timer = setTimeout(() => resolve({ timedOut: true, parameters: job.parameters, error: `Timed out after ${timeout} s` }), timeout * 1000);
      thread.once('message', onMessage).once('error', onError).postMessage(job);
    });
    clearTimeout(timer);
    thread.off('message', onMessage).off('error', onError);
    if (result.timedOut || result.crashed) { await thread.terminate(); await start(); }
    return result;
  }

  let failures = 0, designs = 0, skipped = 0, attempts = 0;
  const kinds = {};
  const count1 = (kind) => { kinds[kind] = (kinds[kind] ?? 0) + 1; };
  try {
    while (designs < count) {
      if (++attempts > count * 50) throw new Error(`Only ${designs} of ${count} random designs were valid.`);
      const result = await run(randomDesign());
      if (result.invalid) { skipped++; continue; }
      designs++;
      const p = result.parameters;
      count1(p.frontStyle === 'block' ? `block-${p.spacingMode}` : `plaque-${p.plateOutline}-${p.boxShape}`);
      if (p.frontStyle === 'plaque') count1(p.plateInset ? 'plaque-sunk' : 'plaque-flat');
      if (p.lengthMode === 'custom') count1('custom-length');
      if (p.trayHeightMode === 'custom') count1('custom-height');
      if (/[ÉËÖ'"-]/.test(p.name)) count1('accents-or-marks');
      if (result.error) {
        failures++;
        console.log(JSON.stringify({ design: designs, error: result.error, parameters: p }));
      }
    }
  } finally { await current.terminate(); }
  console.log(`${designs} designs, ${failures} failures (seed ${seed}, ${skipped} invalid designs skipped, ${timeout} s timeout; ${Object.entries(kinds).sort().map(([kind, n]) => `${kind} ${n}`).join(', ')})`);
  if (failures) process.exitCode = 1;
}

async function worker() {
  const server = await createServer({ root, configFile: false, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  const { nameOrganiserGenerator } = await server.ssrLoadModule('/src/generators/name-organiser/definition.ts');
  const { renderedName, trayLength, validateNameOrganiser } = await server.ssrLoadModule('/src/generators/name-organiser/layout.ts');
  const { FONT_IDS } = await server.ssrLoadModule('/src/fonts/index.ts');
  const { initManifold } = await server.ssrLoadModule('/src/geometry/manifold.ts');
  const { encodeBinaryStl } = await server.ssrLoadModule('/src/geometry/stl.ts');
  const { inspectStl } = await server.ssrLoadModule('/tests/helpers/inspect-stl.ts');
  const module = await initManifold({ wasmBinary: await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url)) });

  /** Separate pieces each part should have: one box or plate; one letters piece per
   * word when joined (loose accents and marks are bridged into their word). Spaced
   * letters give one piece per separate region of the 2D outlines: some fonts draw a
   * capital in several overlapping outlines, and some letter pairs (AV, VY) touch at
   * a small spacing. Near-zero-area slivers in the font data vanish in the CAD and
   * are not pieces. Round overshoot below the baseline is trimmed so every letter
   * stands flat, which can split letters joined only below it (G and A in Bowlby One). */
  function expectedComponents(p, partId) {
    if (partId !== 'letters') return 1;
    if (p.spacingMode === 'join') return p.name.split(' ').filter(Boolean).length;
    const section = new module.CrossSection(renderedName(p).polygons, 'Positive');
    const span = 1e4;
    const aboveBaseline = new module.CrossSection([[[-span, 0], [span, 0], [span, span], [-span, span]]], 'Positive');
    const trimmed = section.intersect(aboveBaseline);
    const pieces = trimmed.decompose();
    const total = pieces.filter((piece) => piece.area() > 1).length;
    for (const piece of [section, aboveBaseline, trimmed, ...pieces]) piece.delete();
    return total;
  }

  parentPort.on('message', ({ parameters, extraLength }) => {
    let p = parameters;
    if (extraLength !== null) {
      const fitted = trayLength(p);
      if (Number.isFinite(fitted)) p = { ...p, lengthMode: 'custom', trayLength: Math.min(500, Math.round((fitted + extraLength) * 1000) / 1000) };
    }
    if (validateNameOrganiser(p).length) { parentPort.postMessage({ invalid: true }); return; }
    try {
      const mesh = nameOrganiserGenerator.generate(module, p);
      for (const part of mesh.parts) {
        try {
          inspectStl(new Uint8Array(encodeBinaryStl(part.mesh)), { components: expectedComponents(p, part.id) });
        } catch (error) { throw new Error(`${part.id}: ${error.message}`); }
      }
      parentPort.postMessage({ parameters: p });
    } catch (error) {
      parentPort.postMessage({ parameters: p, error: error.message });
    }
  });
  parentPort.postMessage({ defaults: nameOrganiserGenerator.createDefaultParameters(), fonts: FONT_IDS });
}
