Cloud parts superseded by 2026-11-08 spec

# Plaque style, rounded box and cloud rims — design

Date: 2026-11-05. Status: approved in chat by the owner (all recommendations accepted; glue only, no pins).

## Goal

Make the Name Organiser match the best-selling "fancy" name caddies: a white cloud plate with raised pastel capital letters, glued to a coloured compartment box whose rounded ends and cloud-bumped rims flow into the plate. Research (MakerWorld top sellers, 60k+ customisations each; open generators) found the premium look comes from the box following the plate: rounded box ends and scalloped rims that echo the outline.

## Owner decisions

- Two styles: **Block letters** (today's design, unchanged) and **Plaque** (new, the default for new designs).
- Plaque = **two printed parts**: the **box**, printed upright, and the **plate with its letters as one piece**, printed flat with a filament change at the layer where the letters start (for example white plate, pink letters, green box).
- **Capitals only** everywhere. **No name signs** in this phase. The plate counts as the front.
- **Glue only**: no pins or recess. Plate bottom sits at the letter lift (2 mm) so only the box touches the desk.
- Box **rounded ends** by default (square optional). **Cloud bumps** selectable per side: back, left, right.
- Plate outline choices: **Follow the letters** (default), **Even cloud bumps**, **Rounded rectangle**.
- Fonts: add **Titan One** (bubble) and **Bowlby One** (extra block). Every setting keeps a hover explanation.

## Fonts and naming

Lilita One, Titan One and Bowlby One declare OFL Reserved Font Names; our converted outlines are arguably modified versions. The UI therefore shows style names, and converted files carry neutral family names; original names, copyrights and licences stay in `public/licenses/`. Font IDs stored in design files are unchanged.

| ID | Menu name | Source font |
| --- | --- | --- |
| `archivo-black` | Chunky block | Archivo Black |
| `sniglet` | Rounded | Sniglet ExtraBold |
| `lilita-one` | Playful | Lilita One |
| `titan-one` | Bubble | Titan One |
| `bowlby-one` | Extra block | Bowlby One |

## Parameters

New `NameOrganiserParameters` fields (all optional in files; missing fields take the values in brackets, and a file without `frontStyle` is read as `block` so existing designs and fixtures are unchanged):

| Field | Meaning | Range | Default for new designs (missing in old files) |
| --- | --- | --- | --- |
| `frontStyle` | `block` or `plaque` | — | `plaque` (`block`) |
| `plateOutline` | `follow`, `cloud`, `rounded` | — | `follow` |
| `plateBorder` | plate edge distance around the letters, mm | 2–40 | 7 |
| `bumpSize` | cloud bump radius, mm | 3–40 | 14 |
| `plateThickness` | plate slab, mm | 1.2–10 | 2.4 |
| `letterRelief` | letters raised above the plate, mm | 0.4–10 | 1.2 |
| `plateEdgeRadius` | rounded top edge of the plate, mm | 0–3 | 1 |
| `boxShape` | `rounded` or `square` (plaque only) | — | `rounded` |
| `trayHeightMode` | `plate` (box rim = plate top) or `custom` | — | `plate` (`custom`) |
| `rimCloud` | `{ back, left, right }` booleans | — | all `true` (all `false`) |
| `rimBumpSize` | rim bump radius, mm | 3–20 | 8 |

Block style ignores the plate fields and `boxShape` (always square). `letterDepth` and the letter pockets apply to block style only.

## Geometry (plaque)

Coordinates as today: mm, Z up, box centred on the origin, front at −Y.

**Letters.** Rendered as today (baseline trimmed flat, capitals only). In plate coordinates (u along the name, v up the plate) letters stand on `v = plateBorder`.

**Plate outline** (2D, u–v):
1. `M` = union of letters; closing `M.offset(+g).offset(−g)` with round joins, `g = 0.55 × letterHeight`; keep outer contours only (holes and gaps between letters filled). If several islands remain, join them with the hull of each adjacent pair.
2. **Follow**: `B = M.offset(plateBorder, Round)`. **Rounded**: bounding rectangle of `M` offset by `plateBorder` with round joins. **Cloud**: start from Follow, smooth with closing `c = bumpSize`, place circles of radius `bumpSize` with centres on the outline every ≈1.5 × bumpSize (even spacing, at least 8, centres closer than 0.75 × spacing skipped), union.
3. Straight bottom: Follow and Cloud are built with letters one cut height higher (cut = max(1 mm, 0.4 × plateBorder)), extended downward, and cut off straight, so the bottom corners are angled cuts softened by a 2 mm opening; Cloud places no bumps within one bump radius of the cut. Then soften with closing `k = 0.3 × bumpSize` (Cloud) or 0.5 mm (others), fill any holes and `simplify(0.001)`.

**Plate solid** (print orientation, back face on Z = 0):
- 0.4 mm 45° bottom chamfer (two 0.2 mm inset steps).
- Slab to `plateThickness`, with the top edge rounded by `plateEdgeRadius` as 0.2 mm stacked inset steps following a quarter circle.
- Letters extruded `letterRelief` above the slab top, with a 0.4 mm 45° top bevel (two steps) when relief ≥ 0.8 mm.
- Stacked steps overlap 0.01 mm in Z; output simplified like the existing tray.
- The colour change height is `plateThickness`. The guide recommends 0.2 or 0.12 mm layers and plate/relief values that are multiples of them.

**Assembly.** The plate stands on the box front: back face against the front face (Y = −trayDepth/2), bottom at Z = `letterLift`, centred on X.

**Box.** Length: Fit = plate outline width + 2 × endMargin, or Custom. Height: `plate` mode = `letterLift` + plate outline height; `custom` = `trayHeight`. Rounded shape: stadium outline with end radius = trayDepth / 2 (requires length ≥ depth). Shell = outline extruded minus the inner outline (offset −wall) above the floor. Grid dividers are resolved as today and clipped to the inner outline (with the existing hidden overlap into the walls).

**Rim cloud bumps** (both styles, both box shapes; never on the front): for each chosen side, bump centres on the wall centreline at height `rim − 0.25 × rimBumpSize`, evenly spaced ≈1.7 × rimBumpSize (symmetric on each side). Each bump is a cylinder of radius `rimBumpSize` along the wall normal, intersected with the wall's own shell band, then unioned. Dividers keep the plain rim.

**Validation additions:** plateBorder ≥ plateEdgeRadius + 1 mm; plateThickness ≥ plateEdgeRadius + 0.4 + 0.6; rounded box needs length ≥ depth; plate outline must overlap the box front face over at least 1 cm² (otherwise "The plate has nothing to glue to"); rim bumps need rimBumpSize ≤ rim height − floor.

## Studio

- Editor: **Front style** (Block letters / Plaque) at the top of the Name section. Plaque shows a **Plate** section (outline, border, bump size, thickness, letter relief, edge rounding) and box controls (shape, height "Match the plate", cloud sides back/left/right, bump size). Block keeps today's controls. Every control has a hover explanation.
- Parts: Block → tray + letters (as today). Plaque → **box** + **plate** (`<design>-box.stl`, `<design>-plate.stl`). The preview tints box, plate and letters separately (a part may carry several preview pieces).
- Top-down layout draws the rounded shell when the box is rounded; summaries note that end compartments are rounded.

## Testing

Unit: outline modes (no holes, straight bottom at v = 0, border distance, bump count/spacing), plate solid (thickness, chamfer/rounding bounds, letters relief, single connected piece), rounded box (bounds, clipped dividers, closed STL), rim bumps (only chosen sides, never front, bounds), schema back-compatibility (old files → block, identical geometry), validation messages. Geometry sweep over fonts × names × outlines, plus a random fuzz run before commit. Fixtures for each outline and box shape, all existing fixtures byte-identical. Browser tests for the style switch, plate section, part exports, cloud sides and hover help. Screenshots reviewed before review; a fresh reviewer agent before push.

## Out of scope

Name signs without a box, pins or recess joints, preview colour pickers, 3MF export, rims on the front wall, block-style rounded boxes.

## Addendum (2026-11-05): cloud box

Owner request: "the box needs to curve with the letters instead of a plate on the front", choosing **both** a cloud front view and a cloud footprint, with the letters still on the thin one-piece plate.

- `boxShape` gains `cloud`, the default for new plaques (`rounded` and `square` remain).
- **Front view.** The box is the intersection of its footprint (extruded up) with the plate's own outline (extruded front to back), placed at the letter lift and extended down to the desk. Every wall's top, and every divider's top (0.05 mm lower), follows the plate's cloud silhouette, so the glued plate and the box read as one cloud.
- **Footprint (top view).** A stadium (length = plate width, end radius = depth / 2) with a straight front for the plate to glue to. The chosen `rimCloud` sides (back, left, right) get rounded bumps of radius `rimBumpSize`, placed inside the stadium so the footprint never exceeds length × depth.
- **Sizes.** A cloud box always fits the plate: its length is the plate width (custom length and end margin do not apply) and its height follows the plate. The cloud plate outline places a bump at its leftmost and rightmost points, keeping its width within 0.5 mm of the formula (never wider); the box itself is built from the real plate outline, 0.5 mm shorter at each end so their edges never graze.
- Rim bumps (the vertical scallops) apply to rounded and square boxes only.
- Validation: a cloud box needs length ≥ depth, the glue rule as before, and rim bumps no larger than a quarter of the depth.
