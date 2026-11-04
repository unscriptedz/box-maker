import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { DEFAULT_PARAMETERS } from '../src/generators/storage-box/parameters';
import { DEFAULT_ORGANISER } from '../src/generators/storage-organiser/parameters';

const input = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const stl = (page: Page) => page.getByRole('button', { name: 'Export STL', exact: true });
const designType = (page: Page) => page.getByRole('combobox', { name: 'Design type' });
const discard = (page: Page) => page.getByRole('alertdialog', { name: 'Discard unsaved changes?' });
const storage = (page: Page) => page.evaluate(() => Object.fromEntries(['formbox.designs.v1', 'formbox.organisers.v1', 'formbox.draft.v1', 'formbox.organiser-draft.v1'].map((key) => [key, localStorage.getItem(key)])));

const preciseBox = { ...DEFAULT_PARAMETERS, width: 123.456789, depth: 87.35 };
const preciseOrganiser = { ...DEFAULT_ORGANISER, length: 183.456789, layout: { ...DEFAULT_ORGANISER.layout, heightMode: 'tray', columnPositions: [58.1, 120.123456789] } };
const boxFile = JSON.stringify({ format: 'formbox-design', version: 1, units: 'mm', design: { name: 'Imported box', parameters: preciseBox } });
const organiserFile = JSON.stringify({ format: 'formbox-organiser', version: 1, units: 'mm', design: { name: 'Imported tray', parameters: preciseOrganiser } });

async function start(page: Page, items: Record<string, string> = {}) {
  await page.goto('/');
  await page.evaluate((values) => { for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value); }, items);
  await page.reload();
  await expect(stl(page)).toBeEnabled();
}
async function edit(page: Page, label: string, value: string) {
  await input(page, label).fill(value);
  await input(page, label).press('Enter');
  await expect(stl(page)).toBeEnabled();
}
async function importFile(page: Page, contents: string) {
  const pending = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import design', exact: true }).click();
  await (await pending).setFiles({ name: 'design.formbox.json', mimeType: 'application/json', buffer: Buffer.from(contents) });
}
async function exportedJson(page: Page) {
  await expect(stl(page)).toBeEnabled();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export design JSON', exact: true }).click();
  return JSON.parse((await readFile((await (await pending).path())!)).toString());
}
const library = (page: Page) => page.getByRole('dialog', { name: 'My designs.' });

