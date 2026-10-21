# Formbox studio presentation

Shared design tokens live in `src/styles/tokens.css`. `src/styles/studio.css`
styles the shell, docked panels, navigation, cards, dialogs and common controls.
Fonts use the operating system; icons come from the existing bundled Lucide package.

## Precision controls

`src/components/ui/PrecisionControl.tsx` is generator-independent. Supply its
label, current numeric value, unit, existing min/max constraints, adjustment step,
and callbacks for numeric changes and draft validity. Integer fields explicitly
set `integer`. `NumberField.tsx` is the storage-box adapter.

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
