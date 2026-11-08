import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { inspectStl } from '../tests/helpers/inspect-stl';

const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const trayButton = (page: Page) => page.getByRole('button', { name: 'Export tray STL', exact: true });
const lettersButton = (page: Page) => page.getByRole('button', { name: 'Export letters STL', exact: true });

const boxButton = (page: Page) => page.getByRole('button', { name: 'Export box STL', exact: true });
const plateButton = (page: Page) => page.getByRole('button', { name: 'Export plate STL', exact: true });

/** A new name organiser: the plaque style. */
async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
  await page.getByRole('combobox', { name: 'Design type' }).selectOption('name-organiser');
  await expect(boxButton(page)).toBeEnabled();
}
/** Block letters: joined letters as tall as the box. */
async function openBlock(page: Page) {
  await open(page);
  await page.getByRole('radio', { name: 'Block letters', exact: true }).check();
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

test('block letters export a tray and a joined, face-down front as tall as the box', async ({ page }) => {
  await openBlock(page);
  await expect(page.getByRole('checkbox', { name: /Match the letters/ })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: /Join letters/ })).toBeChecked();
  await expect(field(page, 'Letter overlap')).toHaveValue('1.5');
  // Joined letters keep only the gap between words.
  await expect(field(page, 'Word gap')).toHaveValue('2');
  await expect(field(page, 'Letter spacing')).toHaveCount(0);
  await expect(field(page, 'Letter depth')).toHaveValue('15');
  await expect(lettersButton(page)).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toHaveCount(0);
  await expect(page.locator('.export-metrics')).toContainText('Printable parts2');
  await expect(page.getByTestId('name-width')).toContainText('× 42 mm');
  await expect(page.getByText('Print the tray upright and the letters face down, each in its own colour. Glue the front flat onto the tray front.')).toBeVisible();
  const tray = await download(page, 'Export tray STL');
  expect(tray.name).toBe('Name caddy-tray.stl');
  const traySize = inspectStl(tray.bytes).size;
  expect(traySize[1]).toBeCloseTo(80, 3);
  expect(traySize[2]).toBeCloseTo(42, 3);
  const letters = await download(page, 'Export letters STL');
  expect(letters.name).toBe('Name caddy-letters.stl');
  const flat = inspectStl(letters.bytes, { components: 1 });
  expect(flat.size[1]).toBeCloseTo(42, 3);
  expect(flat.size[2]).toBeCloseTo(15, 3);
});

test('editing the name, font and spacing rebuilds the design in capitals, and a floating accent is reported', async ({ page }) => {
  await openBlock(page);
  const width = async () => page.getByTestId('name-width').textContent();
  const before = await width();
  await field(page, 'Name').fill('Noah');
  await expect(field(page, 'Name')).toHaveValue('NOAH');
  await page.getByRole('combobox', { name: 'Font', exact: true }).selectOption('sniglet');
  await page.getByRole('checkbox', { name: /Join letters/ }).uncheck();
  await edit(page, 'Letter spacing', '10');
  await expect(trayButton(page)).toBeEnabled();
  await expect.poll(width).not.toBe(before);
  await field(page, 'Name').fill('É');
  await page.getByRole('checkbox', { name: /Match the letters/ }).uncheck();
  await edit(page, 'Tray height', '20');
  await expect(page.locator('#export-message')).toContainText('sits above the tray');
  await expect(trayButton(page)).toBeDisabled();
  await field(page, 'Name').fill('zo★');
  await expect(field(page, 'Name')).toHaveValue('ZO★');
  await expect(page.locator('#export-message')).toContainText('does not contain: ★');
});

