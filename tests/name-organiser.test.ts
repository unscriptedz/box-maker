import { readFileSync } from 'node:fs';
import { BLOCK_NAME_ORGANISER } from './helpers/name-organiser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_NAME_ORGANISER, nameOrganiserDescriptor, PLAQUE_DEFAULTS, type NameOrganiserParameters } from '../src/generators/name-organiser/parameters';
import { parseNameOrganiserParameters, parseStoredNameOrganiser } from '../src/generators/name-organiser/schema';
import { nameOrganiserFiles, nameOrganiserStorage } from '../src/generators/name-organiser/persistence';
import { editNameOrganiserNumber, nameMetrics, plateWidth, renderedName, nameOrganiserWarnings, toTray, trayHeight, trayLength, validateNameOrganiser, withLayout } from '../src/generators/name-organiser/layout';
import { formatMm } from '../src/generators/storage-organiser/layout';
import { renderName } from '../src/geometry/name-text';
import { nameOrganiserStudioModule } from '../src/generators/name-organiser/studio';

describe('name organiser schema and persistence', () => {
  let items: Map<string, string>;
  beforeEach(() => {
    items = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key),
    });
  });

  it('round-trips defaults through the strict parser and the JSON codec', () => {
    const p = nameOrganiserDescriptor.createDefaultParameters();
    expect(nameOrganiserDescriptor.id).toBe('name-organiser');
    expect(p).toEqual(DEFAULT_NAME_ORGANISER);
    expect(p).not.toBe(DEFAULT_NAME_ORGANISER);
    expect(parseNameOrganiserParameters(JSON.parse(JSON.stringify(p)))).toEqual(p);
    const file = nameOrganiserFiles.encode({ name: 'Chloe caddy', parameters: p });
    expect(JSON.parse(file)).toMatchObject({ format: 'formbox-name-organiser', version: 1, units: 'mm' });
    expect(nameOrganiserFiles.format).toBe('formbox-name-organiser');
    expect(nameOrganiserFiles.decode(file)).toEqual({ name: 'Chloe caddy', parameters: p });
  });

  it.each([
    ['an extra field', { extra: 1 }],
    ['a custom length without custom mode', { trayLength: 200 }],
    ['custom mode without a length', { lengthMode: 'custom' }],
    ['an unknown font', { font: 'comic' }],
    ['a multi-line name', { name: 'a\nb' }],
    ['a name over 24 characters', { name: 'x'.repeat(25) }],
    ['a non-numeric depth', { letterDepth: '20' }],
    ['a missing layout', { layout: undefined }],
    ['positions that do not match the columns', { layout: { ...BLOCK_NAME_ORGANISER.layout, columnPositions: [80] } }],
  ])('rejects %s', (_, overrides) => {
    const candidate: Record<string, unknown> = { ...BLOCK_NAME_ORGANISER, ...overrides };
    if (overrides.layout === undefined && 'layout' in overrides) delete candidate.layout;
    expect(() => parseNameOrganiserParameters(candidate)).toThrow();
    expect(parseStoredNameOrganiser(candidate)).toBeNull();
  });

  it('accepts a custom length and arranged dividers', () => {
    const p: NameOrganiserParameters = { ...BLOCK_NAME_ORGANISER, lengthMode: 'custom', trayLength: 250, layout: { ...BLOCK_NAME_ORGANISER.layout, columnPositions: [80, 160] } };
    expect(parseNameOrganiserParameters(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(parseStoredNameOrganiser(p)).toEqual(p);
  });

  it('rejects files of another format with a name organiser message', () => {
    expect(() => nameOrganiserFiles.decode(JSON.stringify({ format: 'formbox-organiser', version: 1, units: 'mm', design: { name: 'x', parameters: {} } }))).toThrow(/not a Formbox name organiser file/);
  });

  it('uses its own storage keys', () => {
    expect(nameOrganiserStorage.loadDesigns()).toEqual([]);
    nameOrganiserStorage.saveDesign({ id: 'n1', name: 'Chloe', parameters: BLOCK_NAME_ORGANISER, updatedAt: '2026-11-04T00:00:00.000Z' });
    nameOrganiserStorage.saveDraft({ id: 'n1', name: 'Chloe', parameters: BLOCK_NAME_ORGANISER });
    expect(JSON.parse(items.get('formbox.name-organisers.v1')!).designs).toHaveLength(1);
    expect(JSON.parse(items.get('formbox.name-organiser-draft.v1')!).parameters).toEqual(BLOCK_NAME_ORGANISER);
    expect(items.has('formbox.organisers.v1')).toBe(false);
    expect(nameOrganiserStorage.loadDesigns()[0].parameters).toEqual(BLOCK_NAME_ORGANISER);
  });
});

