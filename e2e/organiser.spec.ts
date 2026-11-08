import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { DEFAULT_ORGANISER } from '../src/generators/storage-organiser/parameters';
import { inspectStl } from '../tests/helpers/inspect-stl';

const input = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const stl = (page: Page) => page.getByRole('button', { name: 'Export STL', exact: true });
async function open(page: Page) {
  // Preserve the first milestone's literal fixed-height draft as a compatibility scenario.
  await page.addInitScript((parameters) => {
    try { if (!localStorage.getItem('formbox.organiser-draft.v1')) localStorage.setItem('formbox.organiser-draft.v1', JSON.stringify({ version: 1, name: 'Everyday organiser', parameters })); } catch { /* Storage failure scenarios still use fresh defaults. */ }
  }, DEFAULT_ORGANISER);
  await page.goto('/');
  await expect(stl(page)).toBeEnabled();
  await page.getByRole('combobox', { name: 'Design type' }).selectOption('storage-organiser');
  await expect(stl(page)).toBeEnabled();
  await expect(page.getByRole('heading', { name: 'Top-down layout' })).toBeVisible();
}
async function edit(page: Page, label: string, value: string) {
  await input(page, label).fill(value);
  await input(page, label).press('Enter');
}
async function download(page: Page, name = 'Export STL') {
  await expect(page.locator('#export-message')).toHaveText('Current CAD geometry is available for export.');
  await expect(stl(page)).toBeEnabled();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name, exact: true }).click();
  return readFile((await (await pending).path())!);
}
async function importJson(page: Page, contents: string) {
  const pending = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import design', exact: true }).click();
  await (await pending).setFiles({ name: 'organiser.formbox.json', mimeType: 'application/json', buffer: Buffer.from(contents) });
}

test('organiser 1 × 1, 2 × 2 and 3 × 4 layouts export equal clear spaces as connected STL', async ({ page }) => {
  await open(page);
  for (const [rows, columns] of [[1, 1], [2, 2], [3, 4]]) {
    await edit(page, 'Rows', String(rows));
    await edit(page, 'Columns', String(columns));
    await expect(stl(page)).toBeEnabled();
    await expect(page.locator('[data-compartment]')).toHaveCount(rows * columns);
    const l = 180 - 4.8, w = 120 - 4.8, t = 1.8;
    const clearL = (l - (columns - 1) * t) / columns, clearW = (w - (rows - 1) * t) / rows;
    const format = (value: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }).format(value);
    await expect(page.getByTestId('compartment-clearance')).toHaveText(`${format(clearL)} × ${format(clearW)} mm`);
    const metrics = inspectStl(await download(page));
    expect(metrics.size).toEqual([180, 120, 35]);
    const expected = 180 * 120 * 35 - l * w * 32.6 + ((columns - 1) * t * w + (rows - 1) * t * l - (rows - 1) * (columns - 1) * t * t) * 25;
    expect(metrics.volume).toBeCloseTo(expected, 0);
    if (rows === 1) await expect(page.getByText('An open tray: no internal dividers.', { exact: false })).toBeVisible();
  }
});

test('physical divider height changes the solid without changing the layout', async ({ page }) => {
  await open(page);
  const layoutGeometry = () => page.locator('.organiser-plan').evaluate((svg) => Array.from(svg.querySelectorAll('[data-compartment], line')).map((element) => Object.fromEntries(Array.from(element.attributes).map(({ name, value }) => [name, value]))));
  const layout = await layoutGeometry();
  let previousVolume = 0;
  for (const height of ['0.6', '12.3456789', '32.6']) {
    await edit(page, 'Divider height', height);
    const metrics = inspectStl(await download(page));
    expect(metrics.size).toEqual([180, 120, 35]);
    expect(metrics.volume).toBeGreaterThan(previousVolume);
    previousVolume = metrics.volume;
    expect(await layoutGeometry()).toEqual(layout);
  }
});

