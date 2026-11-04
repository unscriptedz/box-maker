import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { inspectStl } from '../tests/helpers/inspect-stl';

const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const trayButton = (page: Page) => page.getByRole('button', { name: 'Export tray STL', exact: true });
const lettersButton = (page: Page) => page.getByRole('button', { name: 'Export letters STL', exact: true });

async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
  await page.getByRole('combobox', { name: 'Design type' }).selectOption('name-organiser');
  await expect(trayButton(page)).toBeEnabled();
}
async function edit(page: Page, label: string, value: string) {
  await field(page, label).fill(value);
  await field(page, label).press('Enter');
}
async function download(page: Page, name: string) {
  await expect(page.locator('#export-message')).toHaveText('Current CAD geometry is available for export.');
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name, exact: true }).click();
  const file = await pending;
  return { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) };
}
async function importJson(page: Page, contents: string) {
  const pending = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import design', exact: true }).click();
  await (await pending).setFiles({ name: 'name.formbox.json', mimeType: 'application/json', buffer: Buffer.from(contents) });
}

test('the default name organiser exports a tray and face-down letters with live name metrics', async ({ page }) => {
  await open(page);
  await expect(lettersButton(page)).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toHaveCount(0);
  await expect(page.locator('.export-metrics')).toContainText('Printable parts2');
  await expect(page.getByTestId('name-width')).toContainText('× 45 mm');
  await expect(page.getByText('Print the tray upright and the letters face down, each in its own colour. Glue the letters into their pockets.')).toBeVisible();
  const tray = await download(page, 'Export tray STL');
  expect(tray.name).toBe('Name caddy-tray.stl');
  const traySize = inspectStl(tray.bytes).size;
  expect(traySize[1]).toBeCloseTo(80, 3);
  expect(traySize[2]).toBeCloseTo(50, 3);
  const letters = await download(page, 'Export letters STL');
  expect(letters.name).toBe('Name caddy-letters.stl');
  const flat = inspectStl(letters.bytes, { components: 5 });
  expect(flat.size[2]).toBeCloseTo(20, 3);
});

test('editing the name, font and spacing rebuilds the design in capitals, and a floating accent is reported', async ({ page }) => {
  await open(page);
  const width = async () => page.getByTestId('name-width').textContent();
  const before = await width();
  await field(page, 'Name').fill('Noah');
  await expect(field(page, 'Name')).toHaveValue('NOAH');
  await page.getByRole('combobox', { name: 'Font', exact: true }).selectOption('sniglet');
  await edit(page, 'Letter spacing', '10');
  await expect(trayButton(page)).toBeEnabled();
  await expect.poll(width).not.toBe(before);
  await field(page, 'Name').fill('É');
  await edit(page, 'Tray height', '20');
  await expect(page.locator('#export-message')).toContainText('sits above the tray');
  await expect(trayButton(page)).toBeDisabled();
  await field(page, 'Name').fill('zo★');
  await expect(field(page, 'Name')).toHaveValue('ZO★');
  await expect(page.locator('#export-message')).toContainText('does not contain: ★');
});

test('a custom length, compartments and build-plate warnings', async ({ page }) => {
  await open(page);
  await expect(page.locator('.plate-warning')).toContainText('180 mm bed');
  await page.getByRole('radio', { name: 'Custom', exact: true }).check();
  await edit(page, 'Tray length', '300');
  await expect(page.locator('.plate-warning')).toContainText('256 mm bed');
  await edit(page, 'Columns', '4');
  await expect(page.locator('[data-compartment]')).toHaveCount(4);
  const tray = inspectStl((await download(page, 'Export tray STL')).bytes);
  expect(tray.size[0]).toBeCloseTo(300, 3);
  await page.getByRole('radio', { name: 'Fit the name', exact: true }).check();
  await expect(field(page, 'Tray length')).toHaveCount(0);
  await expect(page.locator('[data-compartment]')).toHaveCount(4);
});

test('save, reload, JSON export and import review from Storage Box', async ({ page }) => {
  await open(page);
  await field(page, 'Name').fill('Ava');
  await page.getByRole('textbox', { name: 'Design name' }).fill('Ava caddy');
  await expect(trayButton(page)).toBeEnabled();
  await page.getByRole('button', { name: /Save design/ }).click();
  const json = (await download(page, 'Export design JSON')).bytes.toString();
  expect(JSON.parse(json)).toMatchObject({ format: 'formbox-name-organiser', version: 1, units: 'mm', design: { name: 'Ava caddy', parameters: { name: 'AVA' } } });
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Design type' })).toHaveValue('name-organiser');
  await expect(field(page, 'Name')).toHaveValue('AVA');
  await page.getByRole('button', { name: /My designs/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Name Organiser');
  await page.keyboard.press('Escape');
  await page.getByRole('combobox', { name: 'Design type' }).selectOption('storage-box');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
  await edit(page, 'Width', '150');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
  await importJson(page, json);
  const review = page.getByRole('dialog');
  await expect(review).toContainText('Formbox will switch to Name Organiser to open it.');
  await review.getByRole('button', { name: 'Import design', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Design type' })).toHaveValue('name-organiser');
  await expect(field(page, 'Name')).toHaveValue('AVA');
  // The open box design was kept as its own draft.
  await page.getByRole('combobox', { name: 'Design type' }).selectOption('storage-box');
  await expect(field(page, 'Width')).toHaveValue('150');
});

test('dividers can be dragged in the top-down layout', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('heading', { name: 'Top-down layout' })).toBeVisible();
  const divider = page.getByRole('slider', { name: /Column divider 1/ });
  const before = await divider.getAttribute('aria-valuenow');
  await divider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(divider).not.toHaveAttribute('aria-valuenow', before!);
  await page.keyboard.press('Control+z');
  await expect(divider).toHaveAttribute('aria-valuenow', before!);
});