describe('name organiser layout', () => {
  const p = BLOCK_NAME_ORGANISER;
  it('fits the tray to the name and derives the organiser tray', () => {
    const metrics = nameMetrics(p)!;
    expect(trayLength(p)).toBeCloseTo(metrics.width, 9);
    expect(trayLength({ ...p, endMargin: 5 })).toBeCloseTo(metrics.width + 10, 9);
    expect(trayLength({ ...p, lengthMode: 'custom', trayLength: 300 })).toBe(300);
    expect(trayLength({ ...p, name: '   ' })).toBe(10);
    expect(toTray(p)).toEqual({ length: trayLength(p), width: 80, height: 50, wallThickness: 3, floorThickness: 3, layout: p.layout });
    expect(withLayout(p, { ...toTray(p), length: 999, layout: { ...p.layout, columns: 4 } })).toEqual({ ...p, layout: { ...p.layout, columns: 4 } });
    expect(metrics.length).toBeCloseTo(trayLength(p), 9);
    expect(metrics.height).toBeCloseTo(45, 9);
    expect(metrics.overallDepth).toBeCloseTo(99, 9);
    expect(metrics.overallHeight).toBe(50);
    expect(nameMetrics({ ...p, name: '' })).toBeNull();
  });
  it('validates ranges, names and pockets', () => {
    expect(validateNameOrganiser(p)).toEqual([]);
    expect(validateNameOrganiser({ ...p, name: '   ' })).toEqual(['Type a name with at least one letter.']);
    expect(validateNameOrganiser({ ...p, name: 'ZO★' })[0]).toContain('does not contain: ★');
    expect(validateNameOrganiser({ ...p, wallThickness: 1.4 })).toContain('Wall thickness must be at least 1.6 mm so the 1 mm pockets leave 0.6 mm of wall.');
    expect(validateNameOrganiser({ ...p, letterHeight: 5 })).toContain('Letter height must be between 10 and 200 mm.');
    expect(validateNameOrganiser({ ...p, lengthMode: 'custom' })).toContain('Tray length must be between 10 and 500 mm.');
    expect(validateNameOrganiser({ ...p, name: 'É', trayHeight: 20, letterHeight: 60 })).toContain('Part of the name sits above the tray with nothing behind it. Increase the tray height or reduce the letter height.');
    expect(validateNameOrganiser({ ...p, lengthMode: 'custom', trayLength: 60 })).toContain('Part of the name falls beyond the tray ends. Increase the tray length or reduce the letter size.');
    expect(validateNameOrganiser({ ...p, lengthMode: 'custom', trayLength: trayLength(p) - 10 })[0]).toContain('The name is wider than the tray.');
    expect(validateNameOrganiser({ ...p, layout: { ...p.layout, columns: 200 } })).not.toEqual([]);
    expect(validateNameOrganiser({ ...p, pocketDepth: 0, wallThickness: 0.6 })).toEqual([]);
  });
  it('warns about build plates', () => {
    expect(nameOrganiserWarnings(p)).toEqual([`Overall length ${formatMm(trayLength(p))} mm exceeds a 180 mm bed (A1 mini).`]);
    expect(nameOrganiserWarnings({ ...p, name: 'JO' })).toEqual([]);
    expect(nameOrganiserWarnings({ ...p, name: 'MELANIE ROSE' })).toEqual([expect.stringContaining('exceeds a 256 mm bed')]);
    expect(nameOrganiserWarnings({ ...p, name: '' })).toEqual([]);
  });
  it('rescales arranged dividers when an edit changes the fitted length', () => {
    const arranged: NameOrganiserParameters = { ...p, layout: { ...p.layout, columnPositions: [50, 150] } };
    const longer = editNameOrganiserNumber(arranged, 'letterSpacing', 10);
    expect(longer.letterSpacing).toBe(10);
    expect(longer.layout.columnPositions![0] / (trayLength(longer) - 6)).toBeCloseTo(50 / (trayLength(arranged) - 6), 9);
    const columns = editNameOrganiserNumber(arranged, 'columns', 4);
    expect(columns.layout.columns).toBe(4);
    expect(columns.layout.columnPositions).toBeUndefined();
    expect(editNameOrganiserNumber(p, 'trayLength', 300)).toEqual({ ...p, trayLength: 300 });
  });
});

