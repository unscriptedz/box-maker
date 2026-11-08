# Script's Boxes redesign — design

Date: 2026-11-08 · Owner-approved in conversation: Part 1 shapes (yes), Part 2 flow (yes), colours, name, side holder.
Supersedes the cloud parts of `2026-11-05-plaque-style-design.md` (cloud rims, cloud plate outline, cloud box).

## Why

The owner compared our name organisers with two reference photos (a pink "CHLOE" block-letter caddy and a
white "Melanie" plaque caddy) and found ours tacky: scalloped cloud rims, a sticker-thin plate, a plate that
does not line up with the rounded box, letters shorter than the box with gaps between them. The editor is
also a long sidebar of settings split across three design types that are really one thing: a box maker.
The reference for ease of use is MakerWorld's Bento3D partition tool (Size → Grid → Preview → Download).

## Goals

- Name fronts that look like the photos.
- One box maker with four simple steps and few visible settings.
- A calm black-and-white interface; the app is called **Script's Boxes**.
- Nothing the owner saved is lost.

## Non-goals

- Lower-case letters (capitals only, as before).
- New fonts in this work (a soft heavy serif like the CHLOE photo can come later).
- Pins or clips between parts (glue, as before).

---

## Part 1 — Name front shapes

### Removed

Cloud rims (`rimCloud`, `rimBumpSize`), the cloud plate outline (`plateOutline: 'cloud'`, `bumpSize`), the cloud
box (`boxShape: 'cloud'`, WIP commit c7978a0) and all their tests, fixture 08, help text and docs. Code is
deleted forward in new commits; history is not rewritten.

Saved designs that contain these keys still open: the parser accepts and drops `rimCloud`, `bumpSize`,
`rimBumpSize`; `'cloud'` outline becomes `'follow'`; `'cloud'` box becomes the new plaque box.

### Block letters (CHLOE photo)

- Letters are exactly as tall as the box: letter tops level with the rim, letter bottoms on the desk
  (both parts stand on the desk, which also lines them up for gluing). Box height drives letter height.
- Letters are tightened until neighbours overlap by a small amount (default 1.5 mm, set in More settings) and are
  united into **one front piece**, about 15 mm deep (default; More settings), printed face down.
- The box is a plain rectangle exactly as long as the joined name; its front wall is flat (no pockets).
  The front glues flat onto it. Rims are plain.
- Validation: letters that hang below the line are still rejected in block style; a name whose letters would
  not touch even at the overlap limit is joined with the existing island-bridging, as in the plaque outline.

### Plaque (Melanie photo)

- **The plate is the whole front face**: exactly as wide as the box, its side edges flush with the side
  walls, its bottom on the desk. The box keeps its own front wall for strength; the plate glues over it.
- **Box**: plain walls, square front corners (hidden behind the plate), rounded back corners
  (default radius 15 mm). No stadium ends.
- **Plate outline (front view)**: by default the plate is exactly the box's front rectangle (same width
  and height as the box, square corners) with the name and border inside it. With a custom box height
  below the plate top, it is the union of the box's front rectangle (up to the rim, square corners, so no
  box front shows) and a smooth offset of the merged letters (border default 5 mm), closed so the step
  between them above the rim is a soft curve. No bumps. Outline options are reduced to this one shape plus
  **Rounded rectangle**; both give the plain rectangle by default.
- **Thickness**: plate 6 mm, letters raised 4 mm (defaults). Printed flat with one filament change at the
  plate thickness, as before; the top-edge rounding and bottom chamfer stay.
