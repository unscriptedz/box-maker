import { describe, expect, it } from 'vitest';
import { FONT_IDS, FONT_LABELS, getFont } from '../src/fonts';
import { renderName, unsupportedNameCharacters } from '../src/geometry/name-text';
import type { Point2 } from '../src/geometry/types';

const signedArea = (polygon: Point2[]) => polygon.reduce((sum, [x, y], i) => { const [nx, ny] = polygon[(i + 1) % polygon.length]; return sum + x * ny - nx * y; }, 0) / 2;

describe('bundled fonts', () => {
  it.each(FONT_IDS)('%s parses once and has capital, lowercase and digit glyphs', (id) => {
    const font = getFont(id);
    for (const character of 'AZaz09') expect(font.data.glyphs[character]).toBeDefined();
    expect(getFont(id)).toBe(font);
    expect(FONT_LABELS[id]).toMatch(/\w/);
  });
  it('lists unsupported characters once and allows spaces', () => {
    expect(unsupportedNameCharacters('Zoë ★★', 'archivo-black')).toEqual(['★']);
    expect(unsupportedNameCharacters('a b', 'sniglet')).toEqual([]);
  });
});

describe('renderName', () => {
  it('scales the name to the requested height and centres it', () => {
    const rendered = renderName('Chloe', 'archivo-black', 60, 2)!;
    const ys = rendered.polygons.flat().map(([, y]) => y), xs = rendered.polygons.flat().map(([x]) => x);
    // Baseline at zero: only round overshoot (here C, o, e) dips below it.
    expect(Math.min(...ys)).toBeLessThan(0);
    expect(Math.min(...ys)).toBeGreaterThan(-0.1 * 60);
    expect(Math.max(...ys)).toBeCloseTo(60, 6);
    expect(Math.min(...xs) + Math.max(...xs)).toBeCloseTo(0, 6);
    expect(rendered.height).toBeCloseTo(60, 6);
    expect(rendered.width).toBeCloseTo(Math.max(...xs) - Math.min(...xs), 6);
  });
  it('adds letter spacing between characters only', () => {
    const tight = renderName('HH', 'lilita-one', 40, 0)!, loose = renderName('HH', 'lilita-one', 40, 5)!;
    expect(loose.width - tight.width).toBeCloseTo(5, 6);
    expect(renderName('H', 'lilita-one', 40, 5)!.width).toBeCloseTo(renderName('H', 'lilita-one', 40, 0)!.width, 6);
  });
  it('reports one island per outer contour with holes wound clockwise', () => {
    const rendered = renderName('io', 'sniglet', 30, 1)!;
    expect(rendered.islands).toHaveLength(3);
    expect(rendered.polygons.filter((polygon) => signedArea(polygon) < 0)).toHaveLength(1);
    expect(rendered.polygons.filter((polygon) => signedArea(polygon) > 0)).toHaveLength(3);
  });
  it('returns null for names without outlines', () => {
    expect(renderName('   ', 'archivo-black', 60, 2)).toBeNull();
    expect(renderName('', 'archivo-black', 60, 2)).toBeNull();
  });
});

describe('baseline and descenders', () => {
  it('puts the font baseline at zero and scales the tallest letter to the letter height', () => {
    const block = renderName('HHH', 'archivo-black', 60, 2)!;
    const ys = block.polygons.flat().map(([, y]) => y);
    expect(Math.min(...ys)).toBeCloseTo(0, 9);
    expect(Math.max(...ys)).toBeCloseTo(60, 9);
    const round = renderName('Chloe', 'archivo-black', 60, 2)!;
    const low = Math.min(...round.polygons.flat().map(([, y]) => y));
    expect(low).toBeLessThan(0);
    expect(low).toBeGreaterThan(-0.1 * 60);
    expect(Math.max(...round.polygons.flat().map(([, y]) => y))).toBeCloseTo(60, 9);
  });
  it('lists characters that hang below the baseline, once each, ignoring round overshoot', () => {
    expect(renderName('Jiggly pj', 'archivo-black', 60, 2)!.descenders).toEqual(['g', 'y', 'p', 'j']);
    expect(renderName('CHLOE', 'archivo-black', 60, 2)!.descenders).toEqual([]);
    expect(renderName('Gus', 'sniglet', 60, 2)!.descenders).toEqual([]);
    expect(renderName('Quinn', 'lilita-one', 60, 2)!.descenders).toEqual(['Q']);
  });
});

describe('style-named fonts', () => {
  it('offers five fonts under style names with neutral family names', () => {
    expect(FONT_IDS).toEqual(['archivo-black', 'sniglet', 'lilita-one', 'titan-one', 'bowlby-one']);
    expect(FONT_IDS.map((id) => FONT_LABELS[id])).toEqual(['Chunky block', 'Rounded', 'Playful', 'Bubble', 'Extra block']);
    for (const id of FONT_IDS) expect(getFont(id).data.familyName).toBe(FONT_LABELS[id]);
  });
});
