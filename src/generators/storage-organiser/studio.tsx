import { Grid2X2 } from 'lucide-react';
import type { StudioModule } from '../../studio/types';
import { storageOrganiserDescriptor, TRAY_SIDES, type OrganiserParameters } from './parameters';
import { storageOrganiserFiles, storageOrganiserStorage } from './persistence';
import { OrganiserEditor } from './OrganiserEditor';
import { OrganiserLayout } from './OrganiserLayout';
import { clearSpaceSummary, effectiveDividerHeight, formatMm, sideHeight, validateOrganiser } from './layout';
import './organiser.css';
import { actOnOrganiserSurface, organiserSurfaces, moveOrganiserSurface } from './viewport-editing';

function OrganiserHelp() {
  return <ol className="help-steps">
    <li><span>01</span><div><strong>Size your tray</strong><p>Enter the outside length, width and height in millimetres. Click an outer side in 3D to drag ↕ for that side's height or ↔ to resize the tray.</p></div></li>
    <li><span>02</span><div><strong>Arrange your spaces</strong><p>Choose rows and columns, then drag a divider in either view. Select a divider for + (add) and − (remove). Click a space in the top-down layout to measure it. Escape cancels a drag; Undo reverses an edit.</p></div></li>
    <li><span>03</span><div><strong>Look around and export</strong><p>Drag empty space to rotate, scroll to zoom, or choose Move view to pan. Export STL for your slicer and design JSON as an editable backup. Import design opens either design type.</p></div></li>
  </ol>;
}

export const storageOrganiserStudioModule: StudioModule<OrganiserParameters> = {
  generator: storageOrganiserDescriptor, storage: storageOrganiserStorage, files: storageOrganiserFiles,
  label: 'Storage Organiser', description: 'A rectangular tray split into rows and columns of compartments.',
  defaultName: 'Everyday organiser', untitledName: 'Untitled organiser', filename: 'storage-organiser',
  backToEditorLabel: 'Back to your organiser', Editor: OrganiserEditor, Layout: OrganiserLayout, history: true,
  viewportEditing: { surfaces: organiserSurfaces, move: moveOrganiserSurface, act: actOnOrganiserSurface },
  formatFieldError: (fields) => fields.size ? 'Finish the highlighted measurements. Rows and columns must be whole numbers; all sizes are in millimetres.' : null,
  Thumbnail: () => <Grid2X2 size={26} />,
  measurements: (p) => [p.length, p.width, p.height],
  summaryRows: (p) => [
    { label: 'Outside length × width × height', value: `${formatMm(p.length)} × ${formatMm(p.width)} × ${formatMm(p.height)} mm` },
    { label: 'Layout', value: `${p.layout.rows} rows × ${p.layout.columns} columns` },
    { label: 'Wall / floor thickness', value: `${formatMm(p.wallThickness)} / ${formatMm(p.floorThickness)} mm` },
    ...(p.sideHeights ? [{ label: 'Side heights', value: TRAY_SIDES.map((side) => `${side}: ${formatMm(sideHeight(p, side))} mm`).join(' · '), detail: 'Measured from the tray underside; overall height is the tallest side.' }] : []),
    { label: 'Dividers', value: p.layout.rows + p.layout.columns === 2 ? 'None (open tray)' : `${formatMm(p.layout.dividerThickness)} mm thick · ${formatMm(effectiveDividerHeight(p))} mm above floor${p.layout.heightMode === 'tray' ? ' · follows tray height' : ''}` },
    { label: 'Clear spaces', value: clearSpaceSummary(p) },
  ],
  exportSummary: (p) => ({ partCount: 1, properties: [
    { label: 'Layout', value: `${p.layout.rows} × ${p.layout.columns}` },
    { label: 'Clear space', value: validateOrganiser(p).length ? 'Check settings' : clearSpaceSummary(p) },
  ] }),
  help: { eyebrow: 'A PLACE FOR EVERY LITTLE THING', title: 'An organiser, your way', Content: OrganiserHelp },
  viewport: {
    ariaLabel: 'Interactive 3D view of the CAD storage organiser. Drag dividers sideways. Select an outer side for height and tray resize handles, or a divider for add/remove controls. Drag empty space or Alt-drag to orbit, scroll to zoom and right-drag to pan. Move view enables drag to pan. Home resets the view.',
    loadingTitle: 'Building your organiser',
  },
};
