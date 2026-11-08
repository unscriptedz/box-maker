import { expect, test } from '@playwright/test';
import { edit, field, goTo, openBox, ready } from './box-helpers';

test('Copy link opens the same design in a fresh browser after review', async ({ page, context, browser }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openBox(page);
  await edit(page, 'Width', '123.4');
  await goTo(page, 'Download');
  await page.getByRole('button', { name: 'Copy link', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Link copied.' })).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  // A fresh context has empty storage, so only the link can supply the width.
  const fresh = await browser.newContext();
  try {
    const other = await fresh.newPage();
    await other.goto(link);
    const review = other.getByRole('dialog', { name: 'Review imported design' });
    await expect(review).toBeVisible();
    await review.getByRole('button', { name: 'Import design' }).click();
    await ready(other);
    await expect(field(other, 'Width')).toHaveValue('123.4');
    expect(new URL(other.url()).hash).toBe('');
  } finally { await fresh.close(); }
});
test('a damaged link reports the problem and keeps the current design', async ({ page, context }) => {
  await openBox(page);
  // A fresh page: changing only the hash of an open page does not reload the app.
  const other = await context.newPage();
  await other.goto('/?box#design=not-a-design');
  await expect(other.getByRole('status').filter({ hasText: 'Link not opened.' })).toBeVisible();
  await expect(field(other, 'Width')).toHaveValue('180');
  expect(new URL(other.url()).hash).toBe('');
});