- **Height**: by default the box is as tall as the plate, which is the box-front rectangle with the name
  and border inside: letter lift + the letters' real top on the plate (descenders included) + one border,
  so the plate top lines up with the rim (owner decision 2026-11-08, replacing "rim at the middle of the
  letters"). A custom box height lets the plate rise above the rim over the letters. The box length
  follows the name (plate width) plus end margin.
- The glue face is always the full box front, so the ≥25 % glue rule and the "short names rejected" bug
  (reviewer Important 1) go away. Plate size is measured from the real outline (reviewer Important 2).
- **Sunk plate (default; owner decision 2026-11-08, "so it glues in flush without it looking like a sign
  glued on a face")**: `plateInset` (new designs `true`; designs saved without it open as `false`, the
  plate glued over the whole front, unchanged). The box's side walls and floor reach forward of the front
  wall by the plate thickness, forming an open-topped pocket framed one wall wide at the sides and with a
  lip one wall tall (standing on the letter lift) at the bottom; the front wall is the glue face. The
  outside depth stays box depth + plate thickness, and the compartments do not change. The plate is the
  pocket width less `pocketClearance` at each side, sits one clearance above the lip, and its top is the
  rim with Match the plate, so its face and top are flush with the box. Fit the name adds the frame and
  clearance to the box length; a custom length must fit the name, border, frame and clearance. A plate
  rising above a lower custom rim is clipped to the pocket width. Its front edge is rounded only above the
  rim; the sides and bottom stay crisp so the seam with the frame is a fine line (the 0.4 mm chamfer is on
  the hidden back face).

### Testing (Part 1)

TDD per behaviour. Unit tests for: letter height = box height, joined front is one piece, plate width =
box length, flush edges, outline has no holes and a single contour, 1–3 letter names valid with defaults,
old files with cloud keys open. A 300-design random sweep (names, fonts, sizes, layouts) must produce
manifold, single-piece parts with zero failures before the part is done. Fixtures regenerated for the
changed name-organiser cases; Storage Box and Organiser fixtures stay byte-identical.

---

## Part 2 — One box maker

### One design type: Box

A box has: size and shape, a compartment layout, an optional front (None / Block letters / Plaque),
optional side holder (Part 3), optional floor label, and wall settings.
Storage Box designs become a Box with one compartment; Storage Organiser designs a Box with compartments;
Name Organiser designs a Box with a name front. The *Design type* selector is removed.

### Four steps

```
 ① Size ─── ② Compartments ─── ③ Front ─── ④ Download
```

| Step | View | Visible settings |
|---|---|---|
| ① Size | 3D box with draggable edge handles | Width, Depth, Height (drag or type); Shape: Square corners / Rounded corners / Polygon |
| ② Compartments | Top-down plan | Click **+** in a space to split it (side to side or front to back); drag walls; **×** removes a wall; **Make equal** |
| ③ Front | 3D preview | None / Block letters / Plaque; Name; Font; Letter size |
| ④ Download | 3D preview, parts list, print notes | One export button per part |

Each step shows 3–5 settings; everything else sits in a closed **More settings** section of that step
(wall and floor thickness, divider thickness and height, per-side wall heights, letter spacing, plate
thickness, letter relief, plate border, floor label, end margin). Steps can be visited in any order;
Back / Next buttons move between them. Polygon boxes skip Compartments and Front (one space, no name front).

### Compartments: split tree

```ts
type Space = { kind: 'space' } | { kind: 'split'; axis: 'x' | 'y'; at: number /* mm from the start of the parent */; first: Space; second: Space };
```

Each split becomes one wall segment across its parent space, fed to the existing `DividerWall[]` builder.
Today's uniform grids (with moved divider positions) convert exactly: columns as nested x-splits of the
whole box, then each column split by rows — which yields the same full-length walls, so Organiser STL
fixtures stay byte-identical. Limits: walls stay at least 0.6 mm clear space apart, up to 40 spaces.

### Saved work

- New file format `formbox-box`, version 2 (internal name kept so nothing else changes). Import accepts
  the three old formats (version 1) and converts them.
- On first start, the three local libraries are read and shown in one **My designs** list. The old
  localStorage keys are read, never deleted or rewritten; new designs save under a new key.
- Name Organiser designs saved with the rounded (stadium) or cloud box open with the new plaque box.

### Look and name

- **Script's Boxes**: page title, header, help, docs, Tauri `productName` and window title.
  The Tauri `identifier` (`studio.formbox.designer`) and all storage keys stay, so the installed desktop
  app keeps its saved designs. A new installer may install into a new program folder; data is unaffected.
- Black-and-white theme: white/near-white surfaces, grey borders, black text and black primary buttons,
  no orange. A dark variant follows the system setting with the same neutral palette. Model preview in
  neutral greys (plate/letters two greys) — filament colour is chosen at print time.

### Testing (Part 2)

Unit tests for the split tree (convert, split, move, remove, limits, walls), the format conversion of
each old format, and library merging. Playwright specs are rewritten for the step flow (role/name
selectors); old-format import has an e2e test per format. Storage Box and Organiser STL fixtures must
stay byte-identical after conversion.

---

## Part 3 — Side holder (replaces polygon as an add-on)

A polygon (3–12 sides) or round cup fused to the outside of the box's left or right end, same height by
default — a pen or brush holder on the side of the caddy. Set in step ② (Add side holder: None / Left /
Right; sides; size). Standalone polygon boxes stay available (Shape: Polygon) so old designs open
unchanged. Built after Parts 1 and 2.

## Delivery

Branch `feature/scripts-boxes` from `feature/plaque-style`. Parts land in order, each with its own plan,
tests, sweep (Part 1), screenshots for the owner and an independent review. Nothing is pushed without
the owner's approval.
