import type { StudioModule } from '../../studio/types';
import { storageBoxDescriptor, type BoxParameters } from './parameters';
import { storageBoxFiles, storageBoxStorage } from './persistence';
import { StorageBoxEditor } from './StorageBoxEditor';
import { ShapeIcon } from './ShapeIcon';

const fieldNames: Partial<Record<keyof BoxParameters, string>> = {
  width: 'Width', depth: 'Depth', height: 'Height', wallThickness: 'Wall thickness', floorThickness: 'Floor thickness',
  cornerRadius: 'Corner radius', polygonSides: 'Number of sides', labelSize: 'Text size', labelDepth: 'Text depth',
};

function StorageBoxHelp() {
  return (<ol className="help-steps"><li><span>01</span><div><strong>Find your shape</strong><p>Choose an outline and set the outside dimensions in millimetres. Adjust wall and floor thickness for your print.</p></div></li><li><span>02</span><div><strong>Add a personal touch</strong><p>Place raised or engraved text on the inside floor. Keep it small enough to fit the cavity.</p></div></li><li><span>03</span><div><strong>Make it real</strong><p>Export a binary STL and open it in your slicer. The preview and export use the same CAD geometry. Review the STL in your slicer before printing.</p></div></li></ol>);
}

export const storageBoxStudioModule: StudioModule<BoxParameters> = {
  generator: storageBoxDescriptor,
  label: 'Storage Box',
  description: 'One container with a chosen outline and optional floor text.',
  storage: storageBoxStorage,
  files: storageBoxFiles,
  defaultName: 'Everyday box',
  untitledName: 'Untitled box',
  filename: 'storage-box',
  backToEditorLabel: 'Back to your box',
  Editor: StorageBoxEditor,
  formatFieldError: (fields) => fields.size ? `Enter valid values for: ${[...fields].map((field) => fieldNames[field as keyof BoxParameters] ?? field).join(', ')}. Check Box settings or Personalize for the highlighted fields.` : null,
  Thumbnail: ({ parameters }) => <ShapeIcon shape={parameters.outline} />,
  measurements: (parameters) => [parameters.width, parameters.depth, parameters.height],
  exportSummary: (parameters) => ({
    // The implemented generator returns one connected, printable CAD solid.
    partCount: 1,
    properties: [
      { label: 'Outline', value: parameters.outline === 'rectangle' ? 'Rectangle' : parameters.outline === 'rounded' ? 'Rounded' : `Polygon · ${parameters.polygonSides} sides` },
      { label: 'Text', value: parameters.label.trim() ? parameters.labelMode === 'raised' ? 'Raised' : 'Engraved' : 'Off' },
    ],
  }),
  summaryRows: (parameters) => [
    { label: 'Outline', value: parameters.outline === 'rectangle' ? 'Rectangle' : parameters.outline === 'rounded' ? 'Rounded' : `Polygon · ${parameters.polygonSides} sides` },
    { label: 'Outside dimensions', value: `${parameters.width} × ${parameters.depth} × ${parameters.height} mm` },
    { label: 'Wall / floor thickness', value: `${parameters.wallThickness} mm / ${parameters.floorThickness} mm` },
    { label: 'Floor label', value: parameters.label || 'None', detail: parameters.label ? `${parameters.labelMode === 'raised' ? 'Raised' : 'Engraved'} · ${parameters.labelSize} mm text · ${parameters.labelDepth} mm depth` : undefined },
  ],
  help: { eyebrow: 'FROM AN IDEA TO SOMETHING USEFUL', title: 'A box, your way', Content: StorageBoxHelp },
  viewport: {
    ariaLabel: 'Interactive 3D view of the CAD storage box. Drag to orbit or scroll to zoom. With the keyboard: arrow keys pan, Shift plus arrows orbit, plus and minus zoom, and Home resets the view.',
    loadingTitle: 'Building your box',
  },
};