describe('name organiser contact and depth rules', () => {
  const p = BLOCK_NAME_ORGANISER;
  // Regression: bounding boxes overlapped the tray while the outlines did not.
  it('rejects letters whose outlines miss the tray even when their bounding boxes overlap it', () => {
    const tt = { ...p, name: 'TT', letterHeight: 60, lengthMode: 'custom' as const, trayHeight: 5, layout: { ...p.layout, columns: 1 } };
    // A 10 mm tray sits between the stems; only the crossbars reach over it, above the 5 mm rim.
    const second = renderName('TT', 'archivo-black', 60, 2)!.islands[1];
    expect(second.minX).toBeLessThan(5);
    const errors = validateNameOrganiser({ ...tt, trayLength: 10 });
    expect(errors).toContain('Part of the name falls beyond the tray ends. Increase the tray length or reduce the letter size.');
    expect(errors).toContain('Part of the name sits above the tray with nothing behind it. Increase the tray height or reduce the letter height.');
  });
  it('rejects marks touching the tray by less than 1 mm²', () => {
    // The accent on É is a separate piece above the letter.
    const olivia = { ...p, name: 'ÉVA', font: 'sniglet' as const, letterHeight: 60 };
    const dot = renderName('ÉVA', 'sniglet', 60, 2)!.islands.reduce((top, island) => island.minY > top.minY ? island : top);
    expect(validateNameOrganiser({ ...olivia, trayHeight: dot.minY + 0.05 })).toContain('Part of the name sits above the tray with nothing behind it. Increase the tray height or reduce the letter height.');
    const last = renderName('ÉVA', 'sniglet', 60, 2)!.islands.reduce((right, island) => island.minX > right.minX ? island : right);
    expect(validateNameOrganiser({ ...olivia, lengthMode: 'custom', trayLength: 2 * (last.minX + 0.05) })).toContain('Part of the name falls beyond the tray ends. Increase the tray length or reduce the letter size.');
  });
  it('requires letters to stand out of their pockets', () => {
    expect(validateNameOrganiser({ ...p, letterDepth: 2, pocketDepth: 5, wallThickness: 6 })).toContain('Letter depth must be at least 6 mm so the letters stand 1 mm proud of their 5 mm pockets.');
    expect(validateNameOrganiser({ ...p, letterDepth: 2, pocketDepth: 1 })).toEqual([]);
  });
});

describe('name organiser never overhangs', () => {
  const p = BLOCK_NAME_ORGANISER;
  it('rejects descenders that would hang below the letters', () => {
    // Capital Q's tail dips below the line in Archivo Black and Lilita One, not in Sniglet.
    expect(validateNameOrganiser({ ...p, name: 'QUINN', font: 'lilita-one' })).toContain('These letters hang below the others and cannot stand flat: Q. Choose another font.');
    expect(validateNameOrganiser({ ...p, name: 'QUINN', font: 'sniglet' })).toEqual([]);
  });
  it('never lets the name reach past the tray ends', () => {
    const width = renderName(p.name, p.font, p.letterHeight, p.letterSpacing)!.width;
    expect(validateNameOrganiser({ ...p, lengthMode: 'custom', trayLength: width - 1 })).toContain(`The name is wider than the tray. Use a tray length of at least ${formatMm(width)} mm, or Fit the name.`);
    expect(validateNameOrganiser({ ...p, lengthMode: 'custom', trayLength: width + 1 })).toEqual([]);
  });
});

