import { BLOCK_NAME_ORGANISER } from './helpers/name-organiser';
import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { initManifold, type ManifoldModule } from '../src/geometry/manifold';
import { encodeBinaryStl } from '../src/geometry/stl';
import { generateGeometry } from '../src/generators';
import { renderName } from '../src/geometry/name-text';
import { FONT_IDS } from '../src/fonts';
import { DEFAULT_NAME_ORGANISER, type NameOrganiserParameters } from '../src/generators/name-organiser/parameters';
import { renderedName, toTray, trayHeight, trayLength, validateNameOrganiser } from '../src/generators/name-organiser/layout';
import { buildNameOrganiserSolids } from '../src/generators/name-organiser/generate';
import { inspectStl } from './helpers/inspect-stl';

let module: ManifoldModule;
beforeAll(async () => {
  module = await initManifold({ wasmBinary: await readFile(new URL('../node_modules/manifold-3d/manifold.wasm', import.meta.url)) });
}, 20_000);

const build = (overrides: Partial<NameOrganiserParameters> = {}) => generateGeometry(module, 'name-organiser', { ...BLOCK_NAME_ORGANISER, ...overrides });

describe('name organiser CAD', () => {
  it('builds a tray with pockets and face-down letters as two closed parts', () => {
    const mesh = build();
    expect(mesh.parts!.map((part) => [part.id, part.label, part.filename])).toEqual([['tray', 'tray', 'tray'], ['letters', 'letters', 'letters']]);
    const [tray, letters] = mesh.parts!;
    expect(inspectStl(encodeBinaryStl(tray.mesh)).volume).toBeCloseTo(tray.mesh.volume, 1);
    const flat = inspectStl(encodeBinaryStl(letters.mesh), { components: 5 });
    expect(flat.volume).toBeCloseTo(letters.mesh.volume, 1);
    expect(letters.mesh.bounds.min[2]).toBeCloseTo(0, 5);
    expect(letters.mesh.bounds.max[2]).toBeCloseTo(20, 5);
    expect(letters.mesh.bounds.max[1] - letters.mesh.bounds.min[1]).toBeCloseTo(45, 4);
    expect(letters.mesh.bounds.max[1] + letters.mesh.bounds.min[1]).toBeCloseTo(0, 4);
    const plain = generateGeometry(module, 'storage-organiser', toTray(BLOCK_NAME_ORGANISER));
    expect(tray.mesh.volume).toBeLessThan(plain.volume);
    expect(plain.volume - tray.mesh.volume).toBeLessThan(renderName('CHLOE', 'archivo-black', 45, 2)!.width * 45 * 1 * 1.2);
    expect(tray.mesh.bounds).toEqual(plain.bounds);
    expect(mesh.triangleCount).toBe(tray.previewTriangles + letters.previewTriangles);
    expect(mesh.bounds.min[1]).toBeCloseTo(-40 - 19, 5);
    expect(mesh.bounds.max[1]).toBeCloseTo(40, 5);
    expect(mesh.bounds.min[2]).toBeCloseTo(0, 5);
    expect(mesh.volume).toBeCloseTo(tray.mesh.volume + letters.mesh.volume, 6);
  });

  it('keeps letters clear of the tray by the pocket clearance', () => {
    const allocated: { delete(): void }[] = [];
    const own = <T extends { delete(): void }>(value: T): T => { allocated.push(value); return value; };
    try {
      const { tray, letters } = buildNameOrganiserSolids(module, BLOCK_NAME_ORGANISER, own);
      expect(own(tray.intersect(letters)).volume()).toBeCloseTo(0, 6);
      const tight = buildNameOrganiserSolids(module, { ...BLOCK_NAME_ORGANISER, pocketClearance: 0 }, own).tray;
      expect(tight.volume()).toBeGreaterThan(tray.volume());
      expect(own(tight.intersect(letters)).volume()).toBeCloseTo(0, 6);
      // Letters reach pocketDepth into the tray's front face.
      expect(letters.boundingBox().max[1]).toBeCloseTo(-40 + 1, 6);
    } finally { for (const value of allocated.reverse()) value.delete(); }
  });

  it('island count follows the name and merged letters', () => {
    expect(inspectStl(encodeBinaryStl(build({ name: 'ÉO', font: 'sniglet' }).parts![1].mesh), { components: 3 }).components).toBe(3);
    expect(inspectStl(encodeBinaryStl(build({ name: 'HH', letterSpacing: -15 }).parts![1].mesh), { components: 1 }).components).toBe(1);
  });

  it('splits letters joined only below the baseline, so each stands flat', () => {
    // Bowlby One's G overshoot touches the A only below the baseline, which is trimmed.
    const p = { name: 'O IGAXTI', font: 'bowlby-one', letterHeight: 42, letterSpacing: 2.1, spacingMode: 'custom' } as const;
    expect(inspectStl(encodeBinaryStl(build(p).parts![1].mesh), { components: 7 }).components).toBe(7);
  });

  it.each(FONT_IDS)('builds every font with accented capitals and J (%s)', (font) => {
    // Block letters stand on the desk, so a font whose J hangs below the line rejects it.
    if (renderName('ÉLISE JO', font, 50, 2)!.descenders.length) {
      expect(() => build({ font, name: 'ÉLISE JO', letterHeight: 50, trayHeight: 50 })).toThrow(/cannot stand flat: J./);
      return;
    }
    const mesh = build({ font, name: 'ÉLISE JO', letterHeight: 50, trayHeight: 50 });
    expect(mesh.parts).toHaveLength(2);
    expect(inspectStl(encodeBinaryStl(mesh.parts![0].mesh)).volume).toBeGreaterThan(0);
  });

  // Regression: pockets grazing the tray's underside, rim or fitted ends left
  // slivers that collapsed at Float32 STL precision.
  it.each(FONT_IDS)('builds closed trays when letters touch the tray faces (%s)', (font) => {
    for (const name of ['JODI', 'CHLOE', 'MIA', 'NOAH', 'ZOË', 'WYATT'].filter((candidate) => !renderName(candidate, font, 40, 2)!.descenders.length))
      for (const [letterHeight, trayHeight] of [[40, 40], [60, 60], [75, 75], [60, 67]])
        for (const pocketClearance of [0, 0.15])
          for (const endMargin of [0, 1]) {
            const label = `${name} ${letterHeight}/${trayHeight} clearance ${pocketClearance} margin ${endMargin}`;
            let mesh;
            try { mesh = build({ font, name, letterHeight, trayHeight, pocketClearance, endMargin }); }
            catch (error) { throw new Error(`${label}: ${(error as Error).message}`); }
            expect(inspectStl(encodeBinaryStl(mesh.parts![0].mesh)).volume, label).toBeGreaterThan(0);
          }
  }, 120_000);

  // Regression: a skirt spanned the whole piece above the rim, notching the
  // rim across the gap between the stems of an arch.
  it('keeps the rim intact between letter strokes that cross it', () => {
    // The legs of an A cross the rim and join above it at the apex.
    const p = { ...BLOCK_NAME_ORGANISER, name: 'A', letterHeight: 60, trayHeight: 40 };
    const rendered = renderName('A', 'archivo-black', 60, 2)!;
    const rim = p.trayHeight - 0.25 - p.letterLift;
    const inside = (x: number, y: number) => rendered.polygons.reduce((count, polygon) => count + polygon.filter((a, i) => {
      const b = polygon[(i + 1) % polygon.length];
      return (a[1] > y) !== (b[1] > y) && x < a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]);
    }).length, 0) % 2 === 1;
    const xs = Array.from({ length: 400 }, (_, i) => -rendered.width / 2 + rendered.width * (i + 0.5) / 400);
    const gap = xs.filter((x) => !inside(x, rim) && xs.some((left) => left < x - 2 && inside(left, rim)) && xs.some((right) => right > x + 2 && inside(right, rim)));
    expect(gap.length).toBeGreaterThan(10);
    const middle = gap[Math.floor(gap.length / 2)];
    const allocated: { delete(): void }[] = [];
    const own = <T extends { delete(): void }>(value: T): T => { allocated.push(value); return value; };
    try {
      const { tray } = buildNameOrganiserSolids(module, p, own);
      const probe = own(own(module.Manifold.cube([0.2, 0.2, 0.2], true)).translate([middle, -40 + 0.5, p.trayHeight - 0.25]));
      expect(own(tray.intersect(probe)).volume()).toBeCloseTo(0.008, 6);
    } finally { for (const value of allocated.reverse()) value.delete(); }
  });

  // Regression: letters reached the desk, and round ones dipped below the box.
  // Only the box's flat bottom may touch the desk; letters stand flat, lifted.
  it.each(FONT_IDS)('lifts every letter flat above the desk so only the tray touches it (%s)', (font) => {
    for (const name of ['CHLOE', 'GUS', 'NOAH', 'ÉVA']) {
      const allocated: { delete(): void }[] = [];
      const own = <T extends { delete(): void }>(value: T): T => { allocated.push(value); return value; };
      try {
        const { tray, letters } = buildNameOrganiserSolids(module, { ...BLOCK_NAME_ORGANISER, font, name }, own);
        expect(tray.boundingBox().min[2]).toBe(0);
        const bottoms = letters.decompose().map((piece) => { own(piece); return piece.boundingBox().min[2]; });
        expect(Math.min(...bottoms), name).toBeCloseTo(BLOCK_NAME_ORGANISER.letterLift, 9);
        // Every piece shares one flat bottom except an accent, which sits in its pocket above its letter.
        expect(bottoms.filter((bottom) => Math.abs(bottom - BLOCK_NAME_ORGANISER.letterLift) > 1e-9).length, name).toBe((name.match(/É/g) ?? []).length);
      } finally { for (const value of allocated.reverse()) value.delete(); }
    }
  });

  it('rejects floating marks and unsupported characters through the worker contract', () => {
    expect(() => build({ name: 'É', trayHeight: 20 })).toThrow(/above the tray/);
    expect(() => build({ name: '★' })).toThrow(/does not contain/);
    expect(() => build({ name: '  ' })).toThrow(/at least one letter/);
    expect(() => build({ name: 'Jiggly' })).toThrow(/capital letters only/);
    expect(() => build({ name: 'QUINN', font: 'lilita-one' })).toThrow(/hang below the others/);
    expect(() => build({ lengthMode: 'custom', trayLength: 60 })).toThrow(/beyond the tray ends/);
  });

  it('builds without pockets and with custom lengths', () => {
    const noPockets = build({ pocketDepth: 0 });
    expect(noPockets.parts![0].mesh.volume).toBeCloseTo(generateGeometry(module, 'storage-organiser', toTray({ ...BLOCK_NAME_ORGANISER, pocketDepth: 0 })).volume, 6);
    expect(noPockets.bounds.min[1]).toBeCloseTo(-60, 5);
    expect(build({ lengthMode: 'custom', trayLength: 300 }).parts![0].mesh.bounds.max[0]).toBeCloseTo(150, 5);
    // A tray shorter than the name would let letters overhang its ends.
    expect(() => build({ lengthMode: 'custom', trayLength: trayLength(BLOCK_NAME_ORGANISER) - 10 })).toThrow(/wider than the tray/);
  });
});

