import type { BoxParameters } from './parameters';

/** Plain-language explanations shown when a box setting's name is hovered. */
export const BOX_HELP: Partial<Record<keyof BoxParameters, string>> = {
  width: 'The outside size of the box from left to right, in millimetres.',
  depth: 'The outside size of the box from front to back, in millimetres.',
  height: 'The outside height, from the bottom of the box up to the rim.',
  wallThickness: 'How thick the outside walls are. Thicker walls are stronger but use more filament.',
  floorThickness: 'How thick the bottom of the box is.',
  cornerRadius: 'How rounded the corners are. 0 gives sharp, square corners.',
  polygonSides: 'How many straight sides go around the box, from a triangle (3) up to 12.',
  labelSize: 'How tall the letters of the floor text are, in millimetres.',
  labelDepth: 'How far raised text stands up from the floor, or how deep engraved text is cut into it.',
};
