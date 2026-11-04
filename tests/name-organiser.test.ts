import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_NAME_ORGANISER, nameOrganiserDescriptor, type NameOrganiserParameters } from '../src/generators/name-organiser/parameters';
import { parseNameOrganiserParameters, parseStoredNameOrganiser } from '../src/generators/name-organiser/schema';
import { nameOrganiserFiles, nameOrganiserStorage } from '../src/generators/name-organiser/persistence';
import { editNameOrganiserNumber, nameMetrics, nameOrganiserWarnings, toTray, trayLength, validateNameOrganiser, withLayout } from '../src/generators/name-organiser/layout';
import { formatMm } from '../src/generators/storage-organiser/layout';
import { renderName } from '../src/geometry/name-text';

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
    ['positions that do not match the columns', { layout: { ...DEFAULT_NAME_ORGANISER.layout, columnPositions: [80] } }],
  ])('rejects %s', (_, overrides) => {
    const candidate: Record<string, unknown> = { ...DEFAULT_NAME_ORGANISER, ...overrides };
    if (overrides.layout === undefined && 'layout' in overrides) delete candidate.layout;
    expect(() => parseNameOrganiserParameters(candidate)).toThrow();
    expect(parseStoredNameOrganiser(candidate)).toBeNull();
  });

  it('accepts a custom length and arranged dividers', () => {
    const p: NameOrganiserParameters = { ...DEFAULT_NAME_ORGANISER, lengthMode: 'custom', trayLength: 250, layout: { ...DEFAULT_NAME_ORGANISER.layout, columnPositions: [80, 160] } };
    expect(parseNameOrganiserParameters(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(parseStoredNameOrganiser(p)).toEqual(p);
  });

  it('rejects files of another format with a name organiser message', () => {
    expect(() => nameOrganiserFiles.decode(JSON.stringify({ format: 'formbox-organiser', version: 1, units: 'mm', design: { name: 'x', parameters: {} } }))).toThrow(/not a Formbox name organiser file/);
  });

  it('uses its own storage keys', () => {
    expect(nameOrganiserStorage.loadDesigns()).toEqual([]);
    nameOrganiserStorage.saveDesign({ id: 'n1', name: 'Chloe', parameters: DEFAULT_NAME_ORGANISER, updatedAt: '2026-11-04T00:00:00.000Z' });
    nameOrganiserStorage.saveDraft({ id: 'n1', name: 'Chloe', parameters: DEFAULT_NAME_ORGANISER });
    expect(JSON.parse(items.get('formbox.name-organisers.v1')!).designs).toHaveLength(1);
    expect(JSON.parse(items.get('formbox.name-organiser-draft.v1')!).parameters).toEqual(DEFAULT_NAME_ORGANISER);
    expect(items.has('formbox.organisers.v1')).toBe(false);
    expect(nameOrganiserStorage.loadDesigns()[0].parameters).toEqual(DEFAULT_NAME_ORGANISER);
  });
});

