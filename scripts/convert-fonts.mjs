// Convert the bundled display fonts from Google Fonts TTFs into three.js
// typeface JSON. Run with `npm run fonts:convert` while connected. The JSON
// and licence texts are committed; the TTF sources are not.
// `npm run fonts:convert -- titan-one` converts only the named fonts, so
// existing outlines (and the STL fixtures built from them) never change.
//
// Some licences reserve the font's name for unmodified copies. Converted
// outlines are shown and stored under a neutral style name; the original
// name, copyright and licence stay in the licence file and source field.
import { mkdir, writeFile } from 'node:fs/promises';
import opentype from 'opentype.js';

const SOURCE = 'https://raw.githubusercontent.com/google/fonts/main/';
const ALL_FONTS = [
  ['archivo-black', 'Chunky block', 'ofl/archivoblack/ArchivoBlack-Regular.ttf', 'ofl/archivoblack/OFL.txt'],
  ['sniglet', 'Rounded', 'ofl/sniglet/Sniglet-ExtraBold.ttf', 'ofl/sniglet/OFL.txt'],
  ['lilita-one', 'Playful', 'ofl/lilitaone/LilitaOne-Regular.ttf', 'ofl/lilitaone/OFL.txt'],
  ['titan-one', 'Bubble', 'ofl/titanone/TitanOne-Regular.ttf', 'ofl/titanone/OFL.txt'],
  ['bowlby-one', 'Extra block', 'ofl/bowlbyone/BowlbyOne-Regular.ttf', 'ofl/bowlbyone/OFL.txt'],
];
const only = process.argv.slice(2);
const FONTS = only.length ? ALL_FONTS.filter(([id]) => only.includes(id)) : ALL_FONTS;
const fontDirectory = new URL('../src/fonts/', import.meta.url);
const licenceDirectory = new URL('../public/licenses/', import.meta.url);

async function fetchBytes(path) {
  const response = await fetch(new URL(path, SOURCE));
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.arrayBuffer();
}

const round = (value) => Math.round(value * 100) / 100;

/** three.js FontLoader reads `q endX endY cx cy` and `b endX endY c1x c1y c2x c2y`. */
function outline(path) {
  const parts = [];
  for (const command of path.commands) {
    switch (command.type) {
      case 'M': parts.push('m', round(command.x), round(command.y)); break;
      case 'L': parts.push('l', round(command.x), round(command.y)); break;
      case 'Q': parts.push('q', round(command.x), round(command.y), round(command.x1), round(command.y1)); break;
      case 'C': parts.push('b', round(command.x), round(command.y), round(command.x1), round(command.y1), round(command.x2), round(command.y2)); break;
      default: break; // 'Z': three closes each contour at the next moveTo.
    }
  }
  return parts.join(' ');
}

function characters() {
  const codes = [];
  for (let code = 0x20; code <= 0x7e; code++) codes.push(code);
  for (let code = 0xc0; code <= 0xff; code++) codes.push(code);
  return codes.map((code) => String.fromCharCode(code));
}

await mkdir(fontDirectory, { recursive: true });
await mkdir(licenceDirectory, { recursive: true });
for (const [id, label, ttfPath, licencePath] of FONTS) {
  const font = opentype.parse(await fetchBytes(ttfPath));
  const glyphs = {};
  for (const character of characters()) {
    const glyph = font.charToGlyph(character);
    if (!glyph || glyph.index === 0 || (character !== ' ' && !glyph.path.commands.length)) continue;
    const box = glyph.getBoundingBox();
    glyphs[character] = { ha: round(glyph.advanceWidth), x_min: round(box.x1), x_max: round(box.x2), o: outline(glyph.path) };
  }
  const names = font.names.windows ?? font.names.macintosh ?? font.names;
  const family = names.fontFamily?.en ?? id;
  const data = {
    glyphs,
    familyName: label,
    ascender: round(font.ascender),
    descender: round(font.descender),
    underlinePosition: round(font.tables.post?.underlinePosition ?? -100),
    underlineThickness: round(font.tables.post?.underlineThickness ?? 50),
    boundingBox: { xMin: round(font.tables.head.xMin), xMax: round(font.tables.head.xMax), yMin: round(font.tables.head.yMin), yMax: round(font.tables.head.yMax) },
    resolution: font.unitsPerEm,
    lineHeight: round(font.ascender - font.descender),
    cssFontWeight: String(font.tables.os2?.usWeightClass ?? 'normal'),
    cssFontStyle: 'normal',
    original_font_information: {
      font_family_name: family,
      full_font_name: names.fullName?.en ?? family,
      copyright_notice: names.copyright?.en ?? '',
      license: 'SIL Open Font License 1.1',
      source: new URL(ttfPath, SOURCE).href,
    },
  };
  await writeFile(new URL(`${id}.typeface.json`, fontDirectory), JSON.stringify(data));
  await writeFile(new URL(`${id}.txt`, licenceDirectory), Buffer.from(await fetchBytes(licencePath)));
  console.log(`${id}: ${Object.keys(glyphs).length} glyphs from ${family}`);
}
