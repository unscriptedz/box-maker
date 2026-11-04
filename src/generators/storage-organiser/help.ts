/** Plain-language explanations shown when a setting's name is hovered. Shared by
 * every tray-based design type (Storage Organiser and Name Organiser). */
export const TRAY_HELP = {
  rows: 'How many compartments there are from front to back.',
  columns: 'How many compartments there are from left to right.',
  dividerThickness: 'How thick the inside walls between compartments are.',
  dividerHeight: 'How high the inside walls stand above the floor. Lower walls make things easier to grab.',
  wallThickness: 'How thick the outside walls are. Thicker walls are stronger but use more filament.',
  floorThickness: 'How thick the bottom of the tray is.',
} as const;

export const ORGANISER_HELP = {
  ...TRAY_HELP,
  length: 'The outside size of the tray from left to right, in millimetres.',
  width: 'The outside size of the tray from front to back, in millimetres.',
  height: 'The height of all four outside walls, from the bottom of the tray up to the rim.',
} as const;
