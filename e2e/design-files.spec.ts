import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { DEFAULT_PARAMETERS, type BoxParameters } from '../src/types';

function fileText(parameters: Partial<BoxParameters> = {}, name = 'Imported box') {
  return JSON.stringify({ format: 'formbox-design', version: 1, units: 'mm', design: { name, parameters: { ...DEFAULT_PARAMETERS, ...parameters } } });
}

async function importText(page: Page, contents: string) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import design', exact: true }).click();
  await (await chooser).setFiles({ name: 'box.formbox.json', mimeType: 'application/json', buffer: Buffer.from(contents) });
}

async function download(page: Page, button: string): Promise<Buffer> {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: button, exact: true }).click();
  const result = await pending;
  const file = await result.path();
  if (!file) throw new Error('Download was not saved');
  return readFile(file);
}

test('editable JSON restores parameters and identical STL offline without overwriting a saved design', async ({ page, context }) => {
  await page.goto('/');
  const stl = page.getByRole('button', { name: /Export STL/ });
  await expect(stl).toBeEnabled();
  await page.getByRole('textbox', { name: 'Design name' }).fill('Portable storage');
  await page.getByRole('button', { name: 'Rounded', exact: true }).click();
  await page.getByRole('textbox', { name: 'Width', exact: true }).fill('123.45');
  await page.getByRole('tab', { name: 'Personalize' }).click();
  await page.getByRole('textbox', { name: 'Floor label', exact: true }).fill('B8O');
  await page.getByRole('button', { name: /Engraved/ }).click();
  await expect(stl).toBeEnabled();
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  const originalLibrary = await page.evaluate(() => localStorage.getItem('formbox.designs.v1'));
  const stlPending = page.waitForEvent('download');
  await stl.click();
  const originalStlPath = await (await stlPending).path();
  if (!originalStlPath) throw new Error('Missing initial STL');
  const originalStl = await readFile(originalStlPath);
  const jsonBytes = await download(page, 'Export design JSON');
  const json = JSON.parse(jsonBytes.toString('utf8'));
  expect(json).toMatchObject({ format: 'formbox-design', version: 1, units: 'mm', design: { name: 'Portable storage', parameters: { outline: 'rounded', width: 123.45, label: 'B8O', labelMode: 'engraved' } } });
  expect(json.design).not.toHaveProperty('id');
  await page.getByRole('textbox', { name: 'Design name' }).fill('Current draft');
  await page.getByRole('textbox', { name: 'Floor label', exact: true }).fill('CHANGED');
  await expect(stl).toBeEnabled();
  await expect(page.getByText('Saved on this device')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }));
  });
  await context.setOffline(true);
  const currentDraft = await page.evaluate(() => localStorage.getItem('formbox.draft.v1'));
  await importText(page, jsonBytes.toString('utf8'));
  const review = page.getByRole('dialog');
  await expect(review).toContainText('Portable storage');
  await review.getByRole('button', { name: 'Cancel import', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Design name' })).toHaveValue('Current draft');
  await expect(page.getByRole('textbox', { name: 'Floor label', exact: true })).toHaveValue('CHANGED');
  expect(await page.evaluate(() => localStorage.getItem('formbox.draft.v1'))).toBe(currentDraft);
  await importText(page, jsonBytes.toString('utf8'));
  await review.getByRole('button', { name: 'Import design', exact: true }).click();
  await expect(stl).toBeEnabled();
  await expect(page.getByRole('textbox', { name: 'Design name' })).toHaveValue('Portable storage');
  await page.getByRole('tab', { name: 'Personalize' }).click();
  await expect(page.getByRole('textbox', { name: 'Floor label', exact: true })).toHaveValue('B8O');
  const restoredPending = page.waitForEvent('download');
  await stl.click();
  const restoredPath = await (await restoredPending).path();
  expect(await readFile(restoredPath!)).toEqual(originalStl);
  expect(await download(page, 'Export design JSON')).toEqual(jsonBytes);
  expect(await page.evaluate(() => localStorage.getItem('formbox.designs.v1'))).toBe(originalLibrary);
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('formbox.designs.v1')!).designs.length)).toBe(2);
});

test('malformed, unsupported, oversized and invalid-geometry imports preserve editor and library', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Export STL/ })).toBeEnabled();
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  await expect(page.getByText('Saved on this device')).toBeVisible();
  const before = await page.evaluate(() => ({ library: localStorage.getItem('formbox.designs.v1'), draft: localStorage.getItem('formbox.draft.v1') }));
  const unsupported = JSON.parse(fileText());
  unsupported.version = 99;
  const invalid: [string, RegExp][] = [
    ['{bad', /invalid JSON/i],
    [JSON.stringify(unsupported), /version/i],
    [' '.repeat(65537), /64 KiB/i],
    [fileText({ wallThickness: 100 }), /wall thickness|cavity/i],
    [fileText({ label: '\uE000' }), /font/i],
  ];
  for (const [contents, message] of invalid) {
    await importText(page, contents);
    await expect(page.getByRole('button', { name: 'Import design', exact: true })).toBeEnabled();
    await expect(page.getByRole('status').filter({ hasText: 'Design not imported.' })).toContainText(message);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: 'Design name' })).toHaveValue('Everyday box');
    expect(await page.evaluate(() => ({ library: localStorage.getItem('formbox.designs.v1'), draft: localStorage.getItem('formbox.draft.v1') }))).toEqual(before);
    await expect(page.getByRole('button', { name: 'Import design', exact: true })).toBeEnabled();
  }
});

test('JSON import review can be canceled with Escape while current fields are invalid', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Export STL/ })).toBeEnabled();
  await page.getByRole('textbox', { name: 'Width', exact: true }).fill('');
  await expect(page.getByRole('button', { name: 'Export design JSON', exact: true })).toBeDisabled();
  await importText(page, fileText());
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Width', exact: true })).toHaveValue('');
  await expect(page.getByRole('button', { name: /Export STL/ })).toBeDisabled();
});
