import { expect, test } from '@playwright/test';
import { goTo, openBox, ready, edit } from './box-helpers';

test('Download lists each part with its size, bed fit and grams', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Download');
  await expect(page.getByRole('list', { name: 'Parts' }).getByRole('listitem')).toHaveCount(1);
  await expect(page.getByTestId('bed-fit-box')).toHaveText('Fits the Bambu Lab A1 / P1S / X1C bed.');
  await expect(page.getByTestId('filament-total')).toContainText(/about \d+ g/);
});
test('choosing a smaller printer warns about a box that is too big, and the choice is remembered', async ({ page }) => {
  await openBox(page);
  await edit(page, 'Width', '200');
  await goTo(page, 'Download');
  await page.getByRole('combobox', { name: 'Printer' }).selectOption('a1-mini');
  await expect(page.getByTestId('bed-fit-box')).toContainText('Too big for the Bambu Lab A1 mini bed');
  await page.reload();
  await goTo(page, 'Download');
  await expect(page.getByRole('combobox', { name: 'Printer' })).toHaveValue('a1-mini');
});
test('a plaque lists the box and plate with the filament-change note', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Plaque', exact: true }).check();
  await ready(page);
  await goTo(page, 'Download');
  await expect(page.getByRole('list', { name: 'Parts' }).getByRole('listitem')).toHaveCount(2);
  await expect(page.getByText(/change filament at 6 mm/)).toBeVisible();
});
