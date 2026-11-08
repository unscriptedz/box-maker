import { Box as BoxIcon, Grid2X2, Type } from 'lucide-react';
import type { StudioModule } from '../../studio/types';
import { FONT_LABELS } from '../../fonts';
import { formatMm } from '../storage-organiser/layout';
import { BoxEditor } from './BoxEditor';
import { SpacePlan } from './SpacePlan';
import { boxFiles } from './file';
import { boxLibrary } from './library';
import { boxBuilder, boxMeasurements, hasFront, hasLabel, type Box } from './model';
import { boxDescriptor } from './parameters';
import { countSpaces } from './spaces';
import { BOX_STEPS } from './steps';
import { FRONT_FIELDS } from './front';
import { BOX_VIEWPORT_HINT, boxLabels, boxSurfaces, moveBoxSurface } from './viewport-editing';
import { BOX_PRINT_NOTE } from './DownloadPanel';
import './box.css';

const COMPARTMENT_FIELDS = ['dividerThickness', 'dividerHeight'];

const spaces = (box: Box) => {
  const count = countSpaces(box.spaces);
  return `${count} ${count === 1 ? 'space' : 'spaces'}`;
};

const shapeText = (box: Box) => box.shape.outline === 'rounded' ? `Rounded corners · ${formatMm(box.shape.cornerRadius)} mm`
  : box.shape.outline === 'polygon' ? `Polygon · ${box.shape.polygonSides} sides` : 'Square corners';

/** The name in My designs: what kind of box, and its name or spaces. */
export function describeBox(box: Box): string {
  if (hasFront(box)) return `${box.front.style === 'plaque' ? 'Plaque' : 'Block letters'} · ${box.front.name}`;
  if (box.shape.outline === 'polygon') return 'Polygon box';
  return `Box · ${spaces(box)}`;
}

/** The tray builder checks the box with the organiser's names: its Length is
 * the box's Width and its Width the box's Depth. */
export function formatBoxError(message: string, box: Box): string {
  if (boxBuilder(box) !== 'tray') return message;
  return message.replace(/\b(Length|Width) must be between/g, (_match, name: string) => `${name === 'Length' ? 'Width' : 'Depth'} must be between`);
}

function BoxHelp() {
  return <ol className="help-steps">
    <li><span>01</span><div><strong>Size</strong><p>Set the outside width, depth and height in millimetres and choose a shape. Wall thickness, different wall heights and a floor label are under More settings.</p></div></li>
    <li><span>02</span><div><strong>Compartments</strong><p>Split the spaces on the top-down plan, drag a wall to resize the spaces beside it, remove walls or make the spaces equal. Divider thickness is here too; the divider height is under More settings.</p></div></li>
    <li><span>03</span><div><strong>Front</strong><p>Add a name across the front: block letters that make the front themselves, or raised letters on a plaque sunk into the box. The box width follows the name and the height matches the letters or plate; type your own size to change either.</p></div></li>
    <li><span>04</span><div><strong>Download</strong><p>Check the parts fit your printer and how much filament they take, then export the STL and open it in your slicer. The preview and the export use the same CAD geometry. {BOX_PRINT_NOTE}</p></div></li>
  </ol>;
}

export const boxStudioModule: StudioModule<Box> = {
  generator: boxDescriptor, storage: boxLibrary, files: boxFiles,
  label: 'Box', description: 'A box made step by step: size, shape and an STL ready for your slicer.',
  defaultName: 'My box', untitledName: 'Untitled box', filename: 'box',
  backToEditorLabel: 'Back to your box', Editor: BoxEditor, Layout: SpacePlan, history: true, shareLinks: true,
  steps: BOX_STEPS,
  describe: describeBox,
  formatError: formatBoxError,
  viewportEditing: { surfaces: boxSurfaces, move: moveBoxSurface, hint: BOX_VIEWPORT_HINT },
  viewportLabels: boxLabels,
  formatFieldError: (fields) => {
    if (!fields.size) return null;
    const list = [...fields];
    const front: readonly string[] = FRONT_FIELDS;
    const compartments = list.filter((field) => COMPARTMENT_FIELDS.includes(field));
    const onFront = list.filter((field) => front.includes(field));
    const size = list.filter((field) => !front.includes(field) && !COMPARTMENT_FIELDS.includes(field));
    const more = size.some((field) => !['width', 'depth', 'height', 'cornerRadius', 'polygonSides'].includes(field)) || compartments.includes('dividerHeight');
    const steps = [size.length ? 'Size' : '', compartments.length ? 'Compartments' : '', onFront.length ? 'Front' : ''].filter(Boolean);
    const where = steps.length === 1 ? `the ${steps[0]} step` : `the ${steps.slice(0, -1).join(', ')} and ${steps[steps.length - 1]} steps`;
    return `Finish the highlighted settings on ${where}${more ? ', including under More settings' : ''}. All sizes are in millimetres.`;
  },
  Thumbnail: ({ parameters }) => hasFront(parameters) ? <Type size={26} /> : countSpaces(parameters.spaces) > 1 ? <Grid2X2 size={26} /> : <BoxIcon size={26} />,
  measurements: boxMeasurements,
  summaryRows: (box) => [
    { label: 'Width × depth × height', value: `${boxMeasurements(box).map(formatMm).join(' × ')} mm` },
    { label: 'Shape', value: shapeText(box) },
    { label: 'Spaces', value: spaces(box) },
    { label: 'Wall / floor thickness', value: `${formatMm(box.wallThickness)} / ${formatMm(box.floorThickness)} mm` },
    ...(box.sideHeights ? [{ label: 'Wall heights', value: `Front ${formatMm(box.sideHeights.front)} · back ${formatMm(box.sideHeights.back)} · left ${formatMm(box.sideHeights.left)} · right ${formatMm(box.sideHeights.right)} mm` }] : []),
    ...(hasFront(box) ? [{ label: 'Front', value: `${box.front.style === 'plaque' ? 'Plaque' : 'Block letters'} · “${box.front.name}” in ${FONT_LABELS[box.front.font]}` }] : []),
    ...(hasLabel(box) ? [{ label: 'Floor label', value: `“${box.label.text}” · ${box.label.mode === 'raised' ? 'raised' : 'engraved'}` }] : []),
  ],
  exportSummary: (box) => ({
    partCount: hasFront(box) ? 2 : 1,
    ...(hasFront(box) ? { partLabels: box.front.style === 'plaque' ? ['box', 'plate'] : ['tray', 'letters'] } : {}),
    properties: [{ label: 'Shape', value: shapeText(box) }, { label: 'Spaces', value: spaces(box) }],
  }),
  help: { eyebrow: 'FROM AN IDEA TO SOMETHING USEFUL', title: 'A box, step by step', Content: BoxHelp },
  viewport: {
    ariaLabel: 'Interactive 3D view of the box. Drag or Alt-drag to orbit, scroll to zoom and right-drag to pan. Home resets the view.',
    loadingTitle: 'Building your box',
  },
};
