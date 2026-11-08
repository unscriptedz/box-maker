import { expect, test, type Page } from '@playwright/test';
import { boxDraft, download, field, goTo, moreSettings, openBox, openMoreSettings, ready } from './box-helpers';

/** Export from the Download step and come back to Size. */
async function exportBytes(page: Page, name: string) {
  await goTo(page, 'Download');
  await expect(page.getByRole('button', { name, exact: true })).toBeEnabled();
  const { bytes } = await download(page, name);
  await goTo(page, 'Size');
  return bytes;
}

test('exact typed decimals and intermediate drafts survive rendering, step changes and closed More settings', async ({ page }) => {
  await openBox(page);
  const width = field(page, 'Width');
  const slider = page.getByRole('slider', { name: 'Width slider', exact: true });
  await width.fill('123.4500');
  await ready(page);
  await expect(width).toHaveValue('123.4500');
  await expect(slider).toHaveValue('123.45');
  await width.fill('123.');
  await expect(width).toHaveValue('123.');
  await width.fill('1e');
  await expect(width).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByTestId('geometry-status')).toHaveText('Invalid configuration');
  // An unfinished entry under a closed More settings is counted on its summary.
  await openMoreSettings(page);
  await field(page, 'Wall thickness').fill('2.');
  await moreSettings(page).locator('summary').click();
  await expect(moreSettings(page).locator('summary')).toHaveText('More settings');
  await openMoreSettings(page);
  await field(page, 'Wall thickness').fill('');
  await moreSettings(page).locator('summary').click();
  await expect(moreSettings(page).locator('summary')).toHaveText('More settings · 1 to fix');
  await goTo(page, 'Download');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeDisabled();
  await expect(page.locator('#export-message')).toContainText('Size step');
  await goTo(page, 'Size');
  await expect(width).toHaveValue('1e');
  await width.blur();
  await expect(width).toHaveValue('1e');
  await openMoreSettings(page);
  await expect(field(page, 'Wall thickness')).toHaveValue('');
  await field(page, 'Wall thickness').fill('2.4');
  await width.fill('123.456789');
  await ready(page);
  const json = JSON.parse((await exportBytes(page, 'Export design JSON')).toString());
  expect(json.design.parameters.width).toBe(123.456789);
  await slider.focus();
  await slider.press('ArrowRight');
  await expect(width).toHaveValue('123.556789');
  await slider.press('Shift+ArrowLeft');
  await expect(width).toHaveValue('122.556789');
});

test('a pointer-adjusted slider and the same typed value export byte-identical CAD geometry', async ({ page }) => {
  // One open space: the slider runs from 10 mm, so it snaps to whole 0.1 mm.
  await openBox(page, boxDraft());
  const slider = page.getByRole('slider', { name: 'Width slider', exact: true });
  const width = field(page, 'Width');
  const bounds = await slider.boundingBox();
  if (!bounds) throw new Error('Missing slider bounds');
  await slider.click({ position: { x: bounds.width * .6, y: bounds.height / 2 } });
  const selected = await width.inputValue();
  expect(Number(selected)).not.toBe(180);
  expect(Number(selected) * 10).toBeCloseTo(Math.round(Number(selected) * 10), 8);
  await expect(slider).toHaveValue(selected);
  await ready(page);
  const fromSlider = await exportBytes(page, 'Export STL');
  await width.fill('100');
  await ready(page);
  await width.fill(selected);
  await ready(page);
  expect(await exportBytes(page, 'Export STL')).toEqual(fromSlider);
});

test('precision keyboards, nudge buttons and supported bounds do not impose new measurement limits', async ({ page }) => {
  // One open space: the smallest width is the 10 mm footprint limit.
  await openBox(page, boxDraft());
  const slider = page.getByRole('slider', { name: 'Width slider', exact: true });
  const width = field(page, 'Width');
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
  await openMoreSettings(page);
  const wall = field(page, 'Wall thickness');
  await page.getByRole('button', { name: 'Increase Wall thickness', exact: true }).click();
  await expect(wall).toHaveValue('2.41');
  await wall.fill('100');
  await expect(wall).toHaveValue('100');
  await expect(page.getByTestId('geometry-status')).toHaveText('Error');
  await expect(page.getByRole('alert')).toContainText(/wall thickness|interior|inside/i);
  await wall.fill('0.6');
  await ready(page);
  await page.getByRole('radio', { name: 'Polygon' }).check();
  const sides = field(page, 'Number of sides');
  await sides.fill('7.5');
  await expect(sides).toHaveAttribute('aria-invalid', 'true');
  await page.getByRole('slider', { name: 'Number of sides slider', exact: true }).press('End');
  await expect(sides).toHaveValue('12');
  await ready(page);
});

