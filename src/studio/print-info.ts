import type { GeometryMesh } from '../geometry/types';

export interface BedPreset { id: string; label: string; size: readonly [number, number, number] }

export const BED_PRESETS: readonly BedPreset[] = [
  { id: 'a1-mini', label: 'Bambu Lab A1 mini', size: [180, 180, 180] },
  { id: 'bambu-256', label: 'Bambu Lab A1 / P1S / X1C', size: [256, 256, 256] },
  { id: 'prusa-mk4', label: 'Prusa MK4', size: [250, 210, 220] },
  { id: 'ender-3', label: 'Creality Ender-3', size: [220, 220, 250] },
];
export const DEFAULT_BED = 'bambu-256';
/** g/cm³ */
export const PLA_DENSITY = 1.24;
const PRINTER_KEY = 'formbox.printer.v1';

const mm = (value: number) => String(Math.round(value * 10) / 10);

/** Width, depth and height of a part's bounding box, in millimetres. */
export function partSize(mesh: GeometryMesh): readonly [number, number, number] {
  const { min, max } = mesh.bounds;
  return [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
}

/** Whether a part fits the bed, trying it either way round on the plate. */
export function bedFit(size: readonly [number, number, number], bed: BedPreset): { fits: boolean; message: string } {
  const [w, d, h] = size.map((value) => Math.round(value * 10) / 10);
  const [bx, by, bz] = bed.size;
  const flat = w <= bx && d <= by;
  const turned = w <= by && d <= bx;
  if (!flat && !turned) return { fits: false, message: `Too big for the ${bed.label} bed: needs ${mm(w)} × ${mm(d)} mm, the bed is ${bx} × ${by} mm.` };
  if (h > bz) return { fits: false, message: `Too tall for the ${bed.label}: ${mm(h)} mm, the printer allows ${bz} mm.` };
  return { fits: true, message: `Fits the ${bed.label} bed.` };
}

/** Whole grams of solid filament for a volume in mm³. */
export function filamentGrams(volumeMm3: number, density = PLA_DENSITY): number {
  return Math.round(volumeMm3 / 1000 * density);
}

export function loadPrinter(): string {
  try {
    const id = localStorage.getItem(PRINTER_KEY);
    if (id && BED_PRESETS.some((bed) => bed.id === id)) return id;
  } catch { /* storage unavailable: use the default */ }
  return DEFAULT_BED;
}

export function savePrinter(id: string): void {
  try { localStorage.setItem(PRINTER_KEY, id); } catch { /* the choice just is not remembered */ }
}