describe('block letters as the full-height front', () => {
  const block = (o: Partial<NameOrganiserParameters> = {}): NameOrganiserParameters => ({ ...DEFAULT_NAME_ORGANISER, frontStyle: 'block' as const, ...o });
  it('makes the box exactly as tall as the letters', () => {
    const p = block();
    expect(trayHeight(p)).toBeCloseTo(renderedName(p)!.height, 6);
  });
  it.each(['CHLOE', 'JO', 'A', 'ELI'])('prints %s as one front piece and one box', (name) => {
    const mesh = generateGeometry(module, 'name-organiser', block({ name }));
    const [tray, letters] = mesh.parts!;
    inspectStl(encodeBinaryStl(tray.mesh));
    inspectStl(encodeBinaryStl(letters.mesh), { components: 1 });
    expect(tray.mesh.bounds.max[2] - tray.mesh.bounds.min[2]).toBeCloseTo(trayHeight(block({ name })), 3);
  });
  it('prints one piece per word', () => {
    const [, letters] = generateGeometry(module, 'name-organiser', block({ name: 'ANN MARIE' })).parts!;
    inspectStl(encodeBinaryStl(letters.mesh), { components: 2 });
  });
  // Extra block draws part of each diaeresis dot as a separate sliver about 0.03 mm
  // from the dot; it must print as part of the dot, not as a loose stick.
  it.each([['ZOË', 20.571], ['HMÖ', 71.062]] as const)('fuses the diaeresis sliver of %s in Extra block into its dot', (name, letterHeight) => {
    const p = { ...BLOCK_NAME_ORGANISER, name, font: 'bowlby-one' as const, letterHeight, trayHeight: letterHeight + 10, pocketDepth: 0 };
    expect(validateNameOrganiser(p)).toEqual([]);
    // Z O E-body and two dots; H M O-body and two dots.
    inspectStl(encodeBinaryStl(build(p).parts![1].mesh), { components: 5 });
    const joined = block({ name, font: 'bowlby-one', letterHeight });
    inspectStl(encodeBinaryStl(generateGeometry(module, 'name-organiser', joined).parts![1].mesh), { components: 1 });
  });
  it('keeps two words two pieces at the smallest word gap', () => {
    for (const name of ['AB CD', 'LT TY']) {
      const [, letters] = generateGeometry(module, 'name-organiser', block({ name, letterSpacing: -20 })).parts!;
      inspectStl(encodeBinaryStl(letters.mesh), { components: 2 });
    }
  });
  // Review Important 2: accents, dots and quote marks that would float free are
  // bridged into their word, so each word still prints as one piece.
  it.each(FONT_IDS)('bridges accents and punctuation into one piece per word (%s)', (font) => {
    for (const name of ['ÉLODIE', 'ZOË', 'RENÉE', '"JO"', 'ZOË ÉLODIE']) {
      const p = block({ name, font });
      if (validateNameOrganiser(p).length) continue;
      const [, letters] = generateGeometry(module, 'name-organiser', p).parts!;
      try { inspectStl(encodeBinaryStl(letters.mesh), { components: name.split(' ').length }); }
      catch (error) { throw new Error(`${name}: ${(error as Error).message}`); }
    }
  });
  it.each(['ÉLODIE', 'ZOË', 'RENÉE'])('bridges %s in the default font into one front piece', (name) => {
    const p = block({ name });
    expect(validateNameOrganiser(p)).toEqual([]);
    const [, letters] = generateGeometry(module, 'name-organiser', p).parts!;
    inspectStl(encodeBinaryStl(letters.mesh), { components: 1 });
  });
});