test('precision entry, slider gestures and Undo/Redo preserve exact values', async ({ page }) => {
  await open(page);
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  const redo = page.getByRole('button', { name: 'Redo', exact: true });
  await expect(undo).toBeDisabled();
  await input(page, 'Length').fill('');
  await input(page, 'Length').pressSequentially('183.456789');
  await input(page, 'Length').press('Enter');
  await expect(stl(page)).toBeEnabled();
  await undo.click();
  await expect(input(page, 'Length')).toHaveValue('180');
  await expect(undo).toBeDisabled();
  await redo.click();
  await expect(input(page, 'Length')).toHaveValue('183.456789');
  const slider = page.getByRole('slider', { name: 'Length slider', exact: true });
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  if (!box) throw new Error('Missing length slider');
  await page.mouse.move(box.x + box.width * .4, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .55, box.y + box.height / 2, { steps: 15 });
  await page.mouse.up();
  const dragged = await input(page, 'Length').inputValue();
  expect(dragged).not.toBe('183.456789');
  await undo.click();
  await expect(input(page, 'Length')).toHaveValue('183.456789');
  await redo.click();
  await expect(input(page, 'Length')).toHaveValue(dragged);
  await page.locator('#design-preview').focus();
  await page.keyboard.press('Control+z');
  await expect(input(page, 'Length')).toHaveValue('183.456789');
  await page.keyboard.press('Control+Shift+z');
  await expect(input(page, 'Length')).toHaveValue(dragged);
  await edit(page, 'Rows', '3');
  await expect(redo).toBeDisabled();
  const json = JSON.parse((await download(page, 'Export design JSON')).toString());
  expect(json.design.parameters.length).toBe(Number(dragged));
  expect(json.design.parameters.layout.rows).toBe(3);
});

test('organiser JSON round-trips offline, reviews safely and keeps saved identities separate', async ({ page, context }) => {
  await open(page);
  await edit(page, 'Length', '183.456789');
  await edit(page, 'Rows', '3');
  await edit(page, 'Columns', '4');
  await edit(page, 'Divider height', '12.3456789');
  await input(page, 'Design name').fill('Small parts');
  await expect(stl(page)).toBeEnabled();
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  const library = await page.evaluate(() => localStorage.getItem('formbox.organisers.v1'));
  const originalStl = await download(page);
  const jsonBytes = await download(page, 'Export design JSON');
  expect(JSON.parse(jsonBytes.toString())).toMatchObject({ format: 'formbox-organiser', version: 1, units: 'mm' });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }));
  });
  await context.setOffline(true);
  await page.reload();
  await expect(stl(page)).toBeEnabled();
  await expect(page.getByRole('combobox', { name: 'Design type' })).toHaveValue('storage-organiser');
  expect(await download(page)).toEqual(originalStl);
  await edit(page, 'Rows', '1');
  await expect(stl(page)).toBeEnabled();
  await importJson(page, jsonBytes.toString());
  await expect(page.getByRole('dialog')).toContainText('3 rows × 4 columns');
  await page.getByRole('button', { name: 'Cancel import', exact: true }).click();
  await expect(input(page, 'Rows')).toHaveValue('1');
  await importJson(page, jsonBytes.toString());
  await page.getByRole('dialog').getByRole('button', { name: 'Import design', exact: true }).click();
  await expect(stl(page)).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
  expect(await download(page)).toEqual(originalStl);
  expect(await download(page, 'Export design JSON')).toEqual(jsonBytes);
  expect(await page.evaluate(() => localStorage.getItem('formbox.organisers.v1'))).toBe(library);
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('formbox.organisers.v1')!).designs.length)).toBe(2);
  await page.getByRole('button', { name: /My designs/ }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Small parts/ })).toHaveCount(2);
  await page.getByRole('dialog').getByRole('button', { name: /^Small parts/ }).first().click();
  await expect(input(page, 'Rows')).toHaveValue('3');
});

