# Competitor research — name caddies and box-maker tools (2026-11-08)

Two web surveys by research agents. MakerWorld, Printables, Thingiverse, Etsy and Cults3D pages returned 403 to
fetchers, so findings come from search snippets, tutorials and blogs; measurements were rarely available.

## Name caddies (how others build them)

- Block style: letters form the front wall; the best-known remixes print the name separately and **snap it into a
  matching pocket** (~0.25 mm clearance) instead of a visible glue line, with "descender compensation" so letters sit flat.
  makerworld.com/en/models/2793503, /3071486, /2600234 (Parametric Model Maker, AMS or split), /3103309.
- Plaque style: usually a 3–4 layer stack (backing, outline/border layer, raised text), outline made by offsetting
  the letters with counters (O, A, R) filled. makerworld.com/models/3026224, /2748231, /3094992.
- Fonts: bold, heavy, capitals; thin/script fonts fail. Curated fonts beat a free font field.
- Premium cues: strong colour contrast, crisp constant-width outline, hidden seams, matte PLA, soft top fillets.
  Cheap cues: letters that print messily or in one colour.
- Customers like: extra compartments, business-card or phone slot, side pen cup, makeup-brush use; teacher gifts are
  the main Etsy market.
- Gaps nobody advertises: short-name handling, pre-computed colour-change layer / coloured 3MF.

## Box-maker tools (UX)

- **Bento3D** (bento3d.design): mode → parameters → GRID → Download. Dimension handles on the box edges (click to
  type or drag). "+" on the grid's right/bottom edges adds a divider; trash deletes and cells re-flow. Only Thickness,
  Stack and Fillet are visible by default. Exploded-view slider for parts. Complaints: stack height tolerance, supports
  for stacking trays, awkward hinged lid.
- **MakerWorld Parametric Model Maker**: form of sliders, preview only after Generate, flat white render, no colour 3MF,
  no presets — the main complaints.
- **Gridfinity Perplexing Labs**: complete but a long power-user form; saved configurations.
- **Gridfinity Layout Tool**: drawer size → drag bins → 3D → export STL/STEP/3MF with colours; bed-fit auto split.
- **PrintPal bin generator**: presets (screw sorter, desk organiser), wall snapping, camera buttons, model info
  (inner size, grams, compartments), printer-fit check, copy-link; download paywalled.
- **SKÅPA** (skapa.build, open source three.js): W / D / levels and one Download 3MF button — closest visual reference
  for a minimal look.
- **boxes.py**: settings in the URL for sharing; dated look.

## Recommendations we will consider

Part 1 (shapes):
- A shallow locating recess/pocket so the front part lines up and the glue seam hides (block and plaque).
- Constant-width outline, filled counters, soft top bevel on letters (already partly present).

Part 2 (one box maker):
1. Always-live preview with mm labels on the model and space sizes on the plan.
2. Snapping when dragging walls (1 mm, 5 mm, equal splits) and visible size while dragging; undo/redo (we have it).
3. One-tap item presets for spaces (pen, makeup brush, phone, cards) — a gap in every tool.
4. Download step: bed-fit check for common printers, filament grams, parts laid flat, exploded view.
5. 3MF export with the letters/plate as separate coloured objects for the AMS, alongside STL.
6. "Copy link" with the design in the URL hash.
7. Canvas-first layout, slim step bar, pills on the model, soft shading on a light-grey background, one "More settings" disclosure; touch-friendly plan view.
