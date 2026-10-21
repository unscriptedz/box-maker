import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { DEFAULT_PARAMETERS } from '../src/generators/storage-box/parameters';

const stlButton = (page: Page) => page.getByRole('button', { name: 'Export STL', exact: true });
const resetButton = (page: Page) => page.getByRole('button', { name: 'Reset to Defaults', exact: true });
const numberInput = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });

async function open(page: Page) {
  await page.goto('/');
  await expect(stlButton(page)).toBeEnabled();
}

async function download(page: Page, name: string) {
  const button = page.getByRole('button', { name, exact: true });
  await expect(button).toBeEnabled();
  const pending = page.waitForEvent('download');
  await button.click();
  return readFile((await (await pending).path())!);
}

test('reset cancellation keeps unfinished inputs, validation, focus and the saved library', async ({ page }) => {
  await open(page);
  await numberInput(page, 'Width').fill('123.456789');
  await expect(stlButton(page)).toBeEnabled();
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  const library = await page.evaluate(() => localStorage.getItem('formbox.designs.v1'));
  await numberInput(page, 'Width').fill('1e');
  await page.getByRole('button', { name: /^Dimensions/ }).click();
  for (const method of ['Cancel', 'Escape', 'backdrop']) {
    await resetButton(page).click();
    const dialog = page.getByRole('dialog', { name: 'Reset to Defaults', exact: true });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Close reset confirmation' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.getByRole('button', { name: 'Reset to Defaults', exact: true })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Close reset confirmation' })).toBeFocused();
    if (method === 'Cancel') await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    else if (method === 'Escape') await page.keyboard.press('Escape');
    else await page.locator('.modal-backdrop').click({ position: { x: 2, y: 2 } });
    await expect(dialog).toHaveCount(0);
    await expect(resetButton(page)).toBeFocused();
    await expect(stlButton(page)).toBeDisabled();
    await expect(page.getByRole('button', { name: /^Dimensions/ })).toContainText('1 issue');
    expect(await page.evaluate(() => localStorage.getItem('formbox.designs.v1'))).toBe(library);
  }
  await page.getByRole('button', { name: /^Dimensions/ }).click();
  await expect(numberInput(page, 'Width')).toHaveValue('1e');
});

