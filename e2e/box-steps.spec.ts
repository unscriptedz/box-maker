import { expect, test } from '@playwright/test';
import { inspectStl } from '../tests/helpers/inspect-stl';
import { BOX_STEPS } from '../src/generators/box/steps';
import { BOX_KEYS, download, edit, field, goTo, moreSettings, OLD_KEYS, openBox, ready, step } from './box-helpers';

const labels = BOX_STEPS.map(({ label }) => label);

test('the box maker moves through its steps with Back and Next', async ({ page }) => {
  await openBox(page);
  await expect(step(page, labels[0])).toHaveAttribute('aria-current', 'step');
  await expect(page.getByRole('combobox', { name: 'Design type' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeDisabled();
  for (const label of labels.slice(1)) {
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(step(page, label)).toHaveAttribute('aria-current', 'step');
  }
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled();
  for (const label of labels.slice(0, -1).reverse()) {
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(step(page, label)).toHaveAttribute('aria-current', 'step');
  }
});
test('Size shows width, depth, height and shape, with More settings closed', async ({ page }) => {
  await openBox(page);
  for (const name of ['Width', 'Depth', 'Height']) await expect(field(page, name)).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Shape' })).toBeVisible();
  await expect(moreSettings(page)).not.toHaveAttribute('open', '');
  const visible = await page.locator('#model-settings [data-setting]:visible').count();
  expect(visible).toBeGreaterThanOrEqual(3);
  expect(visible).toBeLessThanOrEqual(5);
  await expect(field(page, 'Wall thickness')).toBeHidden();
  // Every setting explains itself, including those under More settings.
  await moreSettings(page).locator('summary').click();
  await expect(field(page, 'Wall thickness')).toBeVisible();
  expect(await page.locator('#model-settings .precision-control:visible').count()).toBeGreaterThan(4);
  await expect(page.locator('#model-settings .precision-control:visible:not(:has(.info-tip))')).toHaveCount(0);
});
test('a typed size rebuilds the box and Download exports one STL of that size', async ({ page }) => {
  await openBox(page);
  await edit(page, 'Width', '150.5');
  await goTo(page, 'Download');
  const file = await download(page, 'Export STL');
  expect(file.name).toBe('My box.stl');
  const info = inspectStl(file.bytes);
  expect(info.size[0]).toBeCloseTo(150.5, 3);
});
test('rounded corners show a corner radius and polygons show a side count', async ({ page }) => {
  await openBox(page);
  await page.getByRole('radio', { name: 'Rounded corners' }).check();
  await expect(field(page, 'Corner radius')).toBeVisible();
  await ready(page);
  await goTo(page, 'Download');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
  const rounded = inspectStl((await download(page, 'Export STL')).bytes);
  [180, 120, 35].forEach((size, axis) => expect(rounded.size[axis]).toBeCloseTo(size, 3));

  await goTo(page, 'Size');
  await page.getByRole('radio', { name: 'Polygon' }).check();
  await expect(field(page, 'Number of sides')).toBeVisible();
  await expect(field(page, 'Corner radius')).toHaveCount(0);
  await ready(page);
  await goTo(page, 'Download');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
  const polygon = inspectStl((await download(page, 'Export STL')).bytes);
  [180, 120, 35].forEach((size, axis) => expect(polygon.size[axis]).toBeCloseTo(size, 3));
  expect(polygon.triangles).not.toBe(rounded.triangles);
  expect(polygon.volume).not.toBeCloseTo(rounded.volume, 0);

  // The side count changes the exported solid.
  await goTo(page, 'Size');
  await edit(page, 'Number of sides', '8');
  await goTo(page, 'Download');
  const octagon = inspectStl((await download(page, 'Export STL')).bytes);
  expect(octagon.triangles).not.toBe(polygon.triangles);
});
test('there is no Design type selector', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await expect(page.getByRole('combobox')).toHaveCount(0);
});
test('invalid entries are flagged and block export until fixed, and hidden fields drop theirs', async ({ page }) => {
  await openBox(page);
  await field(page, 'Width').fill('5000');
  await expect(field(page, 'Width')).toHaveAttribute('aria-invalid', 'true');
  await goTo(page, 'Download');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeDisabled();
  await expect(page.getByTestId('geometry-status')).toHaveText('Invalid configuration');
  await goTo(page, 'Size');
  // The unfinished entry was kept while the Size step was hidden.
  await expect(field(page, 'Width')).toHaveValue('5000');
  await edit(page, 'Width', '160');

  const more = moreSettings(page);
  await more.locator('summary').click();
  await field(page, 'Wall thickness').fill('0');
  await more.locator('summary').click();
  await expect(more.locator('summary')).toHaveText('More settings · 1 to fix');
  await expect(page.getByTestId('geometry-status')).toHaveText('Invalid configuration');
  await more.locator('summary').click();
  await edit(page, 'Wall thickness', '2');
  await expect(more.locator('summary')).toHaveText('More settings');

  await page.getByRole('radio', { name: 'Rounded corners' }).check();
  await field(page, 'Corner radius').fill('-1');
  await expect(page.getByTestId('geometry-status')).toHaveText('Invalid configuration');
  await page.getByRole('radio', { name: 'Square corners' }).check();
  await ready(page);
  await expect(page.locator('#model-settings [aria-invalid="true"]')).toHaveCount(0);
});
test('the floor label is disabled, with the reason, while the box has walls', async ({ page }) => {
  await openBox(page);
  await moreSettings(page).locator('summary').click();
  await expect(field(page, 'Floor label')).toBeDisabled();
  await expect(page.locator('#model-settings')).toContainText('A floor label needs a box with one space.');
});
test('different wall heights disable the floor label and set each wall', async ({ page }) => {
  await openBox(page);
  await expect(page.getByText('Saved on this device')).toBeVisible();
  // The default box with its walls removed: one open space.
  await page.evaluate((key) => {
    const draft = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...draft, parameters: { ...draft.parameters, spaces: { kind: 'space' } } }));
  }, BOX_KEYS.draft);
  await page.reload();
  await ready(page);
  await moreSettings(page).locator('summary').click();
  await expect(field(page, 'Floor label')).toBeEnabled();
  await page.getByRole('checkbox', { name: /Different wall heights/ }).check();
  await expect(field(page, 'Floor label')).toBeDisabled();
  await expect(page.locator('#model-settings')).toContainText('A floor label cannot be combined with different wall heights.');
  await edit(page, 'Front height', '20');
  await expect(field(page, 'Height')).toHaveValue('35');
  await goTo(page, 'Download');
  const tray = inspectStl((await download(page, 'Export STL')).bytes);
  [180, 120, 35].forEach((size, axis) => expect(tray.size[axis]).toBeCloseTo(size, 3));
  await goTo(page, 'Size');
  await page.getByRole('checkbox', { name: /Different wall heights/ }).uncheck();
  await expect(field(page, 'Front height')).toHaveCount(0);
  await expect(field(page, 'Floor label')).toBeEnabled();
});
test('the box studio never writes the old keys, including the design type choice', async ({ page }) => {
  await openBox(page, { 'formbox.active-generator.v1': 'storage-organiser' });
  await edit(page, 'Height', '40');
  await expect(page.getByText('Saved on this device')).toBeVisible();
  const stored = await page.evaluate((keys) => keys.map((key) => localStorage.getItem(key)), [...OLD_KEYS]);
  expect(Object.fromEntries(OLD_KEYS.map((key, i) => [key, stored[i]]))).toEqual(Object.fromEntries(OLD_KEYS.map((key) => [key, key === 'formbox.active-generator.v1' ? 'storage-organiser' : null])));
  expect(await page.evaluate((key) => localStorage.getItem(key), BOX_KEYS.draft)).toContain('"height":40');
});
test('New design starts a new box straight away, back on the first step', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Download');
  await page.getByRole('button', { name: 'New design', exact: true }).click();
  await expect(page.getByRole('dialog', { name: /New design/ })).toHaveCount(0);
  await expect(step(page, labels[0])).toHaveAttribute('aria-current', 'step');
  await expect(page.getByRole('textbox', { name: 'Design name' })).toHaveValue('Untitled box');
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeVisible();
});
test('only the Size step offers dragging the box, and the plan step shows no 3D tools', async ({ page }) => {
  await openBox(page);
  const help = page.locator('.viewport-help .gesture-desktop');
  await expect(help).toContainText('Drag a box edge to resize');
  await expect(page.getByRole('group', { name: '3D view navigation' })).toBeVisible();
  for (const name of ['Front', 'Download']) {
    await goTo(page, name);
    await expect(help).toContainText('Drag to orbit');
    await expect(help).not.toContainText('Drag a box edge');
    await expect(page.getByRole('group', { name: '3D view navigation' })).toHaveCount(0);
    await expect(page.locator('.preview-title')).toHaveText('3D workspace');
  }
  await goTo(page, 'Compartments');
  await expect(page.locator('.preview-title')).toHaveText('Top-down plan');
  for (const tool of ['Fit Model', 'Reset view', 'Toggle floor grid', 'Fullscreen preview']) await expect(page.getByRole('button', { name: tool, exact: true })).toHaveCount(0);
  await expect(page.getByTestId('geometry-status')).toHaveText('Geometry ready');
  await goTo(page, 'Size');
  await expect(page.getByRole('button', { name: 'Fit Model', exact: true })).toBeVisible();
});
