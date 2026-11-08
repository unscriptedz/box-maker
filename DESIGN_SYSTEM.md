# Script's Boxes presentation

Script's Boxes is black and white. The owner chooses filament colours at print
time, so neither the interface nor the 3D preview suggests one. The only
chromatic colour is the error red.

Design tokens live in `src/styles/tokens.css`. `src/styles/studio.css` styles the
shell, docked panels, steps, cards, dialogs and common controls; it,
`src/studio/ExportPanel.css`, the shared controls' CSS and
`src/generators/box/box.css` use only these tokens (apart from neutral black
shadows). Fonts use the operating system; icons come from the bundled Lucide
package.

## Colour tokens

The light palette is set on `:root`. The dark palette overrides the same tokens
under `@media (prefers-color-scheme: dark)`, so the app follows the system
setting with no switch of its own. `index.html` sets a `theme-color` for each
scheme.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--background` | #f4f4f4 | #121212 | Page |
| `--surface` | #ffffff | #1c1c1c | Header, panels, dialogs |
| `--surface-raised` | #ececec | #262626 | Secondary buttons, selected options, disabled buttons |
| `--input` | #ffffff | #161616 | Fields and option tiles |
| `--border` | #858585 | #7a7a7a | Control borders (at least 3:1 against surfaces) |
| `--border-soft` | #d6d6d6 | #333333 | Dividing lines |
| `--text` | #111111 | #f2f2f2 | Text and selected outlines |
| `--text-secondary` | #3d3d3d | #c8c8c8 | Supporting text |
| `--text-muted` | #5c5c5c | #a8a8a8 | Hints, units and disabled text (at least 4.5:1 on raised surfaces) |
| `--primary` / `--primary-text` / `--primary-hover` | #111111 / #ffffff / #333333 | #f2f2f2 / #111111 / #d4d4d4 | Primary buttons, the current step number, slider fill |
| `--focus` | #111111 | #ffffff | 3 px focus outlines |
| `--track` | #c4c4c4 | #4a4a4a | Slider track |
| `--hover` | black at 5% | white at 7% | Hover wash |
| `--scrim` | white at 88% | #1c1c1c at 88% | Labels over the 3D view |
| `--backdrop` | black at 36% | black at 70% | Behind dialogs |
| `--viewport-background` | #e4e4e4 | #202020 | The 3D view |
| `--preview-box` / `--preview-plate` / `--preview-letters` | #cccccc / #9e9e9e / #4d4d4d | the same | The three part greys, for any legend |
| `--danger` / `--danger-border` / `--danger-wash` | #b3261e / #b3261e / #fbeceb | #ff8a80 / #e57368 / #3a1f1d | Errors only |

Text is at least 4.5:1 against its background, and control borders at least
3:1, in both schemes. Selection is shown with a dark (in dark mode, light)
outline and a raised surface, never a colour. Disabled buttons are never faded
with opacity: they use muted text on a raised surface with a soft border, so
they stay readable; unavailable steps also get a dashed border.
`tests/theme.test.ts` rejects any saturated hex, `rgb()`, `hsl()` or
`color-mix()` colour outside the `--danger` tokens, and any `--accent` token.
`e2e/theme.spec.ts` checks body text, the primary button, a disabled button and
error text for 4.5:1 contrast in both schemes.

The 3D view lights the model with white lights over a neutral grid.
`NEUTRAL_PALETTE` in `src/components/viewport-rendering.ts` holds the three part
greys (0.80, 0.62 and 0.30 in sRGB, the same as the `--preview-*` tokens; the
viewport converts them to linear vertex colours). Every preview run takes the
next grey in order: the box, then the plate (or block letters), then a plaque's
letters. A one-part box uses the first grey. Native radio buttons, checkboxes and
sliders use `accent-color: var(--primary)`, so they are black (white in dark
mode) rather than the browser's blue.

## Precision controls

`src/components/ui/PrecisionControl.tsx` is generator-independent. Supply its
label, current numeric value, unit, existing min/max constraints, adjustment step,
and callbacks for numeric changes and draft validity. Integer fields explicitly
set `integer`.

- Slider pointer movements snap to the supplied step.
- Plus/minus and arrow keys adjust by one step; Shift adjusts by ten steps.
- Home/End select slider endpoints; Page Up/Down adjust by ten steps.
- Holding a plus/minus button repeats, stopping on release, cancellation, blur,
  unmount or a disabled endpoint.
- The step does not restrict typed decimal precision. Valid values are passed
  unchanged to generator parameters; incomplete and invalid drafts stay visible.
- Draft validity must feed the studio's export gate. Never debounce that gate or
  parameter state independently of the existing geometry request key.
- External parameter updates synchronize the control. Design load/import/new
  and Reset to Defaults operations reset input drafts through the editor revision.

`precision.ts` contains decimal-safe stepping and input parsing. It does not
replace generator validation or modify CAD calculations.

## Sections, actions and status

`ControlSection` hides its content without unmounting controls, preserving drafts
and their errors. Section headers show invalid-field counts. Geometry errors
remain visible in the inspector footer, viewport and export panel.

`Button` and `StatusBadge` share the studio's action and status styles. Statuses
must come from real application state. The export panel keeps its existing
readiness logic and exports; no printer checks or unfinished generators are added.

## Layout and verification

Desktop sidebars stay between 344 and 384 CSS pixels. The viewport uses the
remaining width; small layouts stack the viewport/export panel and settings,
with labelled links between workspace sections. Numeric controls remain bounded
on ultrawide screens. Reduced-motion preferences disable visual transitions.

Camera fitting uses the projected corners of the current mesh bounds, the actual
viewport aspect ratio and a small safety margin. Fit Model keeps the viewing
direction; Reset View and Home return to the default perspective. Small edits
preserve an adjusted camera. Large changes of proportions and viewport resizes
reframe the current object. These actions never transform printable geometry.

Viewport rendering runs on demand. Camera damping uses elapsed time to retain
the same settling behaviour at low frame rates; idle scenes stop requesting
frames. Controls, geometry, grid changes, resize and WebGL recovery invalidate
the view. The canvas stays `aria-busy` until the final frame is drawn, and its
`data-rendered-size` records that frame's drawing-buffer size. Browser checks
wait for both settled motion and a completed frame at the current viewport size,
including after fullscreen transitions, before comparing rendered model centres.

Precision interaction checks run separately for each numeric control, including
raised and engraved text depth. The full parameter-set JSON/STL regression is
retained separately so one long series of browser actions cannot consume the
entire test deadline. The normal timeout and pixel tolerances are unchanged.

Reset to Defaults always asks for confirmation, including when a control contains
an incomplete draft. Cancel and Escape preserve those drafts. Confirmation resets
all generator parameters and control drafts, requests fresh geometry, and keeps
exports blocked until it arrives. The name is retained, but the saved identity is
cleared so saving the reset draft cannot overwrite the original library entry.
The library, imported files and JSON format remain unchanged.

Run `npm test`, `npm run build`, `npm run test:e2e` and `npm run verify:stl`.
Browser coverage includes precision parity in actual STL downloads, stale export
blocking, input drafts, keyboard/hold controls, saved-design restoration and
360–3440 pixel layouts. Native Windows dialogs and Bambu Studio still require
manual testing; local web checks do not substitute for either.