test('confirmed defaults restore every parameter and identical STL without changing saved designs', async ({ page }) => {
  await open(page);
  const defaultStl = await download(page, 'Export STL');
  await numberInput(page, 'Design name').fill('Keep my original');
  await page.getByRole('button', { name: 'Rounded', exact: true }).click();
  await numberInput(page, 'Corner radius').fill('15.123');
  await page.getByRole('button', { name: 'Polygon', exact: true }).click();
  await numberInput(page, 'Number of sides').fill('8');
  for (const [label, value] of [['Width', '140.123456'], ['Depth', '100.5'], ['Height', '60.25'], ['Wall thickness', '3.125'], ['Floor thickness', '4.5']]) await numberInput(page, label).fill(value);
  await page.getByRole('tab', { name: 'Personalize' }).click();
  await numberInput(page, 'Floor label').fill('BOX');
  await page.getByRole('button', { name: /Engraved/ }).click();
  await numberInput(page, 'Text size').fill('12.125');
  await numberInput(page, 'Engrave depth').fill('1.125');
  await expect(stlButton(page)).toBeEnabled();
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  const originalLibrary = await page.evaluate(() => localStorage.getItem('formbox.designs.v1'));
  await numberInput(page, 'Text size').fill('');
  await page.getByRole('button', { name: /^Floor label/ }).click();
  await resetButton(page).click();
  const dialog = page.getByRole('dialog');
  await page.screenshot({ path: 'test-results/studio-reset.png', fullPage: true });
  await dialog.getByRole('button', { name: 'Reset to Defaults', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(stlButton(page)).toBeEnabled();
  await expect(page.getByRole('tab', { name: 'Box settings' })).toHaveAttribute('aria-selected', 'true');
  await expect(numberInput(page, 'Width')).toHaveValue('120');
  await expect(page.getByRole('button', { name: 'Rectangle', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(numberInput(page, 'Design name')).toHaveValue('Keep my original');
  const json = JSON.parse((await download(page, 'Export design JSON')).toString());
  expect(json).toMatchObject({ version: 1, units: 'mm', design: { name: 'Keep my original', parameters: DEFAULT_PARAMETERS } });
  expect(json.design.parameters).toEqual(DEFAULT_PARAMETERS);
  expect(await download(page, 'Export STL')).toEqual(defaultStl);
  expect(await page.evaluate(() => localStorage.getItem('formbox.designs.v1'))).toBe(originalLibrary);
  await expect(page.getByText('Saved on this device')).toBeVisible();
  await page.reload();
  await expect(stlButton(page)).toBeEnabled();
  expect(JSON.parse((await download(page, 'Export design JSON')).toString()).design.parameters).toEqual(DEFAULT_PARAMETERS);
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  const library = await page.evaluate(() => JSON.parse(localStorage.getItem('formbox.designs.v1')!).designs);
  expect(library).toHaveLength(2);
  expect(library.find((design: { id: string }) => design.id === JSON.parse(originalLibrary!).designs[0].id)).toEqual(JSON.parse(originalLibrary!).designs[0]);
});

test('reset regenerates even unchanged defaults and blocks stale exports until the worker finishes', async ({ page }) => {
  await page.addInitScript(() => {
    const original = Worker.prototype.postMessage;
    const probe = { hold: false, pending: [] as (() => void)[] };
    Object.assign(window, { resetWorkerProbe: probe });
    Worker.prototype.postMessage = function (...args: Parameters<Worker['postMessage']>) {
      const send = () => Reflect.apply(original, this, args);
      if (probe.hold) probe.pending.push(send); else send();
    };
  });
  await open(page);
  await page.evaluate(() => { (window as unknown as { resetWorkerProbe: { hold: boolean } }).resetWorkerProbe.hold = true; });
  await resetButton(page).click();
  await expect(stlButton(page)).toBeDisabled();
  await expect(page.locator('#export-message')).toContainText(/confirm or cancel/i);
  await page.getByRole('dialog').getByRole('button', { name: 'Reset to Defaults', exact: true }).click();
  await expect(stlButton(page)).toBeDisabled();
  await expect(page.getByRole('region', { name: 'Export', exact: true })).toHaveAttribute('data-phase', 'generating');
  await expect(page.getByRole('button', { name: 'Export design JSON', exact: true })).toBeDisabled();
  await expect.poll(() => page.evaluate(() => (window as unknown as { resetWorkerProbe: { pending: unknown[] } }).resetWorkerProbe.pending.length)).toBe(1);
  await page.evaluate(() => {
    const probe = (window as unknown as { resetWorkerProbe: { hold: boolean; pending: (() => void)[] } }).resetWorkerProbe;
    probe.hold = false;
    probe.pending.splice(0).forEach((send) => send());
  });
  await expect(stlButton(page)).toBeEnabled();
});

test('resetting an imported design keeps the original editable file intact', async ({ page }) => {
  await open(page);
  const contents = JSON.stringify({ format: 'formbox-design', version: 1, units: 'mm', design: { name: 'Imported original', parameters: { ...DEFAULT_PARAMETERS, width: 155.125, label: 'ORIGINAL' } } });
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import design', exact: true }).click();
  await (await chooser).setFiles({ name: 'original.formbox.json', mimeType: 'application/json', buffer: Buffer.from(contents) });
  await page.getByRole('dialog').getByRole('button', { name: 'Import design', exact: true }).click();
  await expect(stlButton(page)).toBeEnabled();
  expect(JSON.parse((await download(page, 'Export design JSON')).toString())).toEqual(JSON.parse(contents));
  await resetButton(page).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Reset to Defaults', exact: true }).click();
  await expect(stlButton(page)).toBeEnabled();
  expect(JSON.parse((await download(page, 'Export design JSON')).toString()).design.parameters).toEqual(DEFAULT_PARAMETERS);
  // Re-importing the same bytes must still restore the original parameters.
  const again = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import design', exact: true }).click();
  await (await again).setFiles({ name: 'original.formbox.json', mimeType: 'application/json', buffer: Buffer.from(contents) });
  await page.getByRole('dialog').getByRole('button', { name: 'Import design', exact: true }).click();
  await expect(stlButton(page)).toBeEnabled();
  expect(JSON.parse((await download(page, 'Export design JSON')).toString())).toEqual(JSON.parse(contents));
  expect(await page.evaluate(() => localStorage.getItem('formbox.designs.v1'))).toBeNull();
});

test('every decimal control retains sub-step precision across slider keys, nudges and JSON export', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Rounded', exact: true }).click();
  const settings = [
    ['Corner radius', 'cornerRadius', '12.123456'], ['Width', 'width', '130.123456'],
    ['Depth', 'depth', '95.123456'], ['Height', 'height', '55.123456'],
    ['Wall thickness', 'wallThickness', '2.456789'], ['Floor thickness', 'floorThickness', '3.456789'],
  ];
  const textSettings = [['Text size', 'labelSize', '10.123456'], ['Engrave depth', 'labelDepth', '0.876543']];
  const checkControl = async ([label, , value]: string[]) => {
    const input = numberInput(page, label);
    const slider = page.getByRole('slider', { name: `${label} slider`, exact: true });
    await input.fill(value);
    await expect(slider).toHaveValue(value);
    await slider.press('ArrowRight');
    await slider.press('ArrowLeft');
    await expect(input).toHaveValue(value);
    await page.getByRole('button', { name: `Increase ${label}`, exact: true }).click();
    await page.getByRole('button', { name: `Decrease ${label}`, exact: true }).click();
    await expect(input).toHaveValue(value);
    await expect(slider).toHaveValue(value);
  };
  for (const setting of settings) await checkControl(setting);
  await page.getByRole('tab', { name: 'Personalize' }).click();
  await numberInput(page, 'Floor label').fill('BOX');
  await page.getByRole('button', { name: /Engraved/ }).click();
  for (const setting of textSettings) await checkControl(setting);
  const before = await download(page, 'Export STL');
  const json = JSON.parse((await download(page, 'Export design JSON')).toString());
  for (const [, field, value] of [...settings, ...textSettings]) expect(json.design.parameters[field]).toBe(Number(value));
  await page.getByRole('button', { name: /^Floor label/ }).click();
  await page.getByRole('button', { name: /^Floor label/ }).click();
  await expect(numberInput(page, 'Text size')).toHaveValue('10.123456');
  expect(await download(page, 'Export STL')).toEqual(before);
});

// Measure the rendered model rather than exposing camera internals in the app.
// The warm CAD material is distinct from the navy background and grey grid.
async function renderedModel(page: Page) {
  const canvas = page.getByRole('img', { name: /Interactive 3D/ });
  const png = await canvas.screenshot({ style: '.viewport-topline, .viewport-help, .axis-key, .viewport-measurement, .fullscreen-exit { visibility: hidden !important; }' });
  return page.evaluate(async (url) => {
    const image = new Image(); image.src = url; await image.decode();
    const surface = document.createElement('canvas'); surface.width = image.width; surface.height = image.height;
    const context = surface.getContext('2d')!; context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height);
    let minX = image.width, minY = image.height, maxX = 0, maxY = 0, count = 0;
    for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
      const i = (y * image.width + x) * 4;
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if (r > 100 && r > g + 8 && r > b + 20 && g > b + 3) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); count++; }
    }
    return { minX, minY, maxX, maxY, count, width: image.width, height: image.height, occupancy: Math.max((maxX - minX) / image.width, (maxY - minY) / image.height), centerX: (minX + maxX) / 2, centerY: (minY + maxY) / 2 };
  }, `data:image/png;base64,${png.toString('base64')}`);
}