test('box designs and exports survive organiser switching, including the draft autosave delay', async ({ page }) => {
  await page.goto('/');
  await expect(stl(page)).toBeEnabled();
  await edit(page, 'Width', '140.123456');
  const boxStl = await download(page);
  const boxJson = await download(page, 'Export design JSON');
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  const boxLibrary = await page.evaluate(() => localStorage.getItem('formbox.designs.v1'));
  await page.getByRole('combobox', { name: 'Design type' }).selectOption('storage-organiser');
  await expect(stl(page)).toBeEnabled();
  await edit(page, 'Columns', '4');
  await expect(stl(page)).toBeEnabled();
  await page.getByRole('combobox', { name: 'Design type' }).selectOption('storage-box');
  await expect(stl(page)).toBeEnabled();
  expect(await download(page)).toEqual(boxStl);
  expect(await download(page, 'Export design JSON')).toEqual(boxJson);
  expect(await page.evaluate(() => localStorage.getItem('formbox.designs.v1'))).toBe(boxLibrary);
  await page.getByRole('combobox', { name: 'Design type' }).selectOption('storage-organiser');
  await expect(input(page, 'Columns')).toHaveValue('4');
  // A box file opens in Storage Box without choosing the type first.
  await importJson(page, boxJson.toString());
  const review = page.getByRole('dialog');
  await expect(review).toContainText('Storage Box');
  await expect(review).toContainText('Formbox will switch to Storage Box to open it.');
  await review.getByRole('button', { name: 'Cancel import', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Design type' })).toHaveValue('storage-organiser');
  await expect(input(page, 'Columns')).toHaveValue('4');
  await importJson(page, boxJson.toString());
  await review.getByRole('button', { name: 'Import design', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Design type' })).toHaveValue('storage-box');
  await expect(input(page, 'Width')).toHaveValue('140.123456');
  expect(await download(page)).toEqual(boxStl);
  expect(await download(page, 'Export design JSON')).toEqual(boxJson);
  expect(await page.evaluate(() => localStorage.getItem('formbox.designs.v1'))).toBe(boxLibrary);
  await page.getByRole('combobox', { name: 'Design type' }).selectOption('storage-organiser');
  await expect(input(page, 'Columns')).toHaveValue('4');
});

test('impossible, unfinished and unsupported imported organiser dimensions cannot be exported', async ({ page }) => {
  await open(page);
  for (const [label, invalid, valid] of [['Rows', '2.5', '2'], ['Divider height', '34', '25'], ['Divider thickness', '100', '1.8'], ['Length', '', '180'], ['Wall thickness', '60', '2.4']]) {
    await edit(page, label, invalid);
    await expect(stl(page)).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Export design JSON', exact: true })).toBeDisabled();
    await expect(page.locator('.organiser-plan')).toHaveCount(0);
    await expect(page.locator('#export-message')).toBeVisible();
    await edit(page, label, valid);
    await expect(stl(page)).toBeEnabled();
  }
  for (const p of [{ ...DEFAULT_ORGANISER, floorThickness: 35 }, { ...DEFAULT_ORGANISER, layout: { ...DEFAULT_ORGANISER.layout, kind: 'custom' } }]) {
    await importJson(page, JSON.stringify({ format: 'formbox-organiser', version: 1, units: 'mm', design: { name: 'Invalid', parameters: p } }));
    await expect(page.getByRole('status')).toContainText('Design not imported');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(input(page, 'Design name')).toHaveValue('Everyday organiser');
    await expect(stl(page)).toBeEnabled();
  }
});

test('generator switching keeps session drafts when browser storage cannot be written', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Storage unavailable for test', 'QuotaExceededError'); };
  });
  await open(page);
  await edit(page, 'Length', '183.456789');
  await expect(stl(page)).toBeEnabled();
  await page.getByRole('combobox', { name: 'Design type' }).selectOption('storage-box');
  await expect(stl(page)).toBeEnabled();
  await edit(page, 'Width', '137.25');
  await expect(stl(page)).toBeEnabled();
  await page.getByRole('combobox', { name: 'Design type' }).selectOption('storage-organiser');
  await expect(input(page, 'Length')).toHaveValue('183.456789');
  await expect(stl(page)).toBeEnabled();
  const json = JSON.parse((await download(page, 'Export design JSON')).toString());
  expect(json.design.parameters.length).toBe(183.456789);
  await page.getByRole('combobox', { name: 'Design type' }).selectOption('storage-box');
  await expect(input(page, 'Width')).toHaveValue('137.25');
});

test('queued older organiser meshes cannot enable stale exports', async ({ page }) => {
  await page.addInitScript(() => {
    const original = Worker.prototype.postMessage;
    const probe = { hold: false, pending: [] as (() => void)[], delivered: 0 };
    const observed = new WeakSet<Worker>();
    Object.assign(window, { organiserProbe: probe });
    Worker.prototype.postMessage = function (...args: Parameters<Worker['postMessage']>) {
      if (!observed.has(this)) { observed.add(this); this.addEventListener('message', () => probe.delivered++); }
      const send = () => Reflect.apply(original, this, args);
      if (probe.hold) probe.pending.push(send); else send();
    };
  });
  await open(page);
  await page.evaluate(() => { (window as unknown as { organiserProbe: { hold: boolean } }).organiserProbe.hold = true; });
  await edit(page, 'Rows', '3');
  await expect.poll(() => page.evaluate(() => (window as unknown as { organiserProbe: { pending: unknown[] } }).organiserProbe.pending.length)).toBe(1);
  await edit(page, 'Columns', '4');
  await expect.poll(() => page.evaluate(() => (window as unknown as { organiserProbe: { pending: unknown[] } }).organiserProbe.pending.length)).toBe(2);
  await expect(stl(page)).toBeDisabled();
  const delivered = await page.evaluate(() => (window as unknown as { organiserProbe: { delivered: number } }).organiserProbe.delivered);
  await page.evaluate(() => { (window as unknown as { organiserProbe: { pending: (() => void)[] } }).organiserProbe.pending.shift()!(); });
  await expect(page.locator('.live-label')).toContainText('Updating geometry');
  await expect.poll(() => page.evaluate(() => (window as unknown as { organiserProbe: { delivered: number } }).organiserProbe.delivered)).toBe(delivered + 1);
  await expect(stl(page)).toBeDisabled();
  await page.evaluate(() => {
    const p = (window as unknown as { organiserProbe: { hold: boolean; pending: (() => void)[] } }).organiserProbe;
    p.hold = false; p.pending.splice(0).forEach((send) => send());
  });
  await expect(stl(page)).toBeEnabled();
  await expect(page.locator('[data-compartment]')).toHaveCount(12);
  expect(inspectStl(await download(page)).triangles).toBeGreaterThan(28);
});

test('organiser preview orbits and the layout stays readable on desktop and mobile', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1100 });
  await open(page);
  const canvas = page.getByRole('img', { name: /Interactive 3D view of the CAD storage organiser/ });
  const before = await canvas.screenshot();
  const bounds = await canvas.boundingBox();
  if (!bounds) throw new Error('Missing organiser 3D preview');
  await page.mouse.move(bounds.x + bounds.width * .5, bounds.y + bounds.height * .5);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * .65, bounds.y + bounds.height * .6, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => (await canvas.screenshot()).toString('base64')).not.toBe(before.toString('base64'));
  await page.screenshot({ path: 'test-results/organiser-desktop.png', fullPage: true });
  for (const width of [1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.getByTestId('compartment-clearance')).toBeVisible();
  }
  await page.screenshot({ path: 'test-results/organiser-mobile.png', fullPage: true });
});