test('a custom length, compartments and build-plate warnings', async ({ page }) => {
  await openBlock(page);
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
  await openBlock(page);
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

test('switching style or removing pockets clears the errors of the fields it hides', async ({ page }) => {
  const message = page.locator('#export-message');
  await open(page);
  await field(page, 'Plate border').fill('1');
  await expect(message).toContainText('Finish the highlighted measurements');
  await page.getByRole('radio', { name: 'Block letters', exact: true }).check();
  await expect(trayButton(page)).toBeEnabled();
  await field(page, 'Letter overlap').fill('0');
  await expect(message).toContainText('Finish the highlighted measurements');
  await page.getByRole('radio', { name: 'Plaque', exact: true }).check();
  await expect(boxButton(page)).toBeEnabled();
  await page.getByRole('radio', { name: 'Block letters', exact: true }).check();
  await edit(page, 'Letter lift', '2');
  await edit(page, 'Pocket depth', '1');
  await expect(page.getByText('Glue the letters into their pockets.', { exact: false })).toBeVisible();
  await field(page, 'Pocket clearance').fill('5');
  await expect(message).toContainText('Finish the highlighted measurements');
  await edit(page, 'Pocket depth', '0');
  await expect(field(page, 'Pocket clearance')).toHaveCount(0);
  await expect(trayButton(page)).toBeEnabled();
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

test('a new name organiser is a plaque: a rounded-back box and a thick one-piece plate that prints flat', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('radio', { name: 'Plaque', exact: true })).toBeChecked();
  await expect(field(page, 'Plate thickness')).toHaveValue('6');
  await expect(field(page, 'Letter relief')).toHaveValue('4');
  await expect(field(page, 'Corner radius')).toHaveValue('15');
  await expect(page.getByRole('checkbox', { name: /Match the plate/ })).toBeChecked();
  await expect(page.getByText(/The rim lines up with the plate top, [\d.]+ mm high\./)).toBeVisible();
  await expect(trayButton(page)).toHaveCount(0);
  await expect(page.locator('.export-metrics')).toContainText('Printable parts2');
  const plate = await download(page, 'Export plate STL');
  expect(plate.name).toBe('Name caddy-plate.stl');
  const flat = inspectStl(plate.bytes);
  expect(flat.components).toBe(1);
  expect(flat.size[2]).toBeCloseTo(10, 3);
  const box = await download(page, 'Export box STL');
  expect(box.name).toBe('Name caddy-box.stl');
  const boxSize = inspectStl(box.bytes).size;
  // The plate sinks into a pocket in front of the 80 mm box: the frame adds the plate thickness.
  await expect(page.getByRole('checkbox', { name: /Sink the plate into the box/ })).toBeChecked();
  await expect(page.getByText("The box wraps the plate's sides and bottom so it sits flush.")).toBeVisible();
  await expect(field(page, 'Pocket clearance')).toHaveValue('0.15');
  expect(boxSize[1]).toBeCloseTo(86, 3);
  // The plate fills the pocket: box length less a 3 mm wall and 0.15 mm clearance each side,
  // and it reaches the rim from one clearance above the 3 mm lip.
  expect(flat.size[0]).toBeCloseTo(boxSize[0] - 2 * 3 - 2 * 0.15, 3);
  expect(flat.size[1]).toBeCloseTo(boxSize[2] - 3 - 0.15, 3);
  await expect(page.locator('#model-settings .print-instructions')).toContainText('change filament at 6 mm');
  await expect(page.locator('#model-settings .print-instructions')).toContainText('Drop the plate into the front pocket and glue it to the box front.');
});

test('unticking the sunk plate glues it over the whole box front and hides the clearance', async ({ page }) => {
  await open(page);
  await field(page, 'Pocket clearance').fill('5');
  await expect(page.locator('#export-message')).toContainText('Finish the highlighted measurements');
  await page.getByRole('checkbox', { name: /Sink the plate into the box/ }).uncheck();
  await expect(field(page, 'Pocket clearance')).toHaveCount(0);
  await expect(boxButton(page)).toBeEnabled();
  const flat = inspectStl((await download(page, 'Export plate STL')).bytes);
  const boxSize = inspectStl((await download(page, 'Export box STL')).bytes).size;
  expect(boxSize[1]).toBeCloseTo(80, 3);
  // The plate is exactly the box front: as wide as the box and as tall as it.
  expect(flat.size[0]).toBeCloseTo(boxSize[0], 3);
  expect(flat.size[1]).toBeCloseTo(boxSize[2], 3);
  await expect(page.locator('#model-settings .print-instructions')).toContainText('Glue the plate to the front of the box.');
});

test('switching between block letters and a plaque keeps the settings of each style', async ({ page }) => {
  await open(page);
  await edit(page, 'Plate border', '9');
  await page.getByRole('radio', { name: 'Block letters', exact: true }).check();
  await expect(trayButton(page)).toBeEnabled();
  await expect(field(page, 'Plate border')).toHaveCount(0);
  await expect(field(page, 'Letter depth')).toBeVisible();
  await page.getByRole('radio', { name: 'Plaque', exact: true }).check();
  await expect(boxButton(page)).toBeEnabled();
  await expect(field(page, 'Plate border')).toHaveValue('9');
});

test('the plate outline and box shape change the printed parts', async ({ page }) => {
  await open(page);
  // Matching the plate, both outlines are the box front.
  const matched = inspectStl((await download(page, 'Export plate STL')).bytes);
  await page.getByRole('radio', { name: 'Rounded rectangle', exact: true }).check();
  expect(inspectStl((await download(page, 'Export plate STL')).bytes).volume).toBeCloseTo(matched.volume, 1);
  // A lower custom box lets the plate rise above the rim over the letters.
  await page.getByRole('checkbox', { name: /Match the plate/ }).uncheck();
  await edit(page, 'Tray height', '30');
  const rounded = inspectStl((await download(page, 'Export plate STL')).bytes);
  await page.getByRole('radio', { name: 'Follow the letters', exact: true }).check();
  const follow = inspectStl((await download(page, 'Export plate STL')).bytes);
  expect(rounded.size[0]).toBeCloseTo(follow.size[0], 3);
  // Its flat top covers more than the outline that follows the letters.
  expect(rounded.volume).toBeGreaterThan(follow.volume);
  await page.getByRole('radio', { name: 'Follow the letters', exact: true }).check();
  const roundedBack = inspectStl((await download(page, 'Export box STL')).bytes).volume;
  await page.getByRole('radio', { name: 'Square', exact: true }).check();
  await expect(field(page, 'Corner radius')).toHaveCount(0);
  await expect(boxButton(page)).toBeEnabled();
  const square = inspectStl((await download(page, 'Export box STL')).bytes).volume;
  expect(square).toBeGreaterThan(roundedBack);
});

test('a name organiser file saved before plaques opens as block letters', async ({ page }) => {
  const manifest = JSON.parse(await readFile('validation/name-organiser-stl/manifest.json', 'utf8'));
  const file = JSON.stringify({ format: 'formbox-name-organiser', version: 1, units: 'mm', design: { name: 'Old caddy', parameters: manifest[0].parameters } });
  await open(page);
  await importJson(page, file);
  await page.getByRole('dialog').getByRole('button', { name: 'Import design', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Block letters', exact: true })).toBeChecked();
  await expect(trayButton(page)).toBeEnabled();
});