for (const [width, height] of [[390, 844], [1440, 900], [3440, 1440]]) {
  test(`Fit Model frames different proportions without clipping at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    for (const dimensions of [[120, 90, 50], [500, 10, 5], [10, 10, 500]]) {
      for (const [index, label] of ['Width', 'Depth', 'Height'].entries()) await numberInput(page, label).fill(String(dimensions[index]));
      await expect(stlButton(page)).toBeEnabled();
      await page.getByRole('button', { name: 'Fit Model', exact: true }).click();
      const model = await renderedModel(page);
      expect(model.count).toBeGreaterThan(150);
      expect(model.occupancy).toBeGreaterThan(.6);
      expect(model.minX).toBeGreaterThan(5); expect(model.minY).toBeGreaterThan(5);
      expect(model.maxX).toBeLessThan(model.width - 5); expect(model.maxY).toBeLessThan(model.height - 5);
    }
  });
}

test('small edits preserve a panned view and camera actions never change precise STL geometry', async ({ page }) => {
  await open(page);
  await numberInput(page, 'Width').fill('123.456789');
  const originalStl = await download(page, 'Export STL');
  const canvas = page.getByRole('img', { name: /Interactive 3D/ });
  await canvas.focus();
  for (let i = 0; i < 8; i++) await canvas.press('ArrowRight');
  // Wait for OrbitControls damping to settle, rather than comparing moving frames.
  await expect.poll(async () => {
    const a = await renderedModel(page), b = await renderedModel(page);
    return Math.abs(a.centerX - b.centerX);
  }).toBeLessThan(1);
  const panned = await renderedModel(page);
  await numberInput(page, 'Width').fill('123.556789');
  await expect(stlButton(page)).toBeEnabled();
  const edited = await renderedModel(page);
  expect(Math.abs(edited.centerX - panned.centerX)).toBeLessThan(3);
  expect(Math.abs(edited.centerY - panned.centerY)).toBeLessThan(3);
  await numberInput(page, 'Width').fill('123.456789');
  await expect(stlButton(page)).toBeEnabled();
  for (let i = 0; i < 10; i++) await canvas.press('-');
  const zoomed = await renderedModel(page);
  await page.getByRole('button', { name: 'Fit Model', exact: true }).click();
  const fitted = await renderedModel(page);
  expect(fitted.occupancy).toBeGreaterThan(zoomed.occupancy * 1.5);
  await page.getByRole('button', { name: 'Reset view', exact: true }).click();
  expect(await download(page, 'Export STL')).toEqual(originalStl);
  await page.getByRole('button', { name: 'Fullscreen preview', exact: true }).click();
  await expect(page.locator('.viewport')).toHaveJSProperty('clientWidth', 1280);
  const full = await renderedModel(page);
  expect(full.occupancy).toBeGreaterThan(.6);
  expect(full.minX).toBeGreaterThan(5); expect(full.minY).toBeGreaterThan(5);
  await page.getByRole('button', { name: 'Exit fullscreen', exact: true }).click();
  expect(await download(page, 'Export STL')).toEqual(originalStl);
});