describe('letter lift', () => {
  const p = BLOCK_NAME_ORGANISER;
  it('defaults to 2 mm and counts toward the overall height', () => {
    expect(p.letterLift).toBe(2);
    expect(nameMetrics({ ...p, letterHeight: 60, trayHeight: 50 })!.overallHeight).toBeCloseTo(62, 9);
  });
  it('keeps tray material under the pockets', () => {
    expect(validateNameOrganiser({ ...p, letterLift: 0.5 })).toContain('Letter lift must be at least 0.75 mm so the tray keeps a solid 0.6 mm strip under the letter pockets.');
    expect(validateNameOrganiser({ ...p, letterLift: 0, pocketDepth: 0 })).toEqual([]);
  });
  it('measures tray contact with the letters lifted', () => {
    const top = renderName('É', 'archivo-black', 60, 2)!.islands.reduce((a, b) => a.minY > b.minY ? a : b);
    // The accent touches a tray just tall enough once the 2 mm lift is added.
    expect(validateNameOrganiser({ ...p, name: 'É', letterHeight: 60, trayHeight: top.minY + 2 + 3 })).toEqual([]);
    expect(validateNameOrganiser({ ...p, name: 'É', letterHeight: 60, trayHeight: top.minY + 1 })).toContain('Part of the name sits above the tray with nothing behind it. Increase the tray height or reduce the letter height.');
  });
});

describe('capitals only', () => {
  it('defaults to a capital name and rejects lowercase letters', () => {
    expect(BLOCK_NAME_ORGANISER.name).toBe('CHLOE');
    expect(validateNameOrganiser({ ...BLOCK_NAME_ORGANISER, name: 'Chloe' })).toContain('Names use capital letters only: h l o e.');
    expect(validateNameOrganiser({ ...BLOCK_NAME_ORGANISER, name: 'ZOË 2' })).toEqual([]);
  });
  it('fits the default capital name on a 256 mm plate', () => {
    expect(trayLength(BLOCK_NAME_ORGANISER)).toBeLessThanOrEqual(256);
  });
});

