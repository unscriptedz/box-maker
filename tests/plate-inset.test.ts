import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { initManifold, type ManifoldModule } from '../src/geometry/manifold';
import { encodeBinaryStl } from '../src/geometry/stl';
import { DEFAULT_NAME_ORGANISER, nameOrganiserDescriptor, PLAQUE_DEFAULTS, PLAQUE_KEYS, type NameOrganiserParameters } from '../src/generators/name-organiser/parameters';
import { parseNameOrganiserParameters } from '../src/generators/name-organiser/schema';
import { extractMesh } from '../src/geometry/mesh';
import { boxSolid } from '../src/generators/name-organiser/box';
import { buildPlaqueSolids } from '../src/generators/name-organiser/generate';
import { nameMetrics, plateBottom, plateHeight, plateWidth, pocketLip, renderedName, trayHeight, trayLength, validateNameOrganiser } from '../src/generators/name-organiser/layout';
import { plateOutline } from '../src/generators/name-organiser/plate-outline';
import { plateSolids } from '../src/generators/name-organiser/plate';
import { nameOrganiserGenerator } from '../src/generators/name-organiser/definition';
import { formatMm } from '../src/generators/storage-organiser/layout';
import { inspectStl } from './helpers/inspect-stl';

let module: ManifoldModule;
beforeAll(async () => {
  module = await initManifold({ wasmBinary: await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url)) });
}, 20_000);

const plaque = (overrides: Partial<NameOrganiserParameters> = {}): NameOrganiserParameters => ({ ...DEFAULT_NAME_ORGANISER, ...overrides });

describe('sunk plate setting', () => {
  it('is on for new plaques and off for designs saved without it', () => {
    expect(PLAQUE_KEYS).toContain('plateInset');
    expect(PLAQUE_DEFAULTS.plateInset).toBe(false);
    expect(nameOrganiserDescriptor.createDefaultParameters().plateInset).toBe(true);
    const saved: Record<string, unknown> = { ...plaque() };
    delete saved.plateInset;
    expect(parseNameOrganiserParameters(saved).plateInset).toBe(false);
    expect(parseNameOrganiserParameters(JSON.parse(JSON.stringify(plaque()))).plateInset).toBe(true);
    expect(() => parseNameOrganiserParameters({ ...plaque(), plateInset: 'yes' })).toThrow(/Sink the plate/);
  });

  it('exports an old saved plaque without the key exactly as before', async () => {
    const manifest = JSON.parse(await readFile(new URL('../validation/name-organiser-stl/manifest.json', import.meta.url), 'utf8'));
    for (const file of ['09-plaque-rounded-2x2-box.stl', '09-plaque-rounded-2x2-plate.stl']) {
      const entry = manifest.find((item: { file: string }) => item.file === file);
      const saved = { ...entry.parameters };
      delete saved.plateInset;
      const p = parseNameOrganiserParameters(saved);
      const part = nameOrganiserGenerator.generate(module, p).parts.find(({ id }) => id === entry.part)!;
      const bytes = new Uint8Array(encodeBinaryStl(part.mesh));
      expect(bytes, file).toEqual(new Uint8Array(await readFile(new URL(`../validation/name-organiser-stl/${file}`, import.meta.url))));
    }
  });
});

describe('sunk plate layout', () => {
  it('fits the box around the pocket and the plate inside it', () => {
    const p = plaque();
    const flat = plaque({ plateInset: false });
    const w = p.wallThickness, c = p.pocketClearance;
    // The fitted box grows by the frame and clearance at each end.
    expect(trayLength(p)).toBeCloseTo(trayLength(flat) + 2 * (w + c), 9);
    expect(trayLength(p)).toBeCloseTo(renderedName(p)!.width + 2 * (p.plateBorder + p.endMargin + w + c), 9);
    expect(plateWidth(p)).toBeCloseTo(trayLength(p) - 2 * w - 2 * c, 9);
    expect(plateWidth(flat)).toBe(trayLength(flat));
    // The plate sits on the lip, one clearance above it, and its top is the rim.
    expect(plateBottom(p)).toBeCloseTo(p.letterLift + w + c, 9);
    expect(plateBottom(flat)).toBe(flat.letterLift);
    expect(plateBottom({ ...p, letterLift: 2 })).toBeCloseTo(2 + w + c, 9);
    expect(trayHeight(p)).toBeCloseTo(trayHeight(flat) + w + c, 9);
    expect(plateHeight(p)).toBeCloseTo(trayHeight(p) - plateBottom(p), 9);
    // Overall depth is unchanged: the pocket takes the plate's place.
    expect(nameMetrics(p)!.overallDepth).toBe(nameMetrics(flat)!.overallDepth);
    expect(nameMetrics(p)!.overallHeight).toBeCloseTo(trayHeight(p), 9);
    // Block letters never inset.
    expect(plateBottom({ ...p, frontStyle: 'block' })).toBe(p.letterLift);
  });

  it('rejects a custom box too short for the name and border inside the pocket', () => {
    const p = plaque();
    const needed = renderedName(p)!.width + 2 * (p.plateBorder + p.wallThickness + p.pocketClearance);
    expect(validateNameOrganiser(plaque({ lengthMode: 'custom', trayLength: needed }))).toEqual([]);
    expect(validateNameOrganiser(plaque({ lengthMode: 'custom', trayLength: needed - 1 }))).toContain(
      `The box must be at least ${formatMm(needed)} mm long to fit the name and border in the front pocket.`);
    // A lower custom rim still needs the whole bottom border below it.
    const minimum = p.letterLift + p.wallThickness + p.pocketClearance + p.plateBorder + 1;
    expect(validateNameOrganiser(plaque({ trayHeightMode: 'custom', trayHeight: minimum - 0.5 }))).toContain(
      `The box must be at least ${formatMm(minimum)} mm tall so the plate's bottom border glues to the box front.`);
    expect(validateNameOrganiser(plaque({ trayHeightMode: 'custom', trayHeight: minimum }))).toEqual([]);
  });
});