test('one library opens both design types exactly and keeps designs that share an ID separate', async ({ page }) => {
  const boxLibrary = JSON.stringify({ version: 1, designs: [{ id: 'shared-id', name: 'Desk box', parameters: preciseBox, updatedAt: '2026-10-01T00:00:00.000Z' }] });
  const organiserLibrary = JSON.stringify({ version: 1, designs: [{ id: 'shared-id', name: 'Parts tray', parameters: preciseOrganiser, updatedAt: '2026-10-02T00:00:00.000Z' }] });
  await start(page, { 'formbox.designs.v1': boxLibrary, 'formbox.organisers.v1': organiserLibrary });
  await page.getByRole('button', { name: /My designs/ }).click();
  const entries = library(page).locator('.saved-design-open');
  await expect(entries).toHaveCount(2);
  await expect(entries.nth(0)).toContainText('Parts tray');
  await expect(entries.nth(0)).toContainText('Storage Organiser');
  await expect(entries.nth(1)).toContainText('Desk box');
  await expect(entries.nth(1)).toContainText('Storage Box');

  // The box editor holds only defaults, so opening needs no confirmation.
  await entries.nth(0).click();
  await expect(designType(page)).toHaveValue('storage-organiser');
  await expect(stl(page)).toBeEnabled();
  await expect(input(page, 'Design name')).toHaveValue('Parts tray');
  await expect(input(page, 'Length')).toHaveValue('183.456789');
  expect((await exportedJson(page)).design.parameters).toEqual(preciseOrganiser);
  await page.getByRole('button', { name: /My designs/ }).click();
  await expect(library(page).getByRole('button', { name: /^Parts tray/ })).toHaveAttribute('aria-current', 'true');
  await expect(library(page).getByRole('button', { name: /^Parts tray/ })).toContainText('Open now');
  await page.keyboard.press('Escape');

  // Saving writes only the organiser library under its own identity.
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  let stored = await storage(page);
  expect(stored['formbox.designs.v1']).toBe(boxLibrary);
  expect(JSON.parse(stored['formbox.organisers.v1']!).designs.map((design: { id: string }) => design.id)).toEqual(['shared-id']);

  await page.getByRole('button', { name: /My designs/ }).click();
  await library(page).getByRole('button', { name: /^Desk box/ }).click();
  await expect(designType(page)).toHaveValue('storage-box');
  await expect(stl(page)).toBeEnabled();
  await expect(input(page, 'Width')).toHaveValue('123.456789');
  await expect(input(page, 'Depth')).toHaveValue('87.35');

  // Deleting the organiser record leaves the box record and the open box's identity alone.
  const organiserBefore = (await storage(page))['formbox.organisers.v1'];
  await page.getByRole('button', { name: /My designs/ }).click();
  await library(page).getByRole('button', { name: 'Delete Parts tray', exact: true }).click();
  const remove = page.getByRole('alertdialog', { name: 'Delete “Parts tray”?' });
  await expect(remove).toContainText('Storage Organiser design');
  await page.keyboard.press('Escape');
  await expect(library(page)).toBeVisible();
  expect((await storage(page))['formbox.organisers.v1']).toBe(organiserBefore);
  await library(page).getByRole('button', { name: 'Delete Parts tray', exact: true }).click();
  await remove.getByRole('button', { name: 'Delete design', exact: true }).click();
  await expect(library(page).locator('.saved-design-open')).toHaveCount(1);
  stored = await storage(page);
  expect(JSON.parse(stored['formbox.organisers.v1']!).designs).toEqual([]);
  expect(stored['formbox.designs.v1']).toBe(boxLibrary);
  await page.keyboard.press('Escape');
  await edit(page, 'Height', '61.25');
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  const boxes = JSON.parse((await storage(page))['formbox.designs.v1']!).designs;
  expect(boxes.map((design: { id: string }) => design.id)).toEqual(['shared-id']);
  expect(boxes[0].parameters).toEqual({ ...preciseBox, height: 61.25 });
});

test('imports either file type from either editor, exactly, and cancelling changes nothing', async ({ page }) => {
  await start(page);
  await edit(page, 'Width', '150.5');
  await expect(page.getByText('Saved on this device')).toBeVisible();
  const before = await storage(page);

  await importFile(page, organiserFile);
  const review = page.getByRole('dialog', { name: 'Review imported design' });
  await expect(review).toContainText('Imported tray');
  await expect(review).toContainText('Storage Organiser');
  await expect(review).toContainText('Formbox will switch to Storage Organiser to open it. Your Storage Box design, “Everyday box”, stays available under Design type.');
  await expect(review.locator('.discard-warning')).toHaveCount(0);
  await review.getByRole('button', { name: 'Cancel import', exact: true }).click();
  await expect(designType(page)).toHaveValue('storage-box');
  await expect(input(page, 'Width')).toHaveValue('150.5');
  expect(await storage(page)).toEqual(before);

  await importFile(page, organiserFile);
  await review.getByRole('button', { name: 'Import design', exact: true }).click();
  await expect(designType(page)).toHaveValue('storage-organiser');
  await expect(stl(page)).toBeEnabled();
  await expect(page.getByRole('status')).toContainText('Design imported into the editor.');
  await expect(input(page, 'Design name')).toHaveValue('Imported tray');
  await expect(input(page, 'Length')).toHaveValue('183.456789');
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
  expect(await exportedJson(page)).toEqual(JSON.parse(organiserFile));
  // The box design was kept as its draft, including the autosave delay.
  expect(JSON.parse((await storage(page))['formbox.draft.v1']!).parameters.width).toBe(150.5);
  expect((await storage(page))['formbox.designs.v1']).toBe(before['formbox.designs.v1']);

  // A box file opens in Storage Box; replacing its unsaved draft is stated first.
  await importFile(page, boxFile);
  await expect(review).toContainText('Formbox will switch to Storage Box to open it.');
  await expect(review.locator('.discard-warning')).toHaveText('Your unsaved Storage Box draft “Everyday box” will be discarded. Designs saved in My designs are not affected.');
  await review.getByRole('button', { name: 'Import design', exact: true }).click();
  await expect(designType(page)).toHaveValue('storage-box');
  await expect(stl(page)).toBeEnabled();
  await expect(input(page, 'Design name')).toHaveValue('Imported box');
  await expect(input(page, 'Width')).toHaveValue('123.456789');
  expect(await exportedJson(page)).toEqual(JSON.parse(boxFile));
  await designType(page).selectOption('storage-organiser');
  await expect(input(page, 'Length')).toHaveValue('183.456789');

  // Unknown files are refused without touching either editor or storage.
  const settled = await storage(page);
  await importFile(page, JSON.stringify({ format: 'formbox-container', version: 1, units: 'mm', design: {} }));
  await expect(page.getByRole('status')).toContainText('Design not imported. This file comes from a different version of Formbox');
  await importFile(page, '{"hello": "world"}');
  await expect(page.getByRole('status')).toContainText('Design not imported. This file is not a Formbox design.');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(input(page, 'Length')).toHaveValue('183.456789');
  expect(await storage(page)).toEqual(settled);
});

