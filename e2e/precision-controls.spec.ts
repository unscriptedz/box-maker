import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function openDesigner(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
}

async function exportBytes(page: Page, name: string) {
  await expect(page.getByRole('button', { name, exact: true })).toBeEnabled();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name, exact: true }).click();
  return readFile(await (await pending).path() as string);
}

test('exact typed decimals and intermediate drafts survive rendering, tab changes and collapsed sections', async ({ page }) => {
  await openDesigner(page);
  const width = page.getByRole('textbox', { name: 'Width', exact: true });
  const slider = page.getByRole('slider', { name: 'Width slider', exact: true });
  const stl = page.getByRole('button', { name: 'Export STL', exact: true });
  await width.fill('123.4500');
  await expect(stl).toBeEnabled();
  await expect(width).toHaveValue('123.4500');
  await expect(slider).toHaveValue('123.45');
  await width.fill('123.');
  await expect(width).toHaveValue('123.');
  await width.fill('1e');
  await expect(width).toHaveAttribute('aria-invalid', 'true');
  await expect(stl).toBeDisabled();
  const dimensions = page.getByRole('button', { name: /^Dimensions/ });
  await dimensions.click();
  await expect(dimensions).toHaveAttribute('aria-expanded', 'false');
  await expect(dimensions).toContainText('1 issue');
  await expect(page.locator('#export-message')).toContainText('Width');
  await page.getByRole('tab', { name: 'Personalize' }).click();
  await expect(stl).toBeDisabled();
  await page.getByRole('tab', { name: 'Box settings' }).click();
  await dimensions.click();
  await expect(width).toHaveValue('1e');
  await width.blur();
  await expect(width).toHaveValue('1e');
  await width.fill('123.456789');
  await expect(stl).toBeEnabled();
  const json = JSON.parse((await exportBytes(page, 'Export design JSON')).toString());
  expect(json.design.parameters.width).toBe(123.456789);
  await slider.focus();
  await slider.press('ArrowRight');
  await expect(width).toHaveValue('123.556789');
  await slider.press('Shift+ArrowLeft');
  await expect(width).toHaveValue('122.556789');
});

test('a pointer-adjusted slider and the same typed value export byte-identical CAD geometry', async ({ page }) => {
  await openDesigner(page);
  const slider = page.getByRole('slider', { name: 'Width slider', exact: true });
  const width = page.getByRole('textbox', { name: 'Width', exact: true });
  const bounds = await slider.boundingBox();
  if (!bounds) throw new Error('Missing slider bounds');
  await slider.click({ position: { x: bounds.width * .37, y: bounds.height / 2 } });
  const selected = await width.inputValue();
  expect(Number(selected)).not.toBe(120);
  expect(Number(selected) * 10).toBeCloseTo(Math.round(Number(selected) * 10), 8);
  await expect(slider).toHaveValue(selected);
  const fromSlider = await exportBytes(page, 'Export STL');
  await width.fill('100');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
  await width.fill(selected);
  expect(await exportBytes(page, 'Export STL')).toEqual(fromSlider);
});