type Own = <T extends { delete(): void }>(value: T) => T;
function withOwn<T>(run: (own: Own) => T): T {
  const allocated: { delete(): void }[] = [];
  const own: Own = (value) => { allocated.push(value); return value; };
  try { return run(own); } finally { for (const value of allocated.reverse()) value.delete(); }
}

describe('sunk plate box', () => {
  it.each(['rounded', 'square'] as const)('wraps a %s box front in a frame with an open-topped pocket', (boxShape) => withOwn((own) => {
    const p = plaque({ boxShape });
    const L = trayLength(p), D = p.trayDepth, H = trayHeight(p), t = p.plateThickness, w = p.wallThickness, lip = pocketLip(p);
    const box = boxSolid(module, p, own);
    const bounds = box.boundingBox();
    const stl = inspectStl(encodeBinaryStl(extractMesh(box)));
    expect(stl.size[0]).toBeCloseTo(L, 4);
    // The same outside depth as today's box with the plate glued on.
    expect(stl.size[1]).toBeCloseTo(D + t, 4);
    expect(bounds.min[1]).toBeCloseTo(-D / 2 - t, 6);
    expect(bounds.max[1]).toBeCloseTo(D / 2, 6);
    expect(stl.size[2]).toBeCloseTo(H, 4);
    const solidAt = (x: number, y: number, z: number) => own(box.intersect(own(own(module.Manifold.cube([0.1, 0.1, 0.1], true)).translate([x, y, z])))).volume() > 1e-6;
    const front = -D / 2 - t / 2;
    // Frame sides one wall wide, the lip one wall tall (on the letter lift), the pocket empty and open on top.
    expect(solidAt(-L / 2 + w / 2, front, H / 2)).toBe(true);
    expect(solidAt(L / 2 - w / 2, front, H - 0.1)).toBe(true);
    expect(solidAt(-L / 2 + w + 0.1, front, H / 2)).toBe(false);
    expect(solidAt(0, front, lip / 2)).toBe(true);
    expect(solidAt(0, front, lip + 0.1)).toBe(false);
    expect(solidAt(0, front, H - 0.1)).toBe(false);
    expect(solidAt(0, -D / 2 - t + 0.06, lip - 0.1)).toBe(true);
    // The pocket's back is the box front wall.
    expect(solidAt(0, -D / 2 + 0.1, H / 2)).toBe(true);
    // The frame adds exactly its own volume to today's box.
    const flat = boxSolid(module, plaque({ boxShape, plateInset: false, lengthMode: 'custom', trayLength: L, trayHeightMode: 'custom', trayHeight: H }), own);
    expect(box.volume() - flat.volume()).toBeCloseTo((L * H - (L - 2 * w) * (H - lip)) * t, 1);
  }));
});

