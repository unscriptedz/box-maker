import type { BoxParameters } from '../../src/generators/storage-box/parameters';
import type { OrganiserParameters } from '../../src/generators/storage-organiser/parameters';

// Deterministic generator: decimals up to 9 places, as typed values may be.
export function random(seed: number) {
  let state = seed;
  const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const decimal = (min: number, max: number) => Number((min + next() * (max - min)).toFixed(Math.floor(next() * 10)));
  const pick = <T,>(values: readonly T[]) => values[Math.floor(next() * values.length)];
  return { next, decimal, pick };
}

export function randomBox(seed: number): BoxParameters {
  const r = random(seed);
  return {
    outline: r.pick(['rectangle', 'rounded', 'polygon'] as const), width: r.decimal(10, 500), depth: r.decimal(10, 500), height: r.decimal(5, 500),
    wallThickness: r.decimal(0.6, 10), floorThickness: r.decimal(0.6, 10), cornerRadius: r.pick([0, r.decimal(0.1, 60)]), polygonSides: 3 + Math.floor(r.next() * 10),
    label: r.pick(['', ' ', 'SCREWS', 'B8O', 'Ünïcode?']), labelMode: r.pick(['raised', 'engraved'] as const), labelSize: r.decimal(2, 60), labelDepth: r.decimal(0.2, 10),
  };
}

export function randomOrganiser(seed: number): OrganiserParameters {
  const r = random(seed);
  const rows = 1 + Math.floor(r.next() * 20), columns = 1 + Math.floor(r.next() * 20);
  const height = r.decimal(5, 300);
  const p: OrganiserParameters = {
    length: r.decimal(10, 500), width: r.decimal(10, 500), height, wallThickness: r.decimal(0.6, 10), floorThickness: r.decimal(0.6, 10),
    layout: { kind: 'grid', rows, columns, dividerThickness: r.decimal(0.6, 5), dividerHeight: r.decimal(0.6, 200) },
  };
  const mode = r.pick([undefined, 'tray', 'custom'] as const);
  if (mode) p.layout.heightMode = mode;
  if (r.next() < 0.5) p.layout.columnPositions = Array.from({ length: columns - 1 }, (_, i) => r.decimal(i * 10, i * 10 + 9));
  if (r.next() < 0.5) p.layout.rowPositions = Array.from({ length: rows - 1 }, (_, i) => r.decimal(i * 10, i * 10 + 9));
  if (r.next() < 0.4) p.sideHeights = { front: height, back: r.decimal(5, height), left: r.decimal(5, height), right: r.decimal(5, height) };
  return p;
}
