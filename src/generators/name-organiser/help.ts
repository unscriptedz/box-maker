import { TRAY_HELP } from '../storage-organiser/help';

/** Plain-language explanations shown when a name organiser setting's name is hovered. */
export const NAME_HELP = {
  ...TRAY_HELP,
  name: 'The name on the front, up to 24 characters. Letters are always capitals so they all stand on one flat line.',
  font: 'The letter style: Chunky block, Rounded, Playful, Bubble or Extra block. Each is a free font that is fine to sell prints with.',
  letterHeight: 'How tall the tallest letter is. Taller letters also make the whole caddy longer.',
  letterDepth: 'How thick each letter is from front to back. Thicker letters look bolder and are stronger.',
  letterSpacing: 'Extra gap between the letters. Use a negative number to squeeze them closer together.',
  spacingMode: 'Join pulls the letters of each word together until they overlap, so the word prints as one solid piece. Custom spaces the letters by the letter spacing.',
  letterOverlap: 'How far neighbouring letters overlap where they come closest. More overlap makes the joins stronger.',
  letterLift: 'Raises the bottom of the letters above the desk, so only the tray touches it and the letters never rub or catch.',
  lengthMode: 'Fit the name makes the tray exactly as long as the name. Custom lets you choose a longer tray, but never one shorter than the name.',
  trayLength: 'The outside length of the tray from end to end. It must be at least as long as the name.',
  endMargin: 'Extra tray added beyond the first and last letters, at each end.',
  trayDepth: 'How far the tray reaches back behind the letters, measured on the outside.',
  trayHeight: 'The height of the tray walls, from the desk up to the rim.',
  pocketDepth: 'How deep the letter-shaped hollows in the tray front are. They show where each letter goes and give the glue more grip. 0 makes a flat front.',
  pocketClearance: 'A small gap around each letter so it slides into its pocket. Raise it if letters are too tight, lower it if they are loose.',
  frontStyle: 'Block letters make the front of the box from the letters themselves. Plaque puts raised letters on a plate that you glue to the box.',
  plateOutline: 'The shape of the plate: hugging the letters, or a rounded rectangle.',
  plateBorder: 'How much plate shows around the letters. A wider border gives a bolder outline.',
  plateThickness: 'How thick the plate is. Print it flat and change filament at this height, so the letters come out in their own colour.',
  letterRelief: 'How far the letters stand up from the plate.',
  plateEdgeRadius: 'How rounded the top edge of the plate is. 0 gives a crisp edge.',
  boxShape: 'Rounded ends let the box flow smoothly into the plate. Square gives straight corners.',
  trayHeightMode: 'Matching makes the box exactly as tall as the plate (or the block letters), so the rim lines up with their top. Custom lets you choose the height.',
} as const;
