import type { Manifold } from 'manifold-3d';
import type { ManifoldModule } from '../../geometry/manifold';
import { BOTTOM_CHAMFER, type NameOrganiserParameters } from './parameters';
import { plateOutline } from './plate-outline';

type CrossSection = InstanceType<ManifoldModule['CrossSection']>;
type Own = <T extends { delete(): void }>(value: T) => T;

/** 45° bevel on the letter tops, used when the relief is at least twice this, mm. */
export const LETTER_BEVEL = 0.4;
/** Stacked steps match a 0.2 mm layer height. */
const STEP = 0.2;
/** Hidden overlap between stacked steps, so no faces are coincident. */
const OVERLAP = 0.01;
const SEGMENTS = 48;
const SIMPLIFY = 0.001;

interface Layer { from: number; to: number; inset: number }

/** Extrude a stack of inset layers and join them into one solid. */
function stack(module: ManifoldModule, section: CrossSection, layers: readonly Layer[], own: Own): Manifold {
  const solids = layers.map(({ from, to, inset }, index) => {
    // Insetting can leave a doubled corner point; merge points closer than 1 µm.
    const shape = inset > 0 ? own(own(section.offset(-inset, 'Round', 2, SEGMENTS)).simplify(SIMPLIFY)) : section;
    const top = index < layers.length - 1 ? to + OVERLAP : to;
    return own(own(shape.extrude(top - from)).translate([0, 0, from]));
  });
  return solids.length === 1 ? solids[0] : own(module.Manifold.union(solids));
}

/** Evenly split [from, to] into steps no taller than STEP. */
function steps(from: number, to: number): [number, number][] {
  const count = Math.max(1, Math.ceil((to - from) / STEP - 1e-9));
  return Array.from({ length: count }, (_, index) => [from + (to - from) * index / count, from + (to - from) * (index + 1) / count]);
}

/** The plaque printed flat: back face on Z = 0, letters standing up.
 * The slab and letters are returned separately for a two-colour preview;
 * they overlap slightly and export as one piece. */
export function plateSolids(module: ManifoldModule, p: NameOrganiserParameters, own: Own): { slab: Manifold; letters: Manifold } {
  const { outline, letters } = plateOutline(module, p, own);
  const t = p.plateThickness, r = p.plateEdgeRadius;
  const layers: Layer[] = [];
  // Bottom chamfer: each step uses the inset at its lower edge, so the solid
  // stays inside a true 45° chamfer and the first layer cannot flare out.
  for (const [from, to] of steps(0, BOTTOM_CHAMFER)) layers.push({ from, to, inset: BOTTOM_CHAMFER - from });
  if (t - r > BOTTOM_CHAMFER) layers.push({ from: BOTTOM_CHAMFER, to: t - r, inset: 0 });
  // Rounded top edge: a quarter circle, each step inset by its upper edge.
  if (r > 0) for (const [from, to] of steps(t - r, t)) {
    const rise = to - (t - r);
    layers.push({ from, to, inset: r - Math.sqrt(Math.max(0, r * r - rise * rise)) });
  }
  const slab = stack(module, outline, layers, own);
  const relief = p.letterRelief;
  const letterLayers: Layer[] = relief >= 2 * LETTER_BEVEL
    ? [{ from: t - OVERLAP, to: t + relief - LETTER_BEVEL, inset: 0 },
      ...steps(t + relief - LETTER_BEVEL, t + relief).map(([from, to]) => ({ from, to, inset: from - (t + relief - LETTER_BEVEL) + LETTER_BEVEL / 2 }))]
    : [{ from: t - OVERLAP, to: t + relief, inset: 0 }];
  return { slab, letters: stack(module, letters, letterLayers, own) };
}

/** The printable plate: slab and letters as one piece. Capital letters' flat
 * bottoms line up on the slab's top face; merge the collinear points that leaves
 * (within 1 µm) so no zero-area triangle reaches the Float32 STL. */
export function plateSolid(module: ManifoldModule, p: NameOrganiserParameters, own: Own, pieces = plateSolids(module, p, own)): Manifold {
  const { slab, letters } = pieces;
  return own(own(slab.add(letters)).simplify(SIMPLIFY));
}
