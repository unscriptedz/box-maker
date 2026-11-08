import { expect, test, type Page } from '@playwright/test';
import { inspectStl } from '../tests/helpers/inspect-stl';
import { BOX_KEYS, download, edit, field, goTo, openBox, ready } from './box-helpers';

const more = (page: Page) => page.locator('#model-settings section:not([hidden]) details.more-settings');
const draft = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null')?.parameters, BOX_KEYS.draft);

test('a plaque front exports a box and a one-piece plate', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Plaque', exact: true }).check();
  await ready(page);
  await goTo(page, 'Download');
  inspectStl((await download(page, 'Export box STL')).bytes);
  inspectStl((await download(page, 'Export plate STL')).bytes, { components: 1 });
});
test('block letters export a tray and a joined front as tall as the box', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Block letters', exact: true }).check();
  await ready(page);
  await goTo(page, 'Download');
  inspectStl((await download(page, 'Export letters STL')).bytes, { components: 1 });
});
test('typing a name rebuilds it in capitals and widens the box', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Plaque', exact: true }).check();
  await field(page, 'Name').fill('melanie');
  await expect(field(page, 'Name')).toHaveValue('MELANIE');
  await ready(page);
  await goTo(page, 'Size');
  expect(Number(await field(page, 'Width').inputValue())).toBeGreaterThan(180);
});
test('Front shows style, name, font and letter size, with the rest in More settings', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Plaque', exact: true }).check();
  expect(await page.locator('#model-settings [data-setting]:visible').count()).toBe(4);
  await expect(field(page, 'Plate thickness')).toBeHidden();
  // Every step keeps its panel mounted: open the Front step's own More settings.
  await more(page).locator('summary', { hasText: 'More settings' }).click();
  await expect(field(page, 'Plate thickness')).toHaveValue('6');
});
test('block letters are unavailable on a rounded box and say why', async ({ page }) => {
  await openBox(page);
  await page.getByRole('radio', { name: 'Rounded corners' }).check();
  await goTo(page, 'Front');
  await expect(page.getByRole('radio', { name: 'Block letters', exact: true })).toBeDisabled();
  await expect(page.getByText('Block letters need square corners. Change the shape in Size.')).toBeVisible();
});
test('Undo after typing a name brings back the width and the walls', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Plaque', exact: true }).check();
  await ready(page);
  await expect.poll(async () => (await draft(page))?.front?.name).toBe('CHLOE');
  const before = await draft(page);
  await field(page, 'Name').fill('MELANIE');
  await ready(page);
  await expect.poll(async () => (await draft(page))?.front?.name).toBe('MELANIE');
  expect((await draft(page)).width).toBeGreaterThan(before.width);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await ready(page);
  await expect(field(page, 'Name')).toHaveValue('CHLOE');
  await expect.poll(async () => (await draft(page))?.front?.name).toBe('CHLOE');
  const after = await draft(page);
  expect(after.width).toBe(before.width);
  expect(after.spaces).toEqual(before.spaces);
  await goTo(page, 'Size');
  expect(Number(await field(page, 'Width').inputValue())).toBeCloseTo(before.width, 3);
});
test('a typed width or height leaves the name, and the Size buttons fit it again', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Block letters', exact: true }).check();
  await ready(page);
  await goTo(page, 'Size');
  const fitted = await field(page, 'Width').inputValue();
  const matched = await field(page, 'Height').inputValue();
  await expect(page.getByText('The width follows the name.')).toBeVisible();
  await expect(page.getByText('The height matches the letters.')).toBeVisible();
  await edit(page, 'Width', '300');
  await edit(page, 'Height', '70');
  await expect(field(page, 'Width')).toHaveValue('300');
  await page.getByRole('button', { name: 'Fit the name', exact: true }).click();
  await page.getByRole('button', { name: 'Match the letters', exact: true }).click();
  await ready(page);
  await expect(field(page, 'Width')).toHaveValue(fitted);
  await expect(field(page, 'Height')).toHaveValue(matched);
  await expect(page.getByRole('button', { name: 'Fit the name', exact: true })).toHaveCount(0);
});
test('More settings: a sunk plate with its clearance, and block letters with a flat front', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Plaque', exact: true }).check();
  await more(page).locator('summary').click();
  const sink = page.getByRole('checkbox', { name: /Sink the plate into the box/ });
  await expect(sink).toBeChecked();
  await expect(field(page, 'Pocket clearance')).toHaveValue('0.15');
  await sink.uncheck();
  await expect(field(page, 'Pocket clearance')).toHaveCount(0);
  await page.getByRole('radio', { name: 'Block letters', exact: true }).check();
  for (const name of ['Word gap', 'Letter overlap', 'Letter depth', 'Letter lift', 'End margin']) await expect(field(page, name)).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Join letters/ })).toBeChecked();
  await expect(field(page, 'Pocket depth')).toHaveCount(0);
  await expect(field(page, 'Plate thickness')).toHaveCount(0);
  await ready(page);
});
test('None removes the front and choosing it again brings the same name back', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Plaque', exact: true }).check();
  await field(page, 'Name').fill('SAM');
  await page.getByRole('radio', { name: 'None', exact: true }).check();
  await expect(field(page, 'Name')).toHaveCount(0);
  await ready(page);
  await page.getByRole('radio', { name: 'Plaque', exact: true }).check();
  await expect(field(page, 'Name')).toHaveValue('SAM');
  await ready(page);
});
test('polygon boxes skip the Front step', async ({ page }) => {
  await openBox(page);
  await page.getByRole('radio', { name: 'Polygon' }).check();
  await ready(page);
  await expect(page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name: 'Front', exact: true })).toBeDisabled();
});
test('switching the front drops unfinished entries in fields it hides', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Plaque', exact: true }).check();
  await more(page).locator('summary').click();
  await field(page, 'Plate thickness').fill('0');
  await expect(page.getByTestId('geometry-status')).toHaveText('Invalid configuration');
  await expect(more(page).locator('summary')).toContainText('1 to fix');
  await page.getByRole('radio', { name: 'Block letters', exact: true }).check();
  await ready(page);
  await expect(page.locator('#model-settings [aria-invalid="true"]')).toHaveCount(0);
});
test('a box with block letters keeps square corners: Rounded corners is unavailable and says why', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Block letters', exact: true }).check();
  await ready(page);
  await goTo(page, 'Size');
  await expect(page.getByRole('radio', { name: 'Rounded corners' })).toBeDisabled();
  await expect(page.getByText('Block letters need square corners. Choose a plaque or no front in Front.')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Square corners' })).toBeChecked();
  await ready(page);
  // A plaque works on a rounded box, so the choice comes back.
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Plaque', exact: true }).check();
  await ready(page);
  await goTo(page, 'Size');
  await page.getByRole('radio', { name: 'Rounded corners' }).check();
  await ready(page);
});
test('the font menu is styled like the other fields', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Plaque', exact: true }).check();
  await expect(page.getByRole('combobox', { name: 'Font' })).toHaveCSS('min-height', '40px');
});
