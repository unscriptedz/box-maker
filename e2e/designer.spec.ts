import { expect, test, type Download } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function stlMetrics(download: Download) {
  const file = await download.path();
  if (!file) throw new Error('Missing STL download');
  const bytes = await readFile(file);
  const count = bytes.readUInt32LE(80);
  expect(bytes.length).toBe(84 + 50 * count);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let volume = 0;
  for (let triangle = 0; triangle < count; triangle++) {
    const vertices = Array.from({ length: 3 }, (_, corner) => Array.from({ length: 3 }, (_, axis) => bytes.readFloatLE(84 + 50 * triangle + 12 + corner * 12 + axis * 4)));
    for (const vertex of vertices) vertex.forEach((value, axis) => { min[axis] = Math.min(min[axis], value); max[axis] = Math.max(max[axis], value); });
    const [a, b, c] = vertices;
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  return { count, volume, size: max.map((value, axis) => value - min[axis]) };
}

test('rectangular CAD exports the displayed dimensions and survives an offline reload', async ({ page, context, baseURL }) => {
  const pageErrors: string[] = [];
  const requests: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => requests.push(request.url()));
  const response = await page.goto('/');
  expect(response?.headers()['content-security-policy']).toContain("'wasm-unsafe-eval'");
  const exportButton = page.getByRole('button', { name: /Export STL/ });
  await expect(exportButton).toBeEnabled();
  await expect(page.getByRole('img', { name: /Interactive 3D/ })).toBeVisible();
  await page.getByRole('textbox', { name: 'Width', exact: true }).fill('140.25');
  await expect(exportButton).toBeEnabled();
  const downloadPromise = page.waitForEvent('download');
  await exportButton.click();
  const metrics = await stlMetrics(await downloadPromise);
  expect(metrics.size).toEqual([140.25, 90, 50]);
  expect(metrics.volume).toBeCloseTo(140.25 * 90 * 50 - 135.45 * 85.2 * 47.6, -1);
  await page.getByRole('textbox', { name: 'Design name' }).fill('Workshop parts');
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  await expect(page.getByText('Design saved to your local library.')).toBeVisible();
  await expect(page.getByText('Saved on this device')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }));
  });
  await context.setOffline(true);
  await page.reload();
  await expect(exportButton).toBeEnabled();
  await expect(page.getByRole('textbox', { name: 'Width', exact: true })).toHaveValue('140.25');
  await expect(page.getByRole('textbox', { name: 'Design name' })).toHaveValue('Workshop parts');
  const offlineDownload = page.waitForEvent('download');
  await exportButton.click();
  expect((await stlMetrics(await offlineDownload)).size).toEqual([140.25, 90, 50]);
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  await page.getByRole('button', { name: /My designs/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Workshop parts');
  await expect(page.getByRole('button', { name: /^Workshop parts/ })).toHaveCount(1);
  expect(requests.every((url) => url.startsWith(`${baseURL}/`) || url.startsWith('blob:'))).toBe(true);
  expect(pageErrors).toEqual([]);
});

test('outline and text controls produce real changed solids and invalid input blocks export', async ({ page }) => {
  await page.goto('/');
  const exportButton = page.getByRole('button', { name: /Export STL/ });
  await expect(exportButton).toBeEnabled();
  await page.getByRole('button', { name: 'Rounded', exact: true }).click();
  await expect(exportButton).toBeEnabled();
  let downloadPromise = page.waitForEvent('download');
  await exportButton.click();
  const rounded = await stlMetrics(await downloadPromise);
  expect(rounded.count).toBeGreaterThan(28);
  expect(rounded.size).toEqual([120, 90, 50]);
  await page.getByRole('button', { name: 'Polygon', exact: true }).click();
  await expect(exportButton).toBeEnabled();
  downloadPromise = page.waitForEvent('download');
  await exportButton.click();
  const polygon = await stlMetrics(await downloadPromise);
  expect(polygon.volume).toBeLessThan(rounded.volume);
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await expect(exportButton).toBeEnabled();
  await page.getByRole('tab', { name: 'Personalize' }).click();
  await page.getByRole('textbox', { name: 'Floor label', exact: true }).fill('BOX 8');
  await expect(exportButton).toBeEnabled();
  downloadPromise = page.waitForEvent('download');
  await exportButton.click();
  const raised = await stlMetrics(await downloadPromise);
  await page.getByRole('button', { name: /Engraved/ }).click();
  await expect(exportButton).toBeEnabled();
  downloadPromise = page.waitForEvent('download');
  await exportButton.click();
  const engraved = await stlMetrics(await downloadPromise);
  expect(engraved.volume).toBeLessThan(raised.volume);
  expect(engraved.count).toBeGreaterThan(28);
  await page.getByRole('textbox', { name: 'Engrave depth', exact: true }).fill('9');
  await expect(exportButton).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText(/floor/i);
  await page.getByRole('textbox', { name: 'Engrave depth', exact: true }).fill('0.8');
  await expect(exportButton).toBeEnabled();
  await page.getByRole('tab', { name: 'Box settings' }).click();
  await page.getByRole('textbox', { name: 'Width', exact: true }).fill('');
  await expect(exportButton).toBeDisabled();
});

test('editor remains usable on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Export STL/ })).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/formbox-mobile.png', fullPage: true });
});

test('desktop viewport renders the actual printable box', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Export STL/ })).toBeEnabled();
  const canvas = page.getByRole('img', { name: /Interactive 3D/ });
  const initialFrame = (await canvas.screenshot()).toString('base64');
  const bounds = await canvas.boundingBox();
  if (!bounds) throw new Error('The 3D canvas has no bounds');
  await page.mouse.move(bounds.x + bounds.width * 0.5, bounds.y + bounds.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.65, bounds.y + bounds.height * 0.55, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => (await canvas.screenshot()).toString('base64')).not.toBe(initialFrame);
  await page.getByRole('button', { name: 'Reset view', exact: true }).click();
  await page.screenshot({ path: 'test-results/formbox-desktop.png', fullPage: true });
});

