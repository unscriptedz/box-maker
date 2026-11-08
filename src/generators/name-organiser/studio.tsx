import { Type } from 'lucide-react';
import type { GeneratorLayoutProps, StudioModule } from '../../studio/types';
import { FONT_LABELS } from '../../fonts';
import { OrganiserLayout } from '../storage-organiser/OrganiserLayout';
import { clearSpaceSummary, formatMm, validateOrganiser } from '../storage-organiser/layout';
import { actOnOrganiserSurface, moveOrganiserSurface, organiserSurfaces } from '../storage-organiser/viewport-editing';
import '../storage-organiser/organiser.css';
import './name-organiser.css';
import { nameOrganiserDescriptor, type NameOrganiserParameters } from './parameters';
import { nameOrganiserFiles, nameOrganiserStorage } from './persistence';
import { NameOrganiserEditor } from './NameOrganiserEditor';
import { effectiveCornerRadius, isPlateInset, nameMetrics, toTray, trayHeight, trayLength, withLayout } from './layout';

const OUTLINE_LABELS = { follow: 'follows the letters', rounded: 'rounded rectangle' } as const;

function NameOrganiserHelp() {
  return <ol className="help-steps">
    <li><span>01</span><div><strong>Type a name</strong><p>Choose a font and letter size. The tray fits the name automatically, or choose a custom length.</p></div></li>
    <li><span>02</span><div><strong>Arrange the compartments</strong><p>Choose rows and columns, then drag a divider in the top-down layout or the 3D view. Undo reverses an edit.</p></div></li>
    <li><span>03</span><div><strong>Print in two parts</strong><p>Plaque: print the box upright and the plate flat, changing filament where the letters start, then drop the plate into the front pocket of the box (or onto its front) and glue it. Block letters: print the tray upright and the letters face down, then glue the front flat onto the tray (or into its letter pockets, if you add them). No supports are needed.</p></div></li>
  </ol>;
}

/** The organiser's top-down layout, editing only this design's grid. */
function NameOrganiserLayout(props: GeneratorLayoutProps<NameOrganiserParameters>) {
  const p = props.parameters;
  const shellRadius = effectiveCornerRadius(p);
  return <OrganiserLayout {...props} parameters={toTray(p)} shellRadius={shellRadius} onChange={(tray) => props.onChange(withLayout(p, tray))} />;
}

/** Only internal dividers are editable in 3D; the length follows the name. */
const isDivider = (id: string) => /^(column|row)-\d+$/.test(id);

const size = (p: NameOrganiserParameters): [number, number, number] => {
  const metrics = nameMetrics(p);
  return metrics ? [metrics.length, metrics.overallDepth, metrics.overallHeight] : [trayLength(p), p.trayDepth, trayHeight(p)];
};

export const nameOrganiserStudioModule: StudioModule<NameOrganiserParameters> = {
  generator: nameOrganiserDescriptor, storage: nameOrganiserStorage, files: nameOrganiserFiles,
  label: 'Name Organiser', description: 'A compartment tray fronted by a name in bulky 3D letters, printed as two parts.',
  defaultName: 'Name caddy', untitledName: 'Untitled name organiser', filename: 'name-organiser',
  backToEditorLabel: 'Back to your name organiser', Editor: NameOrganiserEditor, Layout: NameOrganiserLayout, history: true,
  viewportEditing: {
    surfaces: (p) => organiserSurfaces(toTray(p)).filter(({ id }) => isDivider(id)),
    move: (p, id, position) => isDivider(id) ? withLayout(p, moveOrganiserSurface(toTray(p), id, position)) : p,
    act: (p, id, action) => {
      if (!isDivider(id)) return { parameters: p, selectedId: null };
      const result = actOnOrganiserSurface(toTray(p), id, action);
      return { parameters: withLayout(p, result.parameters), selectedId: result.selectedId };
    },
  },
  formatFieldError: (fields) => fields.size ? 'Finish the highlighted measurements. Rows and columns must be whole numbers; all sizes are in millimetres.' : null,
  Thumbnail: () => <Type size={26} />,
  measurements: size,
  summaryRows: (p) => {
    const plaque = p.frontStyle === 'plaque';
    const inset = isPlateInset(p);
    return [
      { label: 'Name', value: `“${p.name}” in ${FONT_LABELS[p.font]}` },
      { label: 'Front style', value: plaque ? `Plaque · ${OUTLINE_LABELS[p.plateOutline]}` : 'Block letters' },
      plaque
        ? { label: 'Plate', value: `${formatMm(p.plateThickness)} mm plate · ${formatMm(p.letterRelief)} mm raised letters · ${formatMm(p.plateBorder)} mm border${inset ? ' · sunk into the box front' : ''}`, detail: `Change filament at ${formatMm(p.plateThickness)} mm when printing the plate flat.` }
        : { label: 'Letters', value: `${formatMm(p.letterHeight)} mm tall · ${formatMm(p.letterDepth)} mm deep · ${formatMm(p.letterSpacing)} mm spacing` },
      { label: 'Overall length × depth × height', value: `${size(p).map(formatMm).join(' × ')} mm`, detail: p.lengthMode === 'fit' ? (plaque ? `The box fits the name${inset ? ',' : ' and'} its ${formatMm(p.plateBorder)} mm border${inset ? ` and the ${formatMm(p.wallThickness)} mm frame round the plate` : ''}, with ${formatMm(p.endMargin)} mm spare at each end.` : `The tray fits the name with ${formatMm(p.endMargin)} mm spare at each end.`) : 'Custom length.' },
      { label: plaque ? 'Box depth × height' : 'Tray depth × height', value: `${formatMm(p.trayDepth)} × ${formatMm(trayHeight(p))} mm`, ...(plaque ? { detail: effectiveCornerRadius(p) > 0 ? `Rounded back corners, ${formatMm(effectiveCornerRadius(p))} mm.` : 'Square corners.' } : {}) },
      ...(inset ? [{ label: 'Plate fit', value: `${formatMm(p.pocketClearance)} mm clearance at the sides and bottom`, detail: 'Drop the plate into the front pocket and glue it to the box front.' }] : []),
      { label: 'Layout', value: `${p.layout.rows} rows × ${p.layout.columns} columns` },
      { label: 'Wall / floor thickness', value: `${formatMm(p.wallThickness)} / ${formatMm(p.floorThickness)} mm` },
      ...(plaque ? [] : [{ label: 'Letter pockets', value: p.pocketDepth > 0 ? `${formatMm(p.pocketDepth)} mm deep · ${formatMm(p.pocketClearance)} mm clearance` : 'None (flat front)' }]),
    ];
  },
  exportSummary: (p) => ({ partCount: 2, partLabels: p.frontStyle === 'plaque' ? ['box', 'plate'] : ['tray', 'letters'], properties: [
    { label: 'Name', value: p.name.trim() || '—' },
    { label: 'Clear space', value: validateOrganiser(toTray(p)).length ? 'Check settings' : clearSpaceSummary(toTray(p)) },
  ] }),
  help: { eyebrow: 'MADE FOR SOMEONE', title: 'A name organiser, your way', Content: NameOrganiserHelp },
  viewport: {
    ariaLabel: 'Interactive 3D view of the name organiser, showing the box and the name in place. Drag dividers sideways, or select one for add/remove controls. Drag empty space or Alt-drag to orbit, scroll to zoom and right-drag to pan. Home resets the view.',
    loadingTitle: 'Building your name organiser',
  },
};
