// Values from src/generators/box, which e2e cannot import (it pulls in the font files).
// tests/e2e-box-data.test.ts checks that they match.
export const BOX_KEYS = { library: 'formbox.boxes.v1', draft: 'formbox.box-draft.v1', hidden: 'formbox.boxes.hidden.v1' } as const;
export const OLD_KEYS = ['formbox.designs.v1', 'formbox.draft.v1', 'formbox.organisers.v1', 'formbox.organiser-draft.v1', 'formbox.name-organisers.v1', 'formbox.name-organiser-draft.v1', 'formbox.active-generator.v1'] as const;
/** A schema-valid box with one open space: the default size without its walls. */
export const PLAIN_BOX = {
  origin: 'box', shape: { outline: 'rectangle', cornerRadius: 12, polygonSides: 6 }, width: 180, depth: 120, height: 35, wallThickness: 2.4, floorThickness: 2.4,
  spaces: { kind: 'space' }, dividers: { thickness: 1.8, height: 25, heightMode: 'tray' }, label: { text: '', mode: 'raised', size: 10, depth: 0.8 }, front: { style: 'none' },
};
