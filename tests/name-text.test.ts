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
    expect(Math.min(...ys)).toBeCloseTo(0, 6);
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