describe('sunk plate', () => {
  it('fills the pocket flush with the frame and the rim, without touching the box', () => withOwn((own) => {
    for (const overrides of [{}, { letterLift: 2, pocketClearance: 0.3 }, { boxShape: 'square' as const, pocketClearance: 0 }]) {
      const p = plaque(overrides);
      const label = JSON.stringify(overrides);
      const { box, slab, letters } = buildPlaqueSolids(module, p, own);
      const plate = slab.boundingBox(), frame = box.boundingBox();
      expect(plateWidth(p), label).toBeCloseTo(trayLength(p) - 2 * p.wallThickness - 2 * p.pocketClearance, 9);
      expect(plate.max[0] - plate.min[0], label).toBeCloseTo(plateWidth(p), 4);
      expect(plate.min[0], label).toBeCloseTo(-plateWidth(p) / 2, 4);
      // Front face coplanar with the frame front; back face on the pocket back.
      expect(Math.abs(plate.min[1] - frame.min[1]), label).toBeLessThan(1e-6);
      expect(plate.max[1], label).toBeCloseTo(-p.trayDepth / 2, 6);
      expect(plate.min[2], label).toBeCloseTo(plateBottom(p), 6);
      expect(plate.max[2], label).toBeCloseTo(trayHeight(p), 6);
      // Letters stand proud of the face by the relief.
      expect(letters.boundingBox().min[1], label).toBeCloseTo(frame.min[1] - p.letterRelief, 6);
      expect(own(box.intersect(slab)).volume(), label).toBeLessThan(1e-6);
      expect(own(box.intersect(letters)).volume(), label).toBeLessThan(1e-6);
    }
  }));

  it('keeps the edges against the frame crisp and rounds only the exposed top edge', () => withOwn((own) => {
    const p = plaque({ plateEdgeRadius: 2, plateThickness: 6 });
    const { slab } = plateSolids(module, p, own);
    const face = own(slab.slice(p.plateThickness - 0.05)).bounds();
    const middle = own(slab.slice(3)).bounds();
    // The sides and bottom of the face reach the full plate outline...
    expect(face.max[0] - face.min[0]).toBeCloseTo(plateWidth(p), 4);
    expect(face.min[1]).toBeCloseTo(0, 6);
    // ...while the top edge is rounded back.
    expect(face.max[1]).toBeLessThan(middle.max[1] - 1.5);
    // A plate glued on the face keeps its rounding all round.
    const flat = own(plateSolids(module, plaque({ plateEdgeRadius: 2, plateThickness: 6, plateInset: false }), own).slab.slice(5.95)).bounds();
    expect(flat.min[1]).toBeGreaterThan(1.5);
  }));

  it('clips the plate above a lower rim to the pocket width', () => withOwn((own) => {
    for (const mode of ['follow', 'rounded'] as const) {
      const p = plaque({ plateOutline: mode, trayHeightMode: 'custom', trayHeight: 30 });
      const { outline, width, height } = plateOutline(module, p, own);
      expect(width, mode).toBeCloseTo(plateWidth(p), 4);
      const rim = trayHeight(p) - plateBottom(p);
      expect(height, mode).toBeGreaterThan(rim);
      expect(height, mode).toBeCloseTo(plateHeight(p), 2);
      // Below the rim it is the pocket rectangle.
      const below = own(outline.intersect(own(new module.CrossSection([[[-500, 0], [500, 0], [500, rim], [-500, rim]]], 'Positive'))));
      expect(below.area(), mode).toBeCloseTo(plateWidth(p) * rim, 2);
    }
  }));
});

describe('sunk plaque exports', () => {
  it.each([
    ['default MELANIE', { name: 'MELANIE' }],
    ['I', { name: 'I' }],
    ['JO', { name: 'JO' }],
    ['a descender font', { name: 'QUINN', font: 'lilita-one' as const }],
    ['letters above a lower rim (follow)', { trayHeightMode: 'custom' as const, trayHeight: 30 }],
    ['letters above a lower rim (rounded)', { trayHeightMode: 'custom' as const, trayHeight: 30, plateOutline: 'rounded' as const, letterLift: 2 }],
    ['the rounded outline', { plateOutline: 'rounded' as const }],
    ['2x2 compartments', { layout: { ...DEFAULT_NAME_ORGANISER.layout, rows: 2, columns: 2 } }],
    ['a square box with no clearance', { boxShape: 'square' as const, pocketClearance: 0 }],
  ])('exports a closed box and plate for %s', (_, overrides) => {
    const p = plaque(overrides);
    expect(p.plateInset).toBe(true);
    const mesh = nameOrganiserGenerator.generate(module, p);
    expect(mesh.parts.map(({ id }) => id)).toEqual(['box', 'plate']);
    for (const part of mesh.parts) inspectStl(encodeBinaryStl(part.mesh), { components: 1 });
  });
});

