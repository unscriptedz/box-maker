import type { Manifold } from 'manifold-3d';
import type { ManifoldModule } from '../../geometry/manifold';
import { composeParts, extractMesh } from '../../geometry/mesh';
import type { Colour, GeometryMesh } from '../../geometry/types';
import { boxSolid } from './box';
import { bridgeIslands, fuseFragments } from './bridge';
import { plateBottom, renderedName, toTray, trayHeight, validateNameOrganiser } from './layout';
import type { NameOrganiserParameters } from './parameters';
import { plateSolid, plateSolids } from './plate';

/** Preview colours for plaques, close to the owner's reference caddies. */
const BOX_COLOUR: Colour = [0.45, 0.66, 0.47];
const PLATE_COLOUR: Colour = [0.95, 0.95, 0.93];
const LETTER_COLOUR: Colour = [0.93, 0.45, 0.62];

type Own = <T extends { delete(): void }>(value: T) => T;

/** Hidden overlap so a pocket cut starts outside the front face rather than on it. */
const POCKET_OVERLAP = 0.05;
/** Pocket regions this close to a tray face are carried straight through it. */
const SKIRT_BAND = 0.5;
/** How far a skirt reaches past the face it crosses. */
const SKIRT_REACH = 1;
/** Pocket outline vertices closer than this (mm) are merged; far below print resolution. */
const POCKET_SIMPLIFY = 0.001;
/** How deep into each side a bridge reaches when joining an accent or mark to its
 * word, as a share of the letter height. */
const BRIDGE_REACH = 0.06;

type CrossSection = InstanceType<ManifoldModule['CrossSection']>;

/** Letters stand on Z = 0 and often reach the rim or the fitted tray ends, so a
 * pocket outline can graze a tray face at a shallow angle and leave slivers that
 * collapse in Float32 STL. Wherever the outline comes within SKIRT_BAND of the
 * underside, rim or either end, add a rectangle spanning that part of the outline
 * that crosses the face at right angles. The pocket only widens near the face,
 * so the letters still fit with at least the configured clearance. */
function skirtedPocket(module: ManifoldModule, pocket: CrossSection, length: number, height: number, own: Own): CrossSection {
  const far = length / 2 + height + 10;
  const rectangle = (x0: number, z0: number, x1: number, z1: number) => own(new module.CrossSection([[[x0, z0], [x1, z0], [x1, z1], [x0, z1]]], 'Positive'));
  // A skirt edge within SKIRT_BAND of any other face is pushed past that face too,
  // so no skirt edge can land on a face (for example a stem flush with a tray end
  // that also crosses the rim, at the corner).
  const skirtRectangle = (x0: number, z0: number, x1: number, z1: number) => rectangle(
    x0 < -length / 2 + SKIRT_BAND ? Math.min(x0, -length / 2 - SKIRT_REACH) : x0,
    z0 < SKIRT_BAND ? Math.min(z0, -SKIRT_REACH) : z0,
    x1 > length / 2 - SKIRT_BAND ? Math.max(x1, length / 2 + SKIRT_REACH) : x1,
    z1 > height - SKIRT_BAND ? Math.max(z1, height + SKIRT_REACH) : z1);
  const bands = [
    // Each band is a strip SKIRT_BAND either side of the face, so a skirt spans only
    // the strokes that actually cross the face, never the gaps between them.
    { band: rectangle(-far, -SKIRT_BAND, far, SKIRT_BAND), skirt: (b: { min: number[]; max: number[] }) => skirtRectangle(b.min[0], -SKIRT_REACH, b.max[0], SKIRT_BAND) },
    { band: rectangle(-far, height - SKIRT_BAND, far, height + SKIRT_BAND), skirt: (b: { min: number[]; max: number[] }) => skirtRectangle(b.min[0], height - SKIRT_BAND, b.max[0], height + SKIRT_REACH) },
    { band: rectangle(-length / 2 - SKIRT_BAND, -far, -length / 2 + SKIRT_BAND, far), skirt: (b: { min: number[]; max: number[] }) => skirtRectangle(-length / 2 - SKIRT_REACH, b.min[1], -length / 2 + SKIRT_BAND, b.max[1]) },
    { band: rectangle(length / 2 - SKIRT_BAND, -far, length / 2 + SKIRT_BAND, far), skirt: (b: { min: number[]; max: number[] }) => skirtRectangle(length / 2 - SKIRT_BAND, b.min[1], length / 2 + SKIRT_REACH, b.max[1]) },
  ];
  const skirts: CrossSection[] = [];
  for (const { band, skirt } of bands) {
    for (const piece of own(pocket.intersect(band)).decompose()) {
      own(piece);
      if (piece.area() > 0) skirts.push(skirt(piece.bounds()));
    }
  }
  const outline = skirts.length ? own(module.CrossSection.union([pocket, ...skirts])) : pocket;
  // Booleans and offsets can leave vertices closer than Float32 resolution, or
  // collinear on a skirt edge exactly where a tray face crosses it. Remove them.
  return own(outline.simplify(POCKET_SIMPLIFY));
}

/** The assembled solids: the pocketed tray and the letters seated in front of
 * it, in design coordinates. Every Manifold object is registered with `own`. */