test('starting or opening a design never discards unsaved work without confirmation', async ({ page }) => {
  await start(page);
  await edit(page, 'Width', '150');
  await page.getByRole('button', { name: 'New design', exact: true }).click();
  const choose = page.getByRole('dialog', { name: 'New design' });
  await expect(choose.getByRole('button', { name: /^(Storage Box|Storage Organiser|Name Organiser)/ })).toHaveCount(3);
  await expect(choose.getByRole('button', { name: /^Name Organiser/ })).toContainText('printed as two parts');
  await choose.getByRole('button', { name: /^Storage Box/ }).click();
  await expect(discard(page)).toContainText('Your unsaved changes to “Everyday box” will be discarded.');
  await discard(page).getByRole('button', { name: 'Keep editing', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(input(page, 'Width')).toHaveValue('150');

  await page.getByRole('button', { name: 'New design', exact: true }).click();
  await choose.getByRole('button', { name: /^Storage Box/ }).click();
  await discard(page).getByRole('button', { name: 'Discard and start new', exact: true }).click();
  await expect(input(page, 'Width')).toHaveValue('120');
  await expect(input(page, 'Design name')).toHaveValue('Untitled box');

  // Defaults hold nothing to lose, so switching to a new organiser is immediate.
  await page.getByRole('button', { name: 'New design', exact: true }).click();
  await choose.getByRole('button', { name: /^Storage Organiser/ }).click();
  await expect(designType(page)).toHaveValue('storage-organiser');
  await expect(stl(page)).toBeEnabled();
  await expect(input(page, 'Design name')).toHaveValue('Untitled organiser');
  await expect(page.getByRole('status')).toContainText('New Storage Organiser started.');
  await edit(page, 'Rows', '3');
  await expect(page.getByText('Saved on this device')).toBeVisible();

  // A new box keeps the organiser as its draft…
  await page.getByRole('button', { name: 'New design', exact: true }).click();
  await choose.getByRole('button', { name: /^Storage Box/ }).click();
  await expect(designType(page)).toHaveValue('storage-box');
  await expect(stl(page)).toBeEnabled();
  // …and returning to a new organiser would replace that unsaved draft.
  await page.getByRole('button', { name: 'New design', exact: true }).click();
  await choose.getByRole('button', { name: /^Storage Organiser/ }).click();
  await expect(discard(page)).toContainText('Your unsaved Storage Organiser draft “Untitled organiser” will be discarded.');
  await page.keyboard.press('Escape');
  await expect(designType(page)).toHaveValue('storage-box');
  await designType(page).selectOption('storage-organiser');
  await expect(input(page, 'Rows')).toHaveValue('3');

  // Unfinished entries count as unsaved work too.
  await input(page, 'Length').fill('');
  await page.getByRole('button', { name: 'New design', exact: true }).click();
  await choose.getByRole('button', { name: /^Storage Box/ }).click();
  await expect(discard(page)).toContainText('The unfinished entries in “Untitled organiser” will be discarded.');
  await discard(page).getByRole('button', { name: 'Keep editing', exact: true }).click();
  await expect(input(page, 'Length')).toHaveValue('');
});

test('existing drafts and libraries load unchanged, and save, open and import work offline', async ({ page, context }) => {
  const boxLibrary = JSON.stringify({ version: 1, designs: [{ id: 'legacy-box', name: 'Legacy box', parameters: preciseBox, updatedAt: '2026-10-18T00:00:00.000Z' }] });
  const organiserLibrary = JSON.stringify({ version: 1, designs: [{ id: 'legacy-tray', name: 'Legacy tray', parameters: preciseOrganiser, updatedAt: '2026-10-19T00:00:00.000Z' }] });
  const boxDraft = JSON.stringify({ version: 1, name: 'Legacy box', parameters: preciseBox, id: 'legacy-box' });
  const organiserDraft = JSON.stringify({ version: 1, name: 'Draft tray', parameters: { ...DEFAULT_ORGANISER, width: 99.99 } });
  const seeded = { 'formbox.designs.v1': boxLibrary, 'formbox.organisers.v1': organiserLibrary, 'formbox.draft.v1': boxDraft, 'formbox.organiser-draft.v1': organiserDraft };
  await start(page, seeded);
  await expect(input(page, 'Design name')).toHaveValue('Legacy box');
  await expect(input(page, 'Width')).toHaveValue('123.456789');
  await page.getByRole('button', { name: /My designs/ }).click();
  await expect(page.getByRole('button', { name: /My designs/ })).toContainText('2');
  await expect(library(page).locator('.saved-design-open')).toHaveCount(2);
  await page.keyboard.press('Escape');
  expect(await storage(page)).toEqual(seeded);

  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }));
  });
  await context.setOffline(true);

  // The organiser draft holds unsaved work, so opening a saved tray asks first.
  await page.getByRole('button', { name: /My designs/ }).click();
  await library(page).getByRole('button', { name: /^Legacy tray/ }).click();
  await expect(discard(page)).toContainText('Your unsaved Storage Organiser draft “Draft tray” will be discarded.');
  await discard(page).getByRole('button', { name: 'Discard and open', exact: true }).click();
  await expect(designType(page)).toHaveValue('storage-organiser');
  await expect(stl(page)).toBeEnabled();
  await expect(input(page, 'Length')).toHaveValue('183.456789');
  await edit(page, 'Rows', '4');
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  const stored = await storage(page);
  expect(JSON.parse(stored['formbox.organisers.v1']!).designs).toEqual([expect.objectContaining({ id: 'legacy-tray', parameters: { ...preciseOrganiser, layout: { ...preciseOrganiser.layout, rows: 4 } } })]);
  expect(stored['formbox.designs.v1']).toBe(boxLibrary);
  expect(stored['formbox.draft.v1']).toBe(boxDraft);

  await importFile(page, boxFile);
  await page.getByRole('dialog').getByRole('button', { name: 'Import design', exact: true }).click();
  await expect(designType(page)).toHaveValue('storage-box');
  await expect(stl(page)).toBeEnabled();
  await expect(input(page, 'Design name')).toHaveValue('Imported box');
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  expect(JSON.parse((await storage(page))['formbox.designs.v1']!).designs.map((design: { name: string }) => design.name)).toEqual(['Imported box', 'Legacy box']);
  await page.reload();
  await expect(stl(page)).toBeEnabled();
  await expect(input(page, 'Design name')).toHaveValue('Imported box');
  await page.getByRole('button', { name: /My designs/ }).click();
  await expect(library(page).locator('.saved-design-open')).toHaveCount(3);
});