describe('name organiser layout', () => {
  const p = DEFAULT_NAME_ORGANISER;
  it('fits the tray to the name and derives the organiser tray', () => {
    const metrics = nameMetrics(p)!;
    expect(trayLength(p)).toBeCloseTo(metrics.width, 9);
    expect(trayLength({ ...p, endMargin: 5 })).toBeCloseTo(metrics.width + 10, 9);
    expect(trayLength({ ...p, lengthMode: 'custom', trayLength: 300 })).toBe(300);
    expect(trayLength({ ...p, name: '   ' })).toBe(10);
    expect(toTray(p)).toEqual({ length: trayLength(p), width: 80, height: 60, wallThickness: 3, floorThickness: 3, layout: p.layout });
    expect(withLayout(p, { ...toTray(p), length: 999, layout: { ...p.layout, columns: 4 } })).toEqual({ ...p, layout: { ...p.layout, columns: 4 } });
    expect(metrics.length).toBeCloseTo(trayLength(p), 9);
    expect(metrics.height).toBeCloseTo(60, 9);
    expect(metrics.overallDepth).toBeCloseTo(99, 9);
    expect(metrics.overallHeight).toBe(60);
    expect(nameMetrics({ ...p, name: '' })).toBeNull();
  });
  it('validates ranges, names and pockets', () => {
    expect(validateNameOrganiser(p)).toEqual([]);
    expect(validateNameOrganiser({ ...p, name: '   ' })).toEqual(['Type a name with at least one letter.']);
    expect(validateNameOrganiser({ ...p, name: 'Zo★' })[0]).toContain('does not contain: ★');
    expect(validateNameOrganiser({ ...p, wallThickness: 1.4 })).toContain('Wall thickness must be at least 1.6 mm so the 1 mm pockets leave 0.6 mm of wall.');
    expect(validateNameOrganiser({ ...p, letterHeight: 5 })).toContain('Letter height must be between 10 and 200 mm.');
    expect(validateNameOrganiser({ ...p, lengthMode: 'custom' })).toContain('Tray length must be between 10 and 500 mm.');
    expect(validateNameOrganiser({ ...p, name: 'i', trayHeight: 20, letterHeight: 60 })).toContain('Part of the name sits above the tray with nothing behind it. Increase the tray height or reduce the letter height.');
    expect(validateNameOrganiser({ ...p, lengthMode: 'custom', trayLength: 60 })).toContain('Part of the name falls beyond the tray ends. Increase the tray length or reduce the letter size.');
    expect(validateNameOrganiser({ ...p, lengthMode: 'custom', trayLength: trayLength(p) - 10 })).toEqual([]);
    expect(validateNameOrganiser({ ...p, layout: { ...p.layout, columns: 200 } })).not.toEqual([]);
    expect(validateNameOrganiser({ ...p, pocketDepth: 0, wallThickness: 0.6 })).toEqual([]);
  });
  it('warns about build plates', () => {
    expect(nameOrganiserWarnings(p)).toEqual([`Overall length ${formatMm(trayLength(p))} mm exceeds a 180 mm bed (A1 mini).`]);
    expect(nameOrganiserWarnings({ ...p, name: 'Jo' })).toEqual([]);
    expect(nameOrganiserWarnings({ ...p, name: 'Melanie Rose' })).toEqual([expect.stringContaining('exceeds a 256 mm bed')]);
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
  const p = DEFAULT_NAME_ORGANISER;
  // Regression: bounding boxes overlapped the tray while the outlines did not.
  it('rejects letters whose outlines miss the tray even when their bounding boxes overlap it', () => {
    const tt = { ...p, name: 'TT', lengthMode: 'custom' as const, trayHeight: 5, layout: { ...p.layout, columns: 1 } };
    // A 10 mm tray sits between the stems; only the crossbars reach over it, above the 5 mm rim.
    const second = renderName('TT', 'archivo-black', 60, 2)!.islands[1];
    expect(second.minX).toBeLessThan(5);
    const errors = validateNameOrganiser({ ...tt, trayLength: 10 });
    expect(errors).toContain('Part of the name falls beyond the tray ends. Increase the tray length or reduce the letter size.');
    expect(errors).toContain('Part of the name sits above the tray with nothing behind it. Increase the tray height or reduce the letter height.');
  });
  it('rejects marks touching the tray by less than 1 mm²', () => {
    const olivia = { ...p, name: 'Olivia', font: 'sniglet' as const };
    const dot = renderName('Olivia', 'sniglet', 60, 2)!.islands.reduce((top, island) => island.minY > top.minY ? island : top);
    expect(validateNameOrganiser({ ...olivia, trayHeight: dot.minY + 0.05 })).toContain('Part of the name sits above the tray with nothing behind it. Increase the tray height or reduce the letter height.');
    const last = renderName('Olivia', 'sniglet', 60, 2)!.islands.reduce((right, island) => island.minX > right.minX ? island : right);
    expect(validateNameOrganiser({ ...olivia, lengthMode: 'custom', trayLength: 2 * (last.minX + 0.05) })).toContain('Part of the name falls beyond the tray ends. Increase the tray length or reduce the letter size.');
  });
  it('requires letters to stand out of their pockets', () => {
    expect(validateNameOrganiser({ ...p, letterDepth: 2, pocketDepth: 5, wallThickness: 6 })).toContain('Letter depth must be at least 6 mm so the letters stand 1 mm proud of their 5 mm pockets.');
    expect(validateNameOrganiser({ ...p, letterDepth: 2, pocketDepth: 1 })).toEqual([]);
  });
});