describe('sunk plate wording', () => {
  it('tells the maker to drop the plate into the pocket', async () => {
    const { plaquePrintInstructions } = await import('../src/generators/name-organiser/NameOrganiserEditor');
    expect(plaquePrintInstructions(plaque())).toContain('Drop the plate into the front pocket and glue it to the box front.');
    expect(plaquePrintInstructions(plaque({ plateInset: false }))).toContain('Glue the plate to the front of the box.');
  });

  it('describes the pocket in the summary and the help', async () => {
    const { nameOrganiserStudioModule } = await import('../src/generators/name-organiser/studio');
    const { NAME_HELP } = await import('../src/generators/name-organiser/help');
    const rows = (p: NameOrganiserParameters) => nameOrganiserStudioModule.summaryRows(p);
    const fit = (p: NameOrganiserParameters) => rows(p).find(({ label }) => label.startsWith('Overall'))!.detail;
    expect(rows(plaque()).find(({ label }) => label === 'Plate')!.value).toContain('sunk into the box front');
    expect(rows(plaque()).find(({ label }) => label === 'Plate fit')!.value).toBe('0.15 mm clearance at the sides and bottom');
    expect(rows(plaque({ plateInset: false })).find(({ label }) => label === 'Plate fit')).toBeUndefined();
    expect(fit(plaque({ endMargin: 4 }))).toBe('The box fits the name, its 5 mm border and the 3 mm frame round the plate, with 4 mm spare at each end.');
    expect(fit(plaque({ endMargin: 4, plateInset: false }))).toBe('The box fits the name and its 5 mm border, with 4 mm spare at each end.');
    expect(NAME_HELP.plateInset).toMatch(/sides and bottom/);
    expect(NAME_HELP.plateClearance).toMatch(/plate/);
  });
});

// Sweep seeds 1 and 2: the rounded front edge stacked in layers that shared the crisp
// side faces left collinear slivers when the letters were joined on.
describe('sunk plate sweep regressions', () => {
  it.each([
    { name: 'UO-X', font: 'archivo-black', letterHeight: 27.149, letterLift: 3.148, trayDepth: 127.747, wallThickness: 1.622, endMargin: 3.062, pocketClearance: 0.965, layout: { rows: 1, columns: 5 }, plateOutline: 'rounded', plateBorder: 8.724, boxShape: 'rounded', cornerRadius: 17.497, lengthMode: 'fit' },
    { name: 'VX', font: 'titan-one', letterHeight: 58.138, letterLift: 2.575, trayDepth: 96.623, wallThickness: 2.753, endMargin: 6.372, pocketClearance: 0.338, layout: { rows: 3, columns: 6 }, plateOutline: 'follow', plateBorder: 4.491, boxShape: 'square', cornerRadius: 10.913, lengthMode: 'custom', trayLength: 147.677 },
    { name: 'WFË RF', font: 'archivo-black', letterHeight: 33.446, letterLift: 0.846, trayDepth: 60.13, wallThickness: 1.809, endMargin: 8.124, pocketClearance: 0.357, layout: { rows: 3, columns: 2 }, plateOutline: 'rounded', plateBorder: 3.445, boxShape: 'rounded', cornerRadius: 8.641, lengthMode: 'fit' },
    { name: 'GA""QZFHCF', font: 'titan-one', letterHeight: 54.705, letterLift: 3.275, trayDepth: 77.092, wallThickness: 3.77, endMargin: 8.562, pocketClearance: 0.516, layout: { rows: 1, columns: 3 }, plateOutline: 'rounded', plateBorder: 9.417, boxShape: 'rounded', cornerRadius: 17.833, lengthMode: 'custom', trayLength: 500 },
    { name: 'RU', font: 'archivo-black', letterHeight: 67.767, letterLift: 0.654, trayDepth: 127.309, wallThickness: 3.465, endMargin: 7.209, pocketClearance: 0.955, layout: { rows: 1, columns: 3 }, plateOutline: 'rounded', plateBorder: 6.457, boxShape: 'rounded', cornerRadius: 11.104, lengthMode: 'fit' },
    // A plate rising above a lower rim at the full pocket width: a rounded cut grazed the side.
    { name: 'HÖ', font: 'sniglet', letterHeight: 55.479, letterLift: 0.783, trayDepth: 105.654, trayHeightMode: 'custom', trayHeight: 51.508, wallThickness: 3.943, endMargin: 4.798, pocketClearance: 0.406, layout: { rows: 1, columns: 5 }, plateOutline: 'follow', plateBorder: 10.972, boxShape: 'square' },
    { name: 'VA FAPM', font: 'sniglet', letterHeight: 33.321, letterLift: 0.888, trayDepth: 125.731, trayHeightMode: 'custom', trayHeight: 25.453, wallThickness: 1.777, endMargin: 4.486, pocketClearance: 0.863, layout: { rows: 1, columns: 1 }, plateOutline: 'rounded', plateBorder: 4.912, boxShape: 'rounded', cornerRadius: 20.562 },
  ] as Partial<NameOrganiserParameters>[])('exports a closed plate for $name', (overrides) => {
    const p = plaque({ ...overrides, layout: { ...DEFAULT_NAME_ORGANISER.layout, ...overrides.layout } });
    expect(validateNameOrganiser(p)).toEqual([]);
    const mesh = nameOrganiserGenerator.generate(module, p);
    for (const part of mesh.parts) inspectStl(encodeBinaryStl(part.mesh), { components: 1 });
  });
});
