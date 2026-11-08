import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { DEFAULT_PARAMETERS } from '../src/generators/storage-box/parameters';
import { field, goTo, openBox, openMoreSettings, ready } from './box-helpers';

/** The export panel is on the Download step. */
async function openDownload(page: Page) {
  await openBox(page);
  await goTo(page, 'Download');
  return page.getByRole('region', { name: 'Export', exact: true });
}

test('the compact export panel shows real mesh data and working exports below the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const panel = await openDownload(page);
  await expect(panel.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
  await expect(panel).toHaveAttribute('data-phase', 'ready');
  await expect(panel.getByText('Geometry ready', { exact: true })).toBeVisible();
  await expect(panel.locator('.export-dimensions dd')).toHaveText('180 × 120 × 35mm');
  await expect(panel.locator('.export-metrics > div').nth(2).locator('dd')).toHaveText('1');
  await expect(panel.locator('.export-properties')).toContainText('ShapeSquare corners');
  await expect(panel.locator('.export-properties')).toContainText('Spaces6 spaces');
  await expect(panel.locator('details')).not.toHaveAttribute('open');
  await expect(panel.getByText('Review the STL in your slicer before printing.')).toBeVisible();
  // Export STL, Export design JSON and Copy link.
  await expect(panel.getByRole('button')).toHaveCount(3);
  const panelBox = await panel.boundingBox();
  const viewportBox = await page.locator('.viewport').boundingBox();
  expect(panelBox!.y).toBeGreaterThanOrEqual(viewportBox!.y + viewportBox!.height - 1);
  expect(panelBox!.height).toBeLessThan(250);
  expect(viewportBox!.height).toBeGreaterThanOrEqual(480);
  // Check computed colors so stylesheet order cannot silently reduce contrast.
  const colors = await panel.locator('.export-stl').evaluate((button) => {
    const style = getComputedStyle(button);
    return { text: style.color, background: style.backgroundColor };
  });
  const luminance = (color: string) => {
    const [r, g, b] = color.match(/[\d.]+/g)!.slice(0, 3).map((channel) => {
      const value = Number(channel) / 255;
      return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
    });
    return .2126 * r + .7152 * g + .0722 * b;
  };
  const light = luminance(colors.text), dark = luminance(colors.background);
  expect((Math.max(light, dark) + .05) / (Math.min(light, dark) + .05)).toBeGreaterThanOrEqual(4.5);

  const stlDownload = page.waitForEvent('download');
  await panel.getByRole('button', { name: 'Export STL', exact: true }).click();
  const bytes = await readFile(await (await stlDownload).path() as string);
  const triangles = bytes.readUInt32LE(80);
  expect(bytes.length).toBe(84 + 50 * triangles);
  await panel.locator('summary').click();
  await expect(panel.locator('.export-details dd').nth(1)).toHaveText(new Intl.NumberFormat().format(triangles));
  const jsonDownload = page.waitForEvent('download');
  await panel.getByRole('button', { name: 'Export design JSON', exact: true }).click();
  const json = JSON.parse(await readFile(await (await jsonDownload).path() as string, 'utf8'));
  expect(json).toMatchObject({ format: 'formbox-box', version: 2, units: 'mm', design: { parameters: { width: 180, depth: 120, height: 35 } } });
  // Details uses a native keyboard-operable disclosure; export never needs it.
  await panel.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(panel.locator('details')).not.toHaveAttribute('open');
  await goTo(page, 'Size');
  await field(page, 'Width').fill('123.45');
  await ready(page);
  await goTo(page, 'Download');
  await expect(panel.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
  await expect(panel.locator('.export-dimensions dd')).toHaveText('123.45 × 120 × 35mm');
});

test('input and geometry problems stay visible with Details closed and recover after correction', async ({ page }) => {
  const panel = await openDownload(page);
  const stl = panel.getByRole('button', { name: 'Export STL', exact: true });
  await expect(stl).toBeEnabled();
  await goTo(page, 'Size');
  await field(page, 'Width').fill('');
  await goTo(page, 'Download');
  await expect(panel).toHaveAttribute('data-phase', 'invalid');
  await expect(panel.getByText('Invalid configuration', { exact: true })).toBeVisible();
  await expect(panel.locator('#export-message')).toContainText('Size step');
  await expect(panel.locator('#export-message')).toBeVisible();
  await expect(stl).toBeDisabled();
  await expect(panel.getByRole('button', { name: 'Export design JSON', exact: true })).toBeDisabled();
  await expect(panel.locator('.export-metrics dd')).toHaveText(['—', '—', '—']);
  await expect(panel.locator('details')).not.toHaveAttribute('open');

  await goTo(page, 'Size');
  await field(page, 'Width').fill('180');
  await openMoreSettings(page);
  await field(page, 'Wall thickness').fill('60');
  await goTo(page, 'Download');
  await expect(panel).toHaveAttribute('data-phase', 'error');
  await expect(panel.locator('#export-message')).toContainText(/wall thickness|interior/i);
  await expect(panel.locator('#export-message')).toBeVisible();
  await expect(panel.locator('details')).not.toHaveAttribute('open');
  await expect(stl).toBeDisabled();
  await goTo(page, 'Size');
  await field(page, 'Wall thickness').fill('2.4');
  await goTo(page, 'Download');
  await expect(stl).toBeEnabled();
  await expect(panel).toHaveAttribute('data-phase', 'ready');
});

test('generating hides previous measurements until the current mesh arrives', async ({ page }) => {
  await page.addInitScript(() => {
    const original = Worker.prototype.postMessage;
    const probe = { hold: false, pending: [] as (() => void)[] };
    Object.assign(window, { exportWorkerProbe: probe });
    Worker.prototype.postMessage = function (...args: Parameters<Worker['postMessage']>) {
      const send = () => Reflect.apply(original, this, args);
      if (probe.hold) probe.pending.push(send); else send();
    };
  });
  const panel = await openDownload(page);
  await expect(panel.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
  await page.evaluate(() => { (window as unknown as { exportWorkerProbe: { hold: boolean } }).exportWorkerProbe.hold = true; });
  await goTo(page, 'Size');
  await field(page, 'Width').fill('150');
  await goTo(page, 'Download');
  await expect(panel).toHaveAttribute('data-phase', 'generating');
  await expect(panel.locator('.export-metrics dd')).toHaveText(['—', '—', '—']);
  await expect(panel.getByRole('button', { name: 'Export STL', exact: true })).toBeDisabled();
  await expect.poll(() => page.evaluate(() => (window as unknown as { exportWorkerProbe: { pending: unknown[] } }).exportWorkerProbe.pending.length)).toBe(1);
  await page.evaluate(() => {
    const probe = (window as unknown as { exportWorkerProbe: { hold: boolean; pending: (() => void)[] } }).exportWorkerProbe;
    probe.hold = false;
    probe.pending.splice(0).forEach((send) => send());
  });
  await expect(panel.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
  await expect(panel.locator('.export-dimensions dd')).toHaveText('150 × 120 × 35mm');
});

test('import operations and review block exports without losing the current design', async ({ page }) => {
  const panel = await openDownload(page);
  const stl = panel.getByRole('button', { name: 'Export STL', exact: true });
  await expect(stl).toBeEnabled();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import design', exact: true }).click();
  const file = await chooser;
  await expect(panel).toHaveAttribute('data-phase', 'blocked');
  await expect(panel.locator('#export-message')).toContainText('Opening and checking');
  await expect(stl).toBeDisabled();
  await file.setFiles({ name: 'incoming.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'formbox-design', version: 1, units: 'mm', design: { name: 'Incoming design', parameters: { ...DEFAULT_PARAMETERS, width: 200 } } })) });
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(panel).toHaveAttribute('data-phase', 'blocked');
  await expect(panel.locator('#export-message')).toContainText('import review');
  await expect(stl).toBeDisabled();
  await page.getByRole('button', { name: 'Cancel import', exact: true }).click();
  await expect(stl).toBeEnabled();
  await expect(panel).toHaveAttribute('data-phase', 'ready');
  await expect(panel.locator('.export-dimensions dd')).toHaveText('180 × 120 × 35mm');
  await expect(page.getByRole('textbox', { name: 'Design name' })).toHaveValue('My box');
});

test('CAD startup errors remain visible below the viewport with Details closed', async ({ page, context }) => {
  await context.route('**/*.wasm', (route) => route.abort('failed'));
  await page.goto('/');
  await goTo(page, 'Download');
  const panel = page.getByRole('region', { name: 'Export', exact: true });
  await expect(panel).toHaveAttribute('data-phase', 'error');
  await expect(panel.locator('#export-message')).toBeVisible();
  await expect(panel.locator('.export-metrics dd')).toHaveText(['—', '—', '—']);
  await expect(panel.locator('details')).not.toHaveAttribute('open');
  await expect(panel.getByRole('button', { name: 'Export STL', exact: true })).toBeDisabled();
  await expect(panel.getByRole('button', { name: 'Export design JSON', exact: true })).toBeDisabled();
});

test('mobile exports and expanded Details remain readable without horizontal scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const panel = await openDownload(page);
  await expect(panel.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
  await panel.scrollIntoViewIfNeeded();
  await panel.locator('summary').click();
  await expect(panel.locator('.export-details-content')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  for (const button of await panel.getByRole('button').all()) {
    const box = await button.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(40);
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  }
});

for (const kind of ['STL', 'design JSON'] as const) {
  test(`${kind} download errors remain visible and allow a successful retry`, async ({ page }) => {
    const panel = await openDownload(page);
    const button = panel.getByRole('button', { name: `Export ${kind}`, exact: true });
    await expect(button).toBeEnabled();
    await page.evaluate(() => {
      const original = URL.createObjectURL;
      URL.createObjectURL = () => { URL.createObjectURL = original; throw new Error('Download test failure'); };
    });
    await button.click();
    await expect(panel).toHaveAttribute('data-phase', 'error');
    await expect(panel.locator('#export-message')).toContainText(/not exported.*Download test failure/);
    await expect(panel.locator('#export-message')).toBeVisible();
    await expect(panel.locator('details')).not.toHaveAttribute('open');
    await expect(button).toBeEnabled();
    await page.getByRole('button', { name: 'Dismiss notification', exact: true }).click();
    await expect(panel.locator('#export-message')).toBeVisible();
    const download = page.waitForEvent('download');
    await button.click();
    expect((await download).suggestedFilename()).toMatch(kind === 'STL' ? /\.stl$/ : /\.formbox\.json$/);
    await expect(panel).toHaveAttribute('data-phase', 'ready');
  });
}
