import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NEUTRAL_PALETTE, partColours } from '../src/components/viewport-rendering';

const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => statSync(join(dir, name)).isDirectory() ? files(join(dir, name)) : [join(dir, name)]);
const css = files('src').filter((file) => file.endsWith('.css'));
const saturationOf = (r: number, g: number, b: number) => {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  return max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
};
const saturation = (hex: string) => {
  const full = hex.length <= 5 ? [...hex.slice(1, 4)].map((c) => c + c).join('') : hex.slice(1, 7);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  return saturationOf(r, g, b);
};
const channel = (value: string) => value.endsWith('%') ? parseFloat(value) / 100 : parseFloat(value) / 255;
/** Saturation of every colour on a line: hex, rgb()/rgba(), hsl()/hsla(); named colours inside color-mix() count as fully saturated unless neutral. */
const saturations = (line: string): [string, number][] => [
  ...(line.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).map((hex): [string, number] => [hex, saturation(hex)]),
  ...[...line.matchAll(/rgba?\(([^)]*)\)/g)].map((match): [string, number] => {
    const [r, g, b] = match[1].split(/[\s,/]+/).filter(Boolean).slice(0, 3).map(channel);
    return [match[0], saturationOf(r, g, b)];
  }),
  ...[...line.matchAll(/hsla?\(([^)]*)\)/g)].map((match): [string, number] => [match[0], parseFloat(match[1].split(/[\s,/]+/).filter(Boolean)[1]) / 100]),
  ...[...line.matchAll(/color-mix\(([^;]*)\)/g)].flatMap((match) => match[1].split(/[\s,()]+/)
    .filter((word) => /^[a-z]+$/i.test(word) && !['in', 'srgb', 'oklab', 'oklch', 'lab', 'lch', 'hsl', 'var', 'white', 'black', 'transparent', 'currentcolor'].includes(word.toLowerCase()))
    .map((word): [string, number] => [word, 1])),
];

describe('black-and-white theme', () => {
  it('uses only neutral colours, apart from the error red', () => {
    for (const file of css) for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      if (/--danger/.test(line)) continue;
      for (const [colour, value] of saturations(line)) expect(value, `${file}: ${colour} in ${line.trim()}`).toBeLessThanOrEqual(0.08);
    }
  });
  it('catches chromatic hex, rgb(), hsl() and color-mix() colours', () => {
    expect(saturations('a { color: #d96b43; }')[0][1]).toBeGreaterThan(0.08);
    expect(saturations('a { color: rgb(217 107 67 / 50%); }')[0][1]).toBeGreaterThan(0.08);
    expect(saturations('a { color: rgba(217, 107, 67, .5); }')[0][1]).toBeGreaterThan(0.08);
    expect(saturations('a { color: hsl(16deg 67% 56%); }')[0][1]).toBeGreaterThan(0.08);
    expect(saturations('a { color: color-mix(in srgb, orange 40%, var(--text)); }')[0][1]).toBeGreaterThan(0.08);
    expect(saturations('a { color: rgb(0 0 0 / 35%); background: color-mix(in srgb, var(--text) 8%, transparent); }').every(([, value]) => value === 0)).toBe(true);
  });
  it('has no accent tokens left', () => {
    for (const file of css) expect(readFileSync(file, 'utf8'), file).not.toMatch(/--accent/);
  });
  it('defines a dark variant that follows the system setting', () => {
    const tokens = readFileSync('src/styles/tokens.css', 'utf8');
    const dark = tokens.slice(tokens.indexOf('@media (prefers-color-scheme: dark)'));
    for (const token of ['--background', '--surface', '--text', '--primary', '--primary-text']) expect(dark).toContain(token);
  });
  it('previews parts in neutral greys, plate and letters in two different greys', () => {
    for (const [r, g, b] of NEUTRAL_PALETTE) expect(r === g && g === b).toBe(true);
    // a two-piece plate part with coloured pieces is still painted grey
    const mesh = { positions: new Float32Array(18), indices: Uint32Array.from([0, 1, 2, 3, 4, 5]), parts: [{ previewTriangles: 2, previewPieces: [{ triangles: 1, colour: [1, 0, 0] }, { triangles: 1, colour: [0, 1, 0] }] }] } as never;
    const colours = partColours(mesh)!;
    expect(colours[0]).toBe(colours[1]);
    expect(colours[0]).not.toBe(colours[9]);
  });
});
