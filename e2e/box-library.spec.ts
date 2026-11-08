import { expect, test, type Page } from '@playwright/test';
import boxFixtures from '../validation/stl/manifest.json' with { type: 'json' };
import organiserFixtures from '../validation/organiser-stl/manifest.json' with { type: 'json' };
import nameFixtures from '../validation/name-organiser-stl/manifest.json' with { type: 'json' };
import { BOX_KEYS, edit, field, goTo, OLD_KEYS, openBox, ready } from './box-helpers';

const record = (id: string, name: string, parameters: unknown, updatedAt: string) => ({ id, name, parameters, updatedAt });
const oldItems = {
  'formbox.designs.v1': JSON.stringify({ version: 1, designs: [record('shared', 'Desk box', boxFixtures[8].parameters, '2026-10-01T00:00:00.000Z')] }),
  'formbox.organisers.v1': JSON.stringify({ version: 1, designs: [record('shared', 'Parts tray', organiserFixtures[7].parameters, '2026-10-03T00:00:00.000Z')] }),
  'formbox.name-organisers.v1': JSON.stringify({ version: 1, designs: [record('n', 'Chloe', nameFixtures[0].parameters, '2026-10-02T00:00:00.000Z')] }),
  'formbox.active-generator.v1': 'name-organiser',
};
const snapshot = (page: Page) => page.evaluate((keys) => Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)])), [...OLD_KEYS]);
const library = (page: Page) => page.getByRole('dialog', { name: 'My designs.' });

test('My designs shows designs from all three old libraries, and opening one keeps its size', async ({ page }) => {
  await openBox(page, oldItems);
  await page.getByRole('button', { name: /My designs/ }).click();
  const entries = library(page).locator('.saved-design-open');
  await expect(entries).toHaveCount(3);
  await expect(entries.nth(0)).toContainText('Parts tray');
  await entries.nth(2).click();
  await ready(page);
  await expect(field(page, 'Design name')).toHaveValue('Desk box');
  await expect(field(page, 'Width')).toHaveValue(String(boxFixtures[8].parameters.width));
});
test('saving, deleting and autosaving never change the old keys', async ({ page }) => {
  await openBox(page, oldItems);
  const before = await snapshot(page);
  await page.getByRole('button', { name: 'Save design' }).click();
  await page.getByRole('button', { name: /My designs/ }).click();
  await library(page).getByRole('button', { name: 'Delete Desk box' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete design' }).click();
  await page.reload();
  await ready(page);
  expect(await snapshot(page)).toEqual(before);
  expect(await page.evaluate((key) => localStorage.getItem(key), BOX_KEYS.library)).not.toBeNull();
});
test('the last old draft opens when there is no new draft', async ({ page }) => {
  const plaque = nameFixtures.find(({ file }) => file === '07-plaque-default-box.stl')!.parameters;
  await openBox(page, { 'formbox.name-organiser-draft.v1': JSON.stringify({ version: 1, name: 'Chloe draft', parameters: plaque, id: null }), 'formbox.active-generator.v1': 'name-organiser' });
  await expect(field(page, 'Design name')).toHaveValue('Chloe draft');
  await goTo(page, 'Front');
  await expect(page.getByRole('radio', { name: 'Plaque', exact: true })).toBeChecked();
});
test('the library opens, saves and imports offline', async ({ page, context }) => {
  await openBox(page, oldItems);
  // Reloading offline needs the service worker in control of the page.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }));
  });
  await context.setOffline(true);
  await page.reload();
  await ready(page);
  await page.getByRole('button', { name: /My designs/ }).click();
  await library(page).locator('.saved-design-open').filter({ hasText: 'Parts tray' }).click();
  await ready(page);
  await page.getByRole('button', { name: 'Save design' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Design saved to your local library.' })).toBeVisible();
  await context.setOffline(false);
});
test('starting or opening a design never discards unsaved work without confirmation', async ({ page }) => {
  const discard = page.getByRole('alertdialog', { name: 'Discard unsaved changes?' });
  await openBox(page, oldItems);
  await edit(page, 'Width', '150');
  await page.getByRole('button', { name: 'New design', exact: true }).click();
  await expect(discard).toContainText('Your unsaved changes to “My box” will be discarded.');
  await discard.getByRole('button', { name: 'Keep editing', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(field(page, 'Width')).toHaveValue('150');

  // Opening a design from an old library asks first as well.
  await page.getByRole('button', { name: /My designs/ }).click();
  await library(page).locator('.saved-design-open').filter({ hasText: 'Parts tray' }).click();
  await expect(discard).toContainText('Your unsaved changes to “My box” will be discarded.');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  // Back in My designs, which closes too.
  await page.keyboard.press('Escape');
  await expect(library(page)).toHaveCount(0);
  await expect(field(page, 'Width')).toHaveValue('150');

  await page.getByRole('button', { name: 'New design', exact: true }).click();
  await discard.getByRole('button', { name: 'Discard and start new', exact: true }).click();
  await ready(page);
  await expect(field(page, 'Width')).toHaveValue('180');
  await expect(field(page, 'Design name')).toHaveValue('Untitled box');

  // Defaults hold nothing to lose, so a new design starts straight away.
  await page.getByRole('button', { name: 'New design', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);

  // Unfinished entries count as unsaved work too.
  await field(page, 'Width').fill('');
  await page.getByRole('button', { name: 'New design', exact: true }).click();
  await expect(discard).toContainText('will be discarded.');
  await discard.getByRole('button', { name: 'Keep editing', exact: true }).click();
  await expect(field(page, 'Width')).toHaveValue('');
});