export function buildNameOrganiserSolids(module: ManifoldModule, p: NameOrganiserParameters, own: Own): { tray: Manifold; letters: Manifold } {
  const errors = validateNameOrganiser(p);
  if (errors.length) throw new Error(errors.join(' '));
  const trayParameters = toTray(p);
  // The compartment box (or the plain organiser tray for block letters).
  let tray = boxSolid(module, p, own);
  const rendered = renderedName(p)!;
  // The font baseline is the desk. Trim round overshoot below it so every
  // letter stands flat on its whole foot instead of rocking on a curve.
  // Joined letters print one piece per word: an accent, dot or quote mark that
  // would float free is bridged to the nearest part of its word. Spaced letters
  // keep their pieces, but a font fragment almost touching its mark is fused into it.
  let outlines: CrossSection;
  if (p.spacingMode === 'join') {
    const words = [...new Set(rendered.words)].map((word) => {
      const shapes = rendered.shapes.filter((_, index) => rendered.words[index] === word);
      return bridgeIslands(module, own(new module.CrossSection(shapes.flat(), 'Positive')), BRIDGE_REACH * p.letterHeight, own);
    });
    outlines = words.length === 1 ? words[0] : own(module.CrossSection.union(words));
  } else outlines = fuseFragments(module, own(new module.CrossSection(rendered.polygons, 'Positive')), own);
  const span = rendered.width + rendered.height + 10;
  const aboveDesk = own(new module.CrossSection([[[-span, 0], [span, 0], [span, span], [-span, span]]], 'Positive'));
  // Stand the flat bottoms on the letter lift (at 0 they stand on the desk with the tray).
  const letters2D = own(own(outlines.intersect(aboveDesk)).translate([0, p.letterLift]));
  // The tray is centred on the origin, so its front face lies at -trayDepth / 2.
  const frontY = -p.trayDepth / 2;
  // Extruding along +Z then rotating +90° about X turns the 2D outline's Y into
  // design Z (up) and the extrusion into -Y (towards the front).
  const standing = (section: InstanceType<ManifoldModule['CrossSection']>, depth: number) =>
    own(own(own(section.extrude(depth)).rotate([90, 0, 0])).translate([0, frontY + p.pocketDepth, 0]));
  if (p.pocketDepth > 0) {
    const outline = p.pocketClearance > 0 ? own(letters2D.offset(p.pocketClearance, 'Round', 2, 16)) : letters2D;
    const pocket = standing(skirtedPocket(module, outline, trayParameters.length, trayHeight(p), own), p.pocketDepth + POCKET_OVERLAP);
    // A pocket corner can land exactly on a rim triangulation diagonal, leaving
    // a zero-area triangle; Manifold's tolerance-based simplify removes it.
    tray = own(own(tray.subtract(pocket)).simplify(POCKET_SIMPLIFY));
  }
  const letters = standing(letters2D, p.letterDepth);
  return { tray, letters };
}

/** A plaque assembled in design coordinates: the box, and the plate's slab and
 * letters standing against the box front, centred on it, its bottom at the plate
 * bottom (the letter lift, or seated on a sunk plate's pocket lip). `pieces` are
 * the plate's flat-printed solids. Every Manifold object is registered with `own`. */
export function buildPlaqueSolids(module: ManifoldModule, p: NameOrganiserParameters, own: Own) {
  const errors = validateNameOrganiser(p);
  if (errors.length) throw new Error(errors.join(' '));
  const box = boxSolid(module, p, own);
  const pieces = plateSolids(module, p, own);
  // Rotating +90° about X turns the plate's thickness into -Y (towards the front)
  // and its height into Z; its back face then meets the box front at -depth / 2.
  const stand = (solid: Manifold) => own(own(solid.rotate([90, 0, 0])).translate([0, -p.trayDepth / 2, plateBottom(p)]));
  return { box, slab: stand(pieces.slab), letters: stand(pieces.letters), pieces };
}

/** A plaque: the box, and the plate with its raised letters as one flat-printed piece.
 * The preview stands the plate against the box front: flush with the box sides, or
 * seated in the box's front pocket flush with its frame. */
function buildPlaque(module: ManifoldModule, p: NameOrganiserParameters, own: Own): GeometryMesh {
  const { box, slab, letters, pieces } = buildPlaqueSolids(module, p, own);
  const boxMesh = extractMesh(box);
  return composeParts([
    { id: 'box', label: 'box', filename: 'box', preview: boxMesh, mesh: boxMesh, colour: BOX_COLOUR },
    { id: 'plate', label: 'plate', filename: 'plate',
      preview: [{ mesh: extractMesh(slab), colour: PLATE_COLOUR }, { mesh: extractMesh(letters), colour: LETTER_COLOUR }],
      mesh: extractMesh(plateSolid(module, p, own, pieces)) },
  ]);
}

/** Preview mesh of both parts assembled, carrying each part's print-ready mesh for export. */
export function buildNameOrganiser(module: ManifoldModule, p: NameOrganiserParameters): GeometryMesh {
  const allocated: { delete(): void }[] = [];
  const own: Own = (value) => { allocated.push(value); return value; };
  try {
    if (p.frontStyle === 'plaque') return buildPlaque(module, p, own);
    const { tray, letters } = buildNameOrganiserSolids(module, p, own);
    // Lay the letters on their front face: a second +90° about X puts the front
    // face at the bottom; translate it onto Z = 0 and centre the name on Y.
    const rotated = own(letters.rotate([90, 0, 0]));
    const box = rotated.boundingBox();
    const flat = own(rotated.translate([0, -(box.min[1] + box.max[1]) / 2, -box.min[2]]));
    const trayMesh = extractMesh(tray);
    return composeParts([
      { id: 'tray', label: 'tray', filename: 'tray', preview: trayMesh, mesh: trayMesh },
      { id: 'letters', label: 'letters', filename: 'letters', preview: extractMesh(letters), mesh: extractMesh(flat) },
    ]);
  } finally {
    for (let index = allocated.length - 1; index >= 0; index--) allocated[index].delete();
  }
}