test('reselecting an outline cannot clear an invalid visible input', async ({ page }) => {
  await page.goto('/');
  const exportButton = page.getByRole('button', { name: /Export STL/ });
  await expect(exportButton).toBeEnabled();
  await page.getByRole('button', { name: 'Rounded', exact: true }).click();
  const radius = page.getByRole('textbox', { name: 'Corner radius', exact: true });
  await radius.fill('');
  await page.getByRole('button', { name: 'Rounded', exact: true }).click();
  await expect(radius).toHaveValue('');
  await expect(exportButton).toBeDisabled();
  await radius.fill('0.000001');
  await expect(exportButton).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText(/radius/i);
  await radius.fill('0');
  await expect(exportButton).toBeEnabled();
});

test('a worker startup failure remains visible after editing', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'Worker', { configurable: true, value: class {
      constructor() { throw new Error('Worker unavailable for regression test'); }
    } });
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText(/CAD engine/);
  await page.getByRole('textbox', { name: 'Width', exact: true }).fill('130');
  await expect(page.getByRole('button', { name: /Export STL/ })).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText(/CAD engine/);
});

test('a WASM load failure displays a recoverable error rather than a loading state', async ({ page, context }) => {
  await context.route('**/*.wasm', (route) => route.abort('failed'));
  await page.goto('/');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('button', { name: /Export STL/ })).toBeDisabled();
  await page.getByRole('textbox', { name: 'Width', exact: true }).fill('130');
  await expect(page.getByRole('alert')).toBeVisible();
});

test('a failed draft write cannot duplicate a successfully saved design', async ({ page }) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'formbox.draft.v1') throw new DOMException('Draft quota test', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Export STL/ })).toBeEnabled();
  const save = page.getByRole('button', { name: /^(Save design|Saved)$/ });
  await save.click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('formbox.designs.v1')!).designs.length)).toBe(1);
  await save.click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('formbox.designs.v1')!).designs.length)).toBe(1);
  await expect(page.getByRole('status')).toContainText(/draft|autosave/i);
});

test('WebGL failure is reported while real STL generation remains available', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      if (type.startsWith('webgl')) return null;
      return Reflect.apply(original, this, [type, ...args]);
    } as typeof original;
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText(/WebGL/);
  const exportButton = page.getByRole('button', { name: /Export STL/ });
  await expect(exportButton).toBeEnabled();
  await page.getByRole('textbox', { name: 'Design name' }).fill('CON');
  const downloadPromise = page.waitForEvent('download');
  await exportButton.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('box-CON.stl');
  expect((await stlMetrics(download)).size).toEqual([120, 90, 50]);
});

test('viewport grid, keyboard orbit and fullscreen controls operate on the rendered view', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Export STL/ })).toBeEnabled();
  const canvas = page.getByRole('img', { name: /Interactive 3D/ });
  const firstFrame = (await canvas.screenshot()).toString('base64');
  const grid = page.getByRole('button', { name: 'Toggle floor grid', exact: true });
  await grid.click();
  await expect(grid).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => (await canvas.screenshot()).toString('base64')).not.toBe(firstFrame);
  const noGridFrame = (await canvas.screenshot()).toString('base64');
  await canvas.focus();
  await canvas.press('Shift+ArrowRight');
  await expect.poll(async () => (await canvas.screenshot()).toString('base64')).not.toBe(noGridFrame);
  if (await page.evaluate(() => document.fullscreenEnabled)) {
    await page.getByRole('button', { name: 'Fullscreen preview', exact: true }).click();
    await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
    await page.getByRole('button', { name: 'Exit fullscreen', exact: true }).click();
    await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
  }
});

test('a named local design restores outline, construction and text, and can be deleted', async ({ page }) => {
  await page.goto('/');
  const exportButton = page.getByRole('button', { name: /Export STL/ });
  await expect(exportButton).toBeEnabled();
  await page.getByRole('textbox', { name: 'Design name' }).fill('Labelled storage');
  await page.getByRole('button', { name: 'Rounded', exact: true }).click();
  await page.getByRole('textbox', { name: 'Floor thickness', exact: true }).fill('3.2');
  await page.getByRole('tab', { name: 'Personalize' }).click();
  await page.getByRole('textbox', { name: 'Floor label', exact: true }).fill('TOOLS');
  await expect(exportButton).toBeEnabled();
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  await page.getByRole('textbox', { name: 'Floor label', exact: true }).fill('CHANGED');
  await page.getByRole('button', { name: /My designs/ }).click();
  await page.getByRole('button', { name: /^Labelled storage/ }).click();
  await expect(page.getByRole('textbox', { name: 'Floor label', exact: true })).toHaveValue('TOOLS');
  await page.getByRole('tab', { name: 'Box settings' }).click();
  await expect(page.getByRole('button', { name: 'Rounded', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('textbox', { name: 'Floor thickness', exact: true })).toHaveValue('3.2');
  await expect(exportButton).toBeEnabled();
  await page.getByRole('button', { name: /My designs/ }).click();
  await page.getByRole('button', { name: 'Delete Labelled storage', exact: true }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('formbox.designs.v1')!).designs.length)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('saving preserves an incompatible existing library and reports the problem', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('formbox.designs.v1', JSON.stringify({ version: 999, designs: [{ name: 'Future design' }] }));
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Export STL/ })).toBeEnabled();
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  await expect(page.getByRole('status')).toContainText(/preserved/i);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('formbox.designs.v1')!).version)).toBe(999);
});