describe('plaque parameters', () => {
  it('starts new designs as a plaque with the approved defaults', () => {
    expect(nameOrganiserDescriptor.createDefaultParameters()).toMatchObject({
      frontStyle: 'plaque', plateOutline: 'follow', plateBorder: 5, plateThickness: 6, letterRelief: 4,
      plateEdgeRadius: 1, boxShape: 'rounded', trayHeightMode: 'plate', letterLift: 0,
    });
  });
  it.each(['A', 'JO', 'ELI', 'CHLOE', 'MELANIE'])('accepts %s with the default plaque', (name) => {
    expect(validateNameOrganiser({ ...DEFAULT_NAME_ORGANISER, name })).toEqual([]);
  });
  // Review focus 2: narrow and short names stay valid; the back corners shrink to fit.
  it.each(['archivo-black', 'sniglet', 'lilita-one', 'titan-one', 'bowlby-one'] as const)('accepts every single capital and short names with the default plaque in %s', (font) => {
    const names = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'JO', 'AL', 'LI', 'IV', 'TJ', 'ELI', 'IAN'];
    for (const name of names) expect(validateNameOrganiser({ ...DEFAULT_NAME_ORGANISER, name, font }), name).toEqual([]);
  });
  it('rejects a custom box too short for the name', () => {
    const p = { ...DEFAULT_NAME_ORGANISER, lengthMode: 'custom' as const, trayLength: 50 };
    expect(validateNameOrganiser(p)).toContainEqual(expect.stringMatching(/at least .* mm long to fit the name/));
  });
  it('makes the box as tall as the plate and fits it to the name and border', () => {
    const p = DEFAULT_NAME_ORGANISER;
    const rendered = renderedName(p)!;
    const lowest = Math.min(...rendered.polygons.flat().map(([, y]) => y));
    expect(trayLength(p)).toBeCloseTo(rendered.width + 2 * p.plateBorder, 9);
    expect(trayLength({ ...p, endMargin: 4 })).toBeCloseTo(rendered.width + 2 * (p.plateBorder + 4), 9);
    expect(plateWidth(p)).toBe(trayLength(p));
    // Owner decision 2026-11-08: the rim is the plate top, one border above the
    // letters' real top; their lowest point sits one border above the plate bottom.
    expect(trayHeight(p)).toBeCloseTo(p.letterLift + p.plateBorder + rendered.height - lowest + p.plateBorder, 9);
    expect(trayHeight({ ...p, letterLift: 3 })).toBeCloseTo(3 + 2 * p.plateBorder + rendered.height - lowest, 9);
    expect(trayHeight({ ...p, trayHeightMode: 'custom', trayHeight: 33 })).toBe(33);
  });
  it('keeps a full border above the letters for a font with descenders', () => {
    const p = { ...DEFAULT_NAME_ORGANISER, name: 'JQ', font: 'titan-one' as const };
    const rendered = renderedName(p)!;
    const lowest = Math.min(...rendered.polygons.flat().map(([, y]) => y));
    expect(lowest).toBeLessThan(-0.1 * p.letterHeight);
    expect(trayHeight(p) - p.letterLift).toBeCloseTo(2 * p.plateBorder + rendered.height - lowest, 9);
    expect(validateNameOrganiser(p)).toEqual([]);
  });
  it('reads files saved before plaques existed as block letters', () => {
    const old: Record<string, unknown> = JSON.parse(JSON.stringify(BLOCK_NAME_ORGANISER));
    for (const key of ['frontStyle', 'plateOutline', 'plateBorder', 'bumpSize', 'plateThickness', 'letterRelief', 'plateEdgeRadius', 'boxShape', 'trayHeightMode']) delete old[key];
    expect(parseNameOrganiserParameters(old)).toEqual({ ...old, ...PLAQUE_DEFAULTS });
    expect(PLAQUE_DEFAULTS).toMatchObject({ frontStyle: 'block', trayHeightMode: 'custom' });
  });
  it.each([
    ['an unknown front style', { frontStyle: 'sign' }], ['an unknown outline', { plateOutline: 'star' }], ['an unknown box shape', { boxShape: 'oval' }],
    ['a non-numeric border', { plateBorder: '7' }],
  ])('rejects %s', (_, overrides) => {
    expect(() => parseNameOrganiserParameters({ ...BLOCK_NAME_ORGANISER, ...overrides })).toThrow();
  });
});

describe('cloud settings from older designs', () => {
  const manifest = JSON.parse(readFileSync(new URL('../validation/name-organiser-stl/manifest.json', import.meta.url), 'utf8')) as { file: string; parameters: Record<string, unknown> }[];
  const legacyBlockFile = manifest.find(({ file }) => file === '01-default-tray.stl')!.parameters;
  it('opens designs saved with cloud settings as plain ones', () => {
    const saved = { ...legacyBlockFile, frontStyle: 'plaque', plateOutline: 'cloud', boxShape: 'cloud', bumpSize: 14, rimCloud: { back: true, left: true, right: false }, rimBumpSize: 8 };
    const p = parseNameOrganiserParameters(saved);
    expect(p.plateOutline).toBe('follow');
    expect(p.boxShape).toBe('rounded');
    expect(p).not.toHaveProperty('rimCloud');
    expect(p).not.toHaveProperty('bumpSize');
    expect(p).not.toHaveProperty('rimBumpSize');
  });
  it('has no cloud defaults', () => {
    expect(DEFAULT_NAME_ORGANISER.boxShape).toBe('rounded');
    expect(Object.keys(DEFAULT_NAME_ORGANISER)).not.toContain('rimCloud');
  });
});