test('precision keyboards, nudge buttons and supported bounds do not impose new measurement limits', async ({ page }) => {
  await openDesigner(page);
  const slider = page.getByRole('slider', { name: 'Width slider', exact: true });
  const width = page.getByRole('textbox', { name: 'Width', exact: true });
  await slider.focus();
  await slider.press('Home');
  await expect(width).toHaveValue('10');
  await expect(page.getByRole('button', { name: 'Decrease Width', exact: true })).toBeDisabled();
  await slider.press('End');
  await expect(width).toHaveValue('500');
  await expect(page.getByRole('button', { name: 'Increase Width', exact: true })).toBeDisabled();
  await slider.press('Shift+ArrowLeft');
  await expect(width).toHaveValue('499');
  await page.getByRole('button', { name: 'Increase Width', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(width).toHaveValue('499.1');
  const wall = page.getByRole('textbox', { name: 'Wall thickness', exact: true });
  await page.getByRole('button', { name: 'Increase Wall thickness', exact: true }).click();
  await expect(wall).toHaveValue('2.41');
  await wall.fill('100');
  await expect(wall).toHaveValue('100');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeDisabled();
  await expect(page.locator('#export-message')).toContainText(/wall thickness|interior/i);
  await wall.fill('0.6');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Polygon', exact: true }).click();
  const sides = page.getByRole('textbox', { name: 'Number of sides', exact: true });
  await sides.fill('7.5');
  await expect(sides).toHaveAttribute('aria-invalid', 'true');
  await page.getByRole('slider', { name: 'Number of sides slider', exact: true }).press('End');
  await expect(sides).toHaveValue('12');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
});

test('holding a nudge repeats and releasing it stops further changes', async ({ page }) => {
  await page.clock.install();
  await openDesigner(page);
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  const increase = page.getByRole('button', { name: 'Increase Wall thickness', exact: true });
  const wall = page.getByRole('textbox', { name: 'Wall thickness', exact: true });
  await increase.hover();
  await page.mouse.down();
  await page.clock.runFor(650);
  await page.mouse.up();
  const released = Number(await wall.inputValue());
  expect(released).toBeGreaterThan(2.41);
  await page.clock.runFor(1000);
  await expect(wall).toHaveValue(String(released));
  // Becoming disabled at an endpoint must stop a captured repeat as well.
  const width = page.getByRole('textbox', { name: 'Width', exact: true });
  await width.fill('499.9');
  await page.getByRole('button', { name: 'Increase Width', exact: true }).hover();
  await page.mouse.down();
  await page.clock.runFor(650);
  await page.mouse.up();
  await expect(width).toHaveValue('500');
  await width.fill('200');
  await page.clock.runFor(1000);
  await expect(width).toHaveValue('200');
});

test('loading a saved design resets incomplete numeric drafts without losing the chosen tab', async ({ page }) => {
  await openDesigner(page);
  await page.getByRole('textbox', { name: 'Design name' }).fill('Precise saved design');
  await page.getByRole('textbox', { name: 'Width', exact: true }).fill('123.456');
  await expect(page.getByRole('button', { name: 'Save design', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  await page.getByRole('textbox', { name: 'Width', exact: true }).fill('');
  await page.getByRole('tab', { name: 'Personalize' }).click();
  await page.getByRole('button', { name: /My designs/ }).click();
  await page.getByRole('button', { name: /^Precise saved design/ }).click();
  const discard = page.getByRole('alertdialog', { name: 'Discard unsaved changes?' });
  await expect(discard).toContainText('Your unsaved changes to “Precise saved design” will be discarded.');
  await discard.getByRole('button', { name: 'Discard and open', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Personalize' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Box settings' }).click();
  await expect(page.getByRole('textbox', { name: 'Width', exact: true })).toHaveValue('123.456');
  await expect(page.getByRole('slider', { name: 'Width slider', exact: true })).toHaveValue('123.456');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
});

for (const [width, height] of [[360, 800], [390, 844], [768, 1024], [1024, 768], [1280, 900], [1920, 1080], [3440, 1440]]) {
  test(`studio stays usable at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openDesigner(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const sidebar = await page.getByRole('complementary', { name: 'Box settings' }).boundingBox();
    const viewport = await page.locator('.viewport').boundingBox();
    if (width > 1000) {
      expect(sidebar!.width).toBeLessThanOrEqual(384);
      expect(sidebar!.width).toBeGreaterThanOrEqual(344);
      // Available workspace is entirely allocated to the settings dock and view.
      const margin = width <= 1100 ? 16 : 24;
      const gap = width <= 1100 ? 14 : 18;
      expect(viewport!.width).toBeCloseTo(width - margin * 2 - gap - sidebar!.width, 0);
    } else expect(viewport!.width).toBeGreaterThan(width - 70);
    await page.getByRole('textbox', { name: 'Width', exact: true }).fill('125.25');
    await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
    await page.screenshot({ path: `test-results/studio-${width}.png`, fullPage: true });
  });
}

test('reduced motion and compact viewport layouts keep focus and controls accessible', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 640, height: 480 });
  await openDesigner(page);
  await page.getByRole('link', { name: 'Model settings', exact: true }).click();
  const input = page.getByRole('textbox', { name: 'Width', exact: true });
  await input.focus();
  await expect(input).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Increase Width', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  const slider = page.getByRole('slider', { name: 'Width slider', exact: true });
  await expect(slider).toBeFocused();
  const outline = await slider.evaluate((element) => getComputedStyle(element).outlineWidth);
  expect(parseFloat(outline)).toBeGreaterThanOrEqual(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('a slider edit blocks exports until geometry for that exact value arrives', async ({ page }) => {
  await page.addInitScript(() => {
    const original = Worker.prototype.postMessage;
    const probe = { hold: false, pending: [] as (() => void)[] };
    Object.assign(window, { precisionWorkerProbe: probe });
    Worker.prototype.postMessage = function (...args: Parameters<Worker['postMessage']>) {
      const send = () => Reflect.apply(original, this, args);
      if (probe.hold) probe.pending.push(send); else send();
    };
  });
  await openDesigner(page);
  await page.evaluate(() => { (window as unknown as { precisionWorkerProbe: { hold: boolean } }).precisionWorkerProbe.hold = true; });
  await page.getByRole('slider', { name: 'Width slider', exact: true }).press('ArrowRight');
  await expect(page.getByRole('textbox', { name: 'Width', exact: true })).toHaveValue('120.1');
  const panel = page.getByRole('region', { name: 'Export', exact: true });
  await expect(panel).toHaveAttribute('data-phase', 'generating');
  await expect(panel.getByRole('button', { name: 'Export STL', exact: true })).toBeDisabled();
  await expect(panel.getByRole('button', { name: 'Export design JSON', exact: true })).toBeDisabled();
  await expect(panel.locator('.export-metrics dd')).toHaveText(['—', '—', '—']);
  await expect.poll(() => page.evaluate(() => (window as unknown as { precisionWorkerProbe: { pending: unknown[] } }).precisionWorkerProbe.pending.length)).toBe(1);
  await page.evaluate(() => {
    const probe = (window as unknown as { precisionWorkerProbe: { hold: boolean; pending: (() => void)[] } }).precisionWorkerProbe;
    probe.hold = false;
    probe.pending.splice(0).forEach((send) => send());
  });
  await expect(panel.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
  await expect(panel.locator('.export-dimensions dd')).toHaveText('120.1 × 90 × 50mm');
});

test('library and help dialogs retain keyboard focus management in the studio theme', async ({ page }) => {
  await openDesigner(page);
  const libraryButton = page.getByRole('button', { name: /My designs/ });
  await libraryButton.click();
  const library = page.getByRole('dialog');
  await expect(library.getByText('A fresh start.', { exact: true })).toBeVisible();
  await expect(library.getByRole('button', { name: 'Close design library', exact: true })).toBeFocused();
  await page.screenshot({ path: 'test-results/studio-library.png', fullPage: true });
  await page.keyboard.press('Escape');
  await expect(libraryButton).toBeFocused();
  const help = page.getByRole('button', { name: 'How to use Formbox', exact: true });
  await help.click();
  const dialog = page.getByRole('dialog');
  const close = dialog.getByRole('button', { name: 'Close help', exact: true });
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: /Let’s make something/ })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.screenshot({ path: 'test-results/studio-help.png', fullPage: true });
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
});
