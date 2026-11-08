import type { ManifoldModule } from '../../geometry/manifold';
import type { GeometryMesh } from '../../geometry/types';
import { buildBox, validateParameters } from '../storage-box/generate';
import { buildTrayWithWalls } from '../storage-organiser/generate';
import { formatMm, lowestSideHeight, validateTray } from '../storage-organiser/layout';
import { buildNameOrganiser } from '../name-organiser/generate';
import { validateNameOrganiser } from '../name-organiser/layout';
import { boxWalls, toNameOrganiserParameters, toStorageBoxParameters, toTrayDimensions } from './convert';
import { boxInner, dividerHeightAboveFloor, frontLayout, hasFront, nameOrganiserParameters, type Box } from './model';
import { buildRoundedTray } from './rounded-tray';
import { countSpaces, LEAF, spacesIssues } from './spaces';

/** The proven CAD builder a box is made with. */
export type BoxBuilder = 'storage-box' | 'tray' | 'rounded-tray' | 'name-organiser';

const hasLabel = (box: Box) => box.label.text.trim() !== '';

/** Old designs keep their builder so their STL stays byte-identical: a one-space
 * box goes to the Storage Box unless it is a plain rectangle that came from elsewhere. */
export function boxBuilder(box: Box): BoxBuilder {
  if (hasFront(box)) return 'name-organiser';
  const oneSpace = countSpaces(box.spaces) === 1;
  if (oneSpace && !box.sideHeights && (box.shape.outline !== 'rectangle' || hasLabel(box) || box.origin === 'storage-box')) return 'storage-box';
  if (box.shape.outline === 'rectangle') return 'tray';
  // Polygons have one space; validation explains any others.
  return box.shape.outline === 'polygon' ? 'storage-box' : 'rounded-tray';
}

/** Settings that no builder can combine. */
function combinationIssues(box: Box): string[] {
  const issues: string[] = [];
  const front = hasFront(box), walls = countSpaces(box.spaces) > 1, outline = box.shape.outline;
  if (hasLabel(box) && walls) issues.push('A floor label needs a box with one space. Remove the walls or clear the label.');
  if (hasLabel(box) && front) issues.push('A floor label cannot be combined with a name front.');
  if (hasLabel(box) && box.sideHeights) issues.push('A floor label cannot be combined with different wall heights.');
  if (box.sideHeights && outline !== 'rectangle') issues.push('Different wall heights need square corners.');
  if (box.sideHeights && front) issues.push('Different wall heights cannot be combined with a name front.');
  if (outline === 'polygon' && walls) issues.push('Polygon boxes have one space.');
  if (outline === 'polygon' && front) issues.push('Polygon boxes have no name front.');
  if (front && box.front.style === 'block' && outline !== 'rectangle') issues.push('Block letters need square corners.');
  if (front && !frontLayout(box)) issues.push('A name front needs walls that run the whole width or depth of the box.');
  return issues;
}

/** The organiser's divider checks: limits always, rim clearance only with walls. */
function dividerIssues(box: Box, insideHeight: number): string[] {
  const issues: string[] = [];
  for (const [name, value, max] of [['Divider thickness', box.dividers.thickness, 100], ['Divider height', box.dividers.height, 500]] as const) {
    if (!Number.isFinite(value) || value < 0.6 || value > max) issues.push(`${name} must be between 0.6 and ${max} mm.`);
  }
  if (issues.length) return issues;
  if (countSpaces(box.spaces) > 1 && dividerHeightAboveFloor(box) > insideHeight + 1e-9) issues.push(`Divider height is measured above the inside floor. Use ${formatMm(insideHeight)} mm or less so dividers stay below the tray rim.`);
  return issues;
}

function builderIssues(box: Box): string[] {
  switch (boxBuilder(box)) {
    case 'storage-box': return validateParameters(toStorageBoxParameters(box));
    case 'tray': {
      const tray = toTrayDimensions(box);
      const issues = validateTray(tray);
      return [...issues, ...dividerIssues(box, lowestSideHeight(tray) - tray.floorThickness)];
    }
    case 'rounded-tray': {
      // Storage Box limits for the outline; the label is checked as a combination.
      const issues = validateParameters({ ...toStorageBoxParameters({ ...box, spaces: LEAF }), label: '' });
      return [...issues, ...dividerIssues(box, box.height - box.floorThickness)];
    }
    case 'name-organiser': {
      if (!hasFront(box)) return [];
      const layout = frontLayout(box);
      return layout ? validateNameOrganiser(nameOrganiserParameters(box, layout)) : [];
    }
  }
}

/** Every reason the box cannot be built, in the words the editor shows. */
export function validateBox(box: Box): string[] {
  const combinations = combinationIssues(box);
  const spaces = spacesIssues(box.spaces, boxInner(box), box.dividers.thickness);
  // A builder's own limits only make sense for a combination it can build.
  if (combinations.length) return [...combinations, ...spaces];
  return [...new Set([...spaces, ...builderIssues(box)])];
}

/** One solid per box from the proven builders; old designs come out byte-identical. */
export function buildBoxDesign(module: ManifoldModule, box: Box): GeometryMesh {
  const issues = validateBox(box);
  if (issues.length) throw new Error(issues.join(' '));
  switch (boxBuilder(box)) {
    case 'storage-box': return buildBox(module, toStorageBoxParameters(box));
    case 'tray': return buildTrayWithWalls(module, toTrayDimensions(box), boxWalls(box));
    case 'rounded-tray': return buildRoundedTray(module, box);
    case 'name-organiser': return buildNameOrganiser(module, toNameOrganiserParameters(box));
  }
}