describe('new fonts in block style', () => {
  it('checks tray contact for overlapping glyph pieces together', () => {
    // Extra block draws part of the Ë dot as a separate sliver that overlaps the dot.
    expect(validateNameOrganiser({ ...BLOCK_NAME_ORGANISER, name: 'ZOË', font: 'bowlby-one', letterHeight: 40, trayHeight: 40 })).toEqual([]);
  });
  it('rejects a hanging J in block style only', () => {
    expect(validateNameOrganiser({ ...BLOCK_NAME_ORGANISER, name: 'JO', font: 'titan-one' })).toContain('These letters hang below the others and cannot stand flat: J. Choose another font.');
    expect(validateNameOrganiser({ ...DEFAULT_NAME_ORGANISER, name: 'JO', font: 'titan-one' }).join(' ')).not.toContain('hang below');
  });
});

describe('design summary', () => {
  const detail = (p: NameOrganiserParameters) => nameOrganiserStudioModule.summaryRows(p).find(({ label }) => label.startsWith('Overall'))!.detail;
  it('describes the spare length at each end truthfully', () => {
    expect(detail({ ...DEFAULT_NAME_ORGANISER, endMargin: 4 })).toBe('The box fits the name and its 5 mm border, with 4 mm spare at each end.');
    expect(detail({ ...BLOCK_NAME_ORGANISER, endMargin: 0 })).toBe('The tray fits the name with 0 mm spare at each end.');
    expect(detail({ ...DEFAULT_NAME_ORGANISER, lengthMode: 'custom', trayLength: 300 })).toBe('Custom length.');
  });
});

describe('plaque default size', () => {
  it('fits the default plaque on a 256 mm plate', () => {
    expect(DEFAULT_NAME_ORGANISER.frontStyle).toBe('plaque');
    expect(trayLength(DEFAULT_NAME_ORGANISER)).toBeLessThanOrEqual(256);
    expect(nameOrganiserWarnings(DEFAULT_NAME_ORGANISER).join(' ')).not.toContain('256 mm');
  });
});
describe('joined letter spacing', () => {
  it('joins block letters in new designs and keeps old files on custom spacing', () => {
    expect(nameOrganiserDescriptor.createDefaultParameters()).toMatchObject({ spacingMode: 'join', letterOverlap: 1.5 });
    expect(PLAQUE_DEFAULTS).toMatchObject({ spacingMode: 'custom', letterOverlap: 1.5 });
    const old: Record<string, unknown> = JSON.parse(JSON.stringify(BLOCK_NAME_ORGANISER));
    delete old.spacingMode; delete old.letterOverlap;
    expect(parseNameOrganiserParameters(old)).toMatchObject({ spacingMode: 'custom', letterOverlap: 1.5 });
    const saved = { ...BLOCK_NAME_ORGANISER, spacingMode: 'join' as const, letterOverlap: 3 };
    expect(parseNameOrganiserParameters(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });
  it.each([['an unknown spacing mode', { spacingMode: 'tight' }], ['a non-numeric overlap', { letterOverlap: '2' }]])('rejects %s', (_, overrides) => {
    expect(() => parseNameOrganiserParameters({ ...BLOCK_NAME_ORGANISER, ...overrides })).toThrow();
  });
  it('limits the letter overlap', () => {
    expect(validateNameOrganiser({ ...BLOCK_NAME_ORGANISER, spacingMode: 'join', letterOverlap: 0.2 })).toContain('Letter overlap must be between 0.5 and 10 mm.');
    expect(validateNameOrganiser({ ...BLOCK_NAME_ORGANISER, spacingMode: 'join', letterOverlap: 11 })).toContain('Letter overlap must be between 0.5 and 10 mm.');
  });
  it('joins only block letters in join mode', () => {
    const block = { ...BLOCK_NAME_ORGANISER, spacingMode: 'join' as const, letterOverlap: 1.5 };
    expect(renderedName(block)).toEqual(renderName(block.name, block.font, block.letterHeight, block.letterSpacing, { overlap: 1.5 }));
    expect(renderedName({ ...block, letterOverlap: 3 })!.width).toBeLessThan(renderedName(block)!.width);
    expect(renderedName({ ...block, spacingMode: 'custom' })).toEqual(renderName(block.name, block.font, block.letterHeight, block.letterSpacing));
    expect(renderedName({ ...block, frontStyle: 'plaque' })).toEqual(renderName(block.name, block.font, block.letterHeight, block.letterSpacing));
  });
});