test('holding a nudge repeats and releasing it stops further changes', async ({ page }) => {
  await page.clock.install();
  await openBox(page, boxDraft());
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  await openMoreSettings(page);
  const increase = page.getByRole('button', { name: 'Increase Wall thickness', exact: true });
  const wall = field(page, 'Wall thickness');
  await increase.hover();
  await page.mouse.down();
  await page.clock.runFor(650);
  await page.mouse.up();
  const released = Number(await wall.inputValue());
  expect(released).toBeGreaterThan(2.41);
  await page.clock.runFor(1000);
  await expect(wall).toHaveValue(String(released));
  // Becoming disabled at an endpoint must stop a captured repeat as well.
  const width = field(page, 'Width');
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

test('loading a saved design resets incomplete numeric drafts without losing the chosen step', async ({ page }) => {
  await openBox(page);
  await field(page, 'Design name').fill('Precise saved design');
  await field(page, 'Width').fill('123.456');
  await ready(page);
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  await field(page, 'Width').fill('');
  await goTo(page, 'Download');
  await page.getByRole('button', { name: /My designs/ }).click();
  await page.getByRole('button', { name: /^Precise saved design/ }).click();
  const discard = page.getByRole('alertdialog', { name: 'Discard unsaved changes?' });
  await expect(discard).toContainText('Your unsaved changes to “Precise saved design” will be discarded.');
  await discard.getByRole('button', { name: 'Discard and open', exact: true }).click();
  await ready(page);
  await expect(page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name: 'Download', exact: true })).toHaveAttribute('aria-current', 'step');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
  await goTo(page, 'Size');
  await expect(field(page, 'Width')).toHaveValue('123.456');
  await expect(page.getByRole('slider', { name: 'Width slider', exact: true })).toHaveValue('123.456');
});

for (const [width, height] of [[360, 800], [390, 844], [768, 1024], [1024, 768], [1280, 900], [1920, 1080], [3440, 1440]]) {
  test(`studio stays usable at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openBox(page);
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
    await field(page, 'Width').fill('125.25');
    await ready(page);
    await goTo(page, 'Download');
    await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/studio-${width}.png`, fullPage: true });
  });
}

test('reduced motion and compact viewport layouts keep focus and controls accessible', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 640, height: 480 });
  await openBox(page);
  await page.getByRole('link', { name: 'Model settings', exact: true }).click();
  const input = field(page, 'Width');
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
  await openBox(page);
  await page.evaluate(() => { (window as unknown as { precisionWorkerProbe: { hold: boolean } }).precisionWorkerProbe.hold = true; });
  await page.getByRole('slider', { name: 'Width slider', exact: true }).press('ArrowRight');
  await expect(field(page, 'Width')).toHaveValue('180.1');
  await goTo(page, 'Download');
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
  await expect(panel.locator('.export-dimensions dd')).toHaveText('180.1 × 120 × 35mm');
});

test('library and help dialogs retain keyboard focus management in the studio theme', async ({ page }) => {
  await openBox(page);
  const libraryButton = page.getByRole('button', { name: /My designs/ });
  await libraryButton.click();
  const library = page.getByRole('dialog');
  await expect(library.getByText('A fresh start.', { exact: true })).toBeVisible();
  await expect(library.getByRole('button', { name: 'Close design library', exact: true })).toBeFocused();
  await page.screenshot({ path: 'test-results/studio-library.png', fullPage: true });
  await page.keyboard.press('Escape');
  await expect(libraryButton).toBeFocused();
  const help = page.getByRole('button', { name: "How to use Script's Boxes", exact: true });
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
