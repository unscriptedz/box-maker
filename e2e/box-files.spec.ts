import { expect, test, type Page } from '@playwright/test';
import boxFixtures from '../validation/stl/manifest.json' with { type: 'json' };
import organiserFixtures from '../validation/organiser-stl/manifest.json' with { type: 'json' };
import nameFixtures from '../validation/name-organiser-stl/manifest.json' with { type: 'json' };
import { BOX_KEYS, boxDraft, download, edit, field, goTo, importFile, openBox, openMoreSettings, ready } from './box-helpers';

const v1 = (format: string, parameters: unknown) => JSON.stringify({ format, version: 1, units: 'mm', design: { name: 'Old file', parameters } });
const review = (page: Page) => page.getByRole('dialog', { name: 'Review imported design' });

for (const [format, parameters, source, width] of [
  ['formbox-design', boxFixtures[8].parameters, 'Storage Box file (older format, converted)', String(boxFixtures[8].parameters.width)],
  ['formbox-organiser', organiserFixtures[5].parameters, 'Storage Organiser file (older format, converted)', String(organiserFixtures[5].parameters.length)],
  ['formbox-name-organiser', nameFixtures[0].parameters, 'Name Organiser file (older format, converted)', null],
] as const) {
  test(`imports an old ${format} file`, async ({ page }) => {
    await openBox(page);
    await importFile(page, v1(format, parameters));
    // The review names the format the file came from.
    await expect(review(page)).toContainText(source);
    await review(page).getByRole('button', { name: 'Import design' }).click();
    await ready(page);
    await expect(field(page, 'Design name')).toHaveValue('Old file');
    if (width) await expect(field(page, 'Width')).toHaveValue(width);
    if (format === 'formbox-name-organiser') {
      // Saved before plaques existed, so it opens as block letters.
      await goTo(page, 'Front');
      await expect(page.getByRole('radio', { name: 'Block letters', exact: true })).toBeChecked();
    }
  });
}
test('Export design JSON writes formbox-box version 2 and imports back exactly', async ({ page }) => {
  await openBox(page);
  await edit(page, 'Width', '150');
  await goTo(page, 'Download');
  const file = await download(page, 'Export design JSON');
  expect(JSON.parse(file.bytes.toString())).toMatchObject({ format: 'formbox-box', version: 2, units: 'mm' });
  await goTo(page, 'Size');
  await edit(page, 'Width', '170');
  await importFile(page, file.bytes.toString());
  await review(page).getByRole('button', { name: 'Import design' }).click();
  await ready(page);
  await expect(field(page, 'Width')).toHaveValue('150');
  await goTo(page, 'Download');
  // Exporting the imported design writes the same bytes.
  expect((await download(page, 'Export design JSON')).bytes.equals(file.bytes)).toBe(true);
});
const impossible = { // schema-valid, but an 80 mm wall leaves no inside: the CAD preflight rejects it
  origin: 'box', shape: { outline: 'rectangle', cornerRadius: 12, polygonSides: 6 }, width: 180, depth: 120, height: 35, wallThickness: 80, floorThickness: 2.4,
  spaces: { kind: 'space' }, dividers: { thickness: 1.8, height: 25, heightMode: 'tray' }, label: { text: '', mode: 'raised', size: 10, depth: 0.8 }, front: { style: 'none' },
};
for (const [label, contents, message] of [
  ['malformed JSON', '{', 'The design file contains invalid JSON.'],
  ['an unknown format', JSON.stringify({ format: 'other', version: 1 }), 'is not a'],
  ['a future formbox format', JSON.stringify({ format: 'formbox-lid', version: 1 }), 'different version'],
  ['a formbox-box version 1 file', JSON.stringify({ format: 'formbox-box', version: 1, units: 'mm', design: {} }), 'This app supports version 2.'],
  ['geometry that cannot be built', JSON.stringify({ format: 'formbox-box', version: 2, units: 'mm', design: { name: 'Broken', parameters: impossible } }), 'Design not imported.'],
] as const) {
  test(`importing ${label} keeps the current design`, async ({ page }) => {
    await openBox(page);
    await edit(page, 'Width', '150');
    await importFile(page, contents);
    await expect(page.getByRole('status').filter({ hasText: message })).toBeVisible();
    await expect(review(page)).toHaveCount(0);
    await expect(field(page, 'Width')).toHaveValue('150');
  });
}
test('a file over 64 KiB is refused before it is read', async ({ page }) => {
  await openBox(page);
  await importFile(page, ' '.repeat(64 * 1024 + 1));
  await expect(page.getByRole('status').filter({ hasText: 'Design files must be 64 KiB or smaller.' })).toBeVisible();
});
test('the import review can be cancelled with Escape and changes nothing', async ({ page }) => {
  await openBox(page);
  await importFile(page, v1('formbox-design', boxFixtures[8].parameters));
  await expect(review(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(review(page)).toHaveCount(0);
  await expect(field(page, 'Width')).toHaveValue('180');
});
test('editable JSON restores parameters and identical STL offline without overwriting a saved design', async ({ page, context }) => {
  const stored = (key: string) => page.evaluate((name) => localStorage.getItem(name), key);
  await openBox(page, boxDraft());
  await field(page, 'Design name').fill('Portable storage');
  await page.getByRole('radio', { name: 'Rounded corners' }).check();
  await field(page, 'Width').fill('123.45');
  await openMoreSettings(page);
  await field(page, 'Floor label').fill('B8O');
  await page.getByRole('radio', { name: 'Engraved' }).check();
  await ready(page);
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  const originalLibrary = await stored(BOX_KEYS.library);
  await goTo(page, 'Download');
  const originalStl = (await download(page, 'Export STL')).bytes;
  const jsonBytes = (await download(page, 'Export design JSON')).bytes;
  const json = JSON.parse(jsonBytes.toString('utf8'));
  expect(json).toMatchObject({ format: 'formbox-box', version: 2, units: 'mm', design: { name: 'Portable storage', parameters: { shape: { outline: 'rounded' }, width: 123.45, label: { text: 'B8O', mode: 'engraved' } } } });
  expect(json.design).not.toHaveProperty('id');
  await goTo(page, 'Size');
  await field(page, 'Design name').fill('Current draft');
  await field(page, 'Floor label').fill('CHANGED');
  await ready(page);
  await expect(page.getByText('Saved on this device')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }));
  });
  await context.setOffline(true);
  const currentDraft = await stored(BOX_KEYS.draft);
  await importFile(page, jsonBytes.toString('utf8'));
  await expect(review(page)).toContainText('Portable storage');
  await review(page).getByRole('button', { name: 'Cancel import', exact: true }).click();
  await expect(field(page, 'Design name')).toHaveValue('Current draft');
  await expect(field(page, 'Floor label')).toHaveValue('CHANGED');
  expect(await stored(BOX_KEYS.draft)).toBe(currentDraft);
  await importFile(page, jsonBytes.toString('utf8'));
  await review(page).getByRole('button', { name: 'Import design', exact: true }).click();
  await ready(page);
  await expect(field(page, 'Design name')).toHaveValue('Portable storage');
  await openMoreSettings(page);
  await expect(field(page, 'Floor label')).toHaveValue('B8O');
  await goTo(page, 'Download');
  expect((await download(page, 'Export STL')).bytes).toEqual(originalStl);
  expect((await download(page, 'Export design JSON')).bytes).toEqual(jsonBytes);
  expect(await stored(BOX_KEYS.library)).toBe(originalLibrary);
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  expect(JSON.parse((await stored(BOX_KEYS.library))!).designs).toHaveLength(2);
  await context.setOffline(false);
});
