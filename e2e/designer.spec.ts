import { expect, test, type Page } from '@playwright/test';
import { inspectStl } from '../tests/helpers/inspect-stl';
import { BOX_KEYS, boxDraft, download, field, goTo, openBox, openMoreSettings, PLAIN_BOX, ready } from './box-helpers';

interface StorageFailureProbe {
  failDraft: boolean;
  failLibrary: boolean;
  draftAttempts: number;
  libraryAttempts: number;
  draftWrites: number;
  libraryWrites: number;
}

declare global {
  interface Window { __formboxStorageFailureProbe: StorageFailureProbe }
}

async function openStorageFailureScenario(page: Page, options: { failDraft: boolean; failLibrary: boolean; library?: string }) {
  // Install before app timers exist. Pausing after CAD startup lets each test
  // advance past autosave explicitly without expiring the five-second toast.
  await page.clock.install({ time: new Date('2026-10-18T00:00:00Z') });
  await page.addInitScript(({ failDraft, failLibrary, library, keys }) => {
    if (library !== undefined) localStorage.setItem(keys.library, library);
    const probe: StorageFailureProbe = { failDraft, failLibrary, draftAttempts: 0, libraryAttempts: 0, draftWrites: 0, libraryWrites: 0 };
    window.__formboxStorageFailureProbe = probe;
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === keys.draft) {
        probe.draftAttempts++;
        if (probe.failDraft) throw new DOMException('Draft quota test', 'QuotaExceededError');
        original.call(this, key, value);
        probe.draftWrites++;
        return;
      }
      if (key === keys.library) {
        probe.libraryAttempts++;
        if (probe.failLibrary) throw new DOMException('Library quota test', 'QuotaExceededError');
        original.call(this, key, value);
        probe.libraryWrites++;
        return;
      }
      return original.call(this, key, value);
    };
  }, { ...options, keys: BOX_KEYS });
  await page.goto('/');
  await ready(page);
  await page.clock.pauseAt(new Date('2026-10-19T00:00:00Z'));
}

const libraryDesigns = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).designs as { id: string }[], BOX_KEYS.library);
const libraryBytes = (page: Page) => page.evaluate((key) => localStorage.getItem(key), BOX_KEYS.library);

/** Export the STL from the Download step and come back to Size. */
async function exportStl(page: Page) {
  await goTo(page, 'Download');
  const file = await download(page, 'Export STL');
  await goTo(page, 'Size');
  return { ...inspectStl(file.bytes), name: file.name };
}

test('rectangular CAD exports the displayed dimensions and survives an offline reload', async ({ page, context, baseURL }) => {
  const pageErrors: string[] = [];
  const requests: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => requests.push(request.url()));
  await openBox(page, boxDraft());
  expect((await page.request.get('/')).headers()['content-security-policy']).toContain("'wasm-unsafe-eval'");
  await expect(page.getByRole('img', { name: /Interactive 3D/ })).toBeVisible();
  await field(page, 'Width').fill('140.25');
  await ready(page);
  const metrics = await exportStl(page);
  [140.25, 120, 35].forEach((size, axis) => expect(metrics.size[axis]).toBeCloseTo(size, 4));
  expect(metrics.volume).toBeCloseTo(140.25 * 120 * 35 - 135.45 * 115.2 * 32.6, -1);
  await field(page, 'Design name').fill('Workshop parts');
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  await expect(page.getByText('Design saved to your local library.')).toBeVisible();
  await expect(page.getByText('Saved on this device')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }));
  });
  await context.setOffline(true);
  await page.reload();
  await ready(page);
  await expect(field(page, 'Width')).toHaveValue('140.25');
  await expect(field(page, 'Design name')).toHaveValue('Workshop parts');
  expect((await exportStl(page)).size[0]).toBeCloseTo(140.25, 4);
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  await page.getByRole('button', { name: /My designs/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Workshop parts');
  await expect(page.getByRole('button', { name: /^Workshop parts/ })).toHaveCount(1);
  expect(requests.every((url) => url.startsWith(`${baseURL}/`) || url.startsWith('blob:'))).toBe(true);
  expect(pageErrors).toEqual([]);
});

test('outline and text controls produce real changed solids and invalid input blocks export', async ({ page }) => {
  await openBox(page, boxDraft());
  await page.getByRole('radio', { name: 'Rounded corners' }).check();
  await ready(page);
  const rounded = await exportStl(page);
  expect(rounded.triangles).toBeGreaterThan(28);
  [180, 120, 35].forEach((size, axis) => expect(rounded.size[axis]).toBeCloseTo(size, 4));
  await page.getByRole('radio', { name: 'Polygon' }).check();
  await ready(page);
  const polygon = await exportStl(page);
  expect(polygon.volume).toBeLessThan(rounded.volume);
  await page.getByRole('radio', { name: 'Square corners' }).check();
  await ready(page);
  await openMoreSettings(page);
  await field(page, 'Floor label').fill('BOX 8');
  await ready(page);
  const raised = await exportStl(page);
  await page.getByRole('radio', { name: 'Engraved' }).check();
  await ready(page);
  const engraved = await exportStl(page);
  expect(engraved.volume).toBeLessThan(raised.volume);
  expect(engraved.triangles).toBeGreaterThan(28);
  await field(page, 'Engrave depth').fill('9');
  // A valid entry the CAD check rejects: a geometry error, not an invalid field.
  await expect(page.getByTestId('geometry-status')).toHaveText('Error');
  await expect(page.getByRole('alert')).toContainText(/floor/i);
  await goTo(page, 'Download');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeDisabled();
  await goTo(page, 'Size');
  await field(page, 'Engrave depth').fill('0.8');
  await ready(page);
  await field(page, 'Width').fill('');
  await expect(page.getByTestId('geometry-status')).toHaveText('Invalid configuration');
  await goTo(page, 'Download');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeDisabled();
});

test('editor remains usable on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openBox(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/formbox-mobile.png', fullPage: true });
});

test('desktop viewport renders the actual printable box', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openBox(page);
  const canvas = page.getByRole('img', { name: /Interactive 3D/ });
  const initialFrame = (await canvas.screenshot()).toString('base64');
  const bounds = await canvas.boundingBox();
  if (!bounds) throw new Error('The 3D canvas has no bounds');
  // Start away from the box so the drag orbits rather than resizing an edge.
  await page.mouse.move(bounds.x + bounds.width * 0.1, bounds.y + bounds.height * 0.15);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.25, bounds.y + bounds.height * 0.2, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => (await canvas.screenshot()).toString('base64')).not.toBe(initialFrame);
  await page.getByRole('button', { name: 'Reset view', exact: true }).click();
  await page.screenshot({ path: 'test-results/formbox-desktop.png', fullPage: true });
});

test('reselecting an outline cannot clear an invalid visible input', async ({ page }) => {
  await openBox(page, boxDraft());
  await page.getByRole('radio', { name: 'Rounded corners' }).check();
  const radius = field(page, 'Corner radius');
  await radius.fill('');
  await page.getByRole('radio', { name: 'Rounded corners' }).click();
  await expect(radius).toHaveValue('');
  await expect(page.getByTestId('geometry-status')).toHaveText('Invalid configuration');
  await radius.fill('0.000001');
  await expect(page.getByTestId('geometry-status')).toHaveText('Error');
  await expect(page.getByRole('alert')).toContainText(/radius/i);
  await radius.fill('0');
  await ready(page);
});

test('a worker startup failure remains visible after editing', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'Worker', { configurable: true, value: class {
      constructor() { throw new Error('Worker unavailable for regression test'); }
    } });
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText(/CAD engine/);
  await field(page, 'Width').fill('130');
  await expect(page.getByRole('alert')).toContainText(/CAD engine/);
  await goTo(page, 'Download');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeDisabled();
});

test('a WASM load failure displays a recoverable error rather than a loading state', async ({ page, context }) => {
  await context.route('**/*.wasm', (route) => route.abort('failed'));
  await page.goto('/');
  await expect(page.getByRole('alert')).toBeVisible();
  await field(page, 'Width').fill('130');
  await expect(page.getByRole('alert')).toBeVisible();
  await goTo(page, 'Download');
  await expect(page.getByRole('button', { name: 'Export STL', exact: true })).toBeDisabled();
});

test('a failed draft write cannot duplicate a successfully saved design', async ({ page }) => {
  await openStorageFailureScenario(page, { failDraft: true, failLibrary: false });
  await field(page, 'Design name').fill('Draft failure identity');
  const attemptsBeforeSave = await page.evaluate(() => window.__formboxStorageFailureProbe.draftAttempts);
  const save = page.getByRole('button', { name: /^(Save design|Saved)$/ });
  await save.click();
  await expect.poll(async () => (await libraryDesigns(page)).length).toBe(1);
  const firstId = (await libraryDesigns(page))[0].id;
  expect(firstId).toBeTruthy();
  // Only the inline draft write has run; changing designId has scheduled a
  // separate autosave. Its failure must not replace the useful draft message.
  expect(await page.evaluate(() => window.__formboxStorageFailureProbe.draftAttempts)).toBe(attemptsBeforeSave + 1);
  await page.clock.runFor(1000);
  await expect.poll(() => page.evaluate(() => window.__formboxStorageFailureProbe.draftAttempts)).toBe(attemptsBeforeSave + 2);
  await expect(page.getByRole('status')).toContainText(/draft|autosave/i);
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  await expect(page.getByText('Draft not saved', { exact: true })).toBeVisible();
  await save.click();
  expect((await libraryDesigns(page)).map(({ id }) => id)).toEqual([firstId]);
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toContainText(/draft|autosave/i);
});

test('standalone draft autosave failure reports its scope and clears after recovery', async ({ page }) => {
  await openStorageFailureScenario(page, { failDraft: true, failLibrary: false });
  const attemptsBeforeEdit = await page.evaluate(() => window.__formboxStorageFailureProbe.draftAttempts);
  await field(page, 'Design name').fill('Draft awaiting recovery');
  await page.clock.runFor(1000);
  await expect.poll(() => page.evaluate(() => window.__formboxStorageFailureProbe.draftAttempts)).toBe(attemptsBeforeEdit + 1);
  await expect(page.getByRole('status')).toContainText(/draft|autosave/i);
  await expect(page.getByText('Draft not saved', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save design', exact: true })).toBeVisible();
  expect(await libraryBytes(page)).toBeNull();

  await page.evaluate(() => { window.__formboxStorageFailureProbe.failDraft = false; });
  await field(page, 'Design name').fill('Recovered draft');
  await page.clock.runFor(1000);
  await expect.poll(() => page.evaluate(() => window.__formboxStorageFailureProbe.draftWrites)).toBe(1);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).name, BOX_KEYS.draft)).toBe('Recovered draft');
  await expect(page.getByText('Saved on this device', { exact: true })).toBeVisible();
  // Fake time has advanced only two seconds, so disappearance proves recovery
  // cleared this warning rather than waiting for normal toast expiration.
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toHaveCount(0);
  expect(await libraryBytes(page)).toBeNull();
});

test('a library-only write failure stays distinct from successful draft autosave and can be retried', async ({ page }) => {
  await openStorageFailureScenario(page, { failDraft: false, failLibrary: true });
  await field(page, 'Design name').fill('Library retry');
  const writesBeforeEdit = await page.evaluate(() => window.__formboxStorageFailureProbe.draftWrites);
  await page.clock.runFor(1000);
  await expect.poll(() => page.evaluate(() => window.__formboxStorageFailureProbe.draftWrites)).toBe(writesBeforeEdit + 1);
  await expect(page.getByText('Saved on this device', { exact: true })).toBeVisible();
  const save = page.getByRole('button', { name: /^(Save design|Saved)$/ });
  await save.click();
  await expect(page.getByRole('status')).toContainText(/^Design not saved to your local library\./);
  await expect(page.getByRole('button', { name: 'Save design', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toHaveCount(0);
  expect(await libraryBytes(page)).toBeNull();

  const writesAfterLibraryFailure = await page.evaluate(() => window.__formboxStorageFailureProbe.draftWrites);
  await field(page, 'Design name').fill('Library retry after autosave');
  await page.clock.runFor(1000);
  await expect.poll(() => page.evaluate(() => window.__formboxStorageFailureProbe.draftWrites)).toBe(writesAfterLibraryFailure + 1);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).name, BOX_KEYS.draft)).toBe('Library retry after autosave');
  await expect(page.getByText('Saved on this device', { exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toContainText(/^Design not saved to your local library\./);
  expect(await libraryBytes(page)).toBeNull();

  await page.evaluate(() => { window.__formboxStorageFailureProbe.failLibrary = false; });
  await save.click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Design saved to your local library.');
  const recoveredIds = (await libraryDesigns(page)).map(({ id }) => id);
  expect(recoveredIds).toHaveLength(1);
  expect(recoveredIds[0]).toBeTruthy();
  await save.click();
  expect((await libraryDesigns(page)).map(({ id }) => id)).toEqual(recoveredIds);
});

test('library and draft failures preserve the library error and existing library bytes', async ({ page }) => {
  const library = JSON.stringify({ version: 1, designs: [{ id: 'existing-library-record', name: 'Existing saved design', updatedAt: '2026-10-18T00:00:00.000Z', parameters: PLAIN_BOX }] });
  await openStorageFailureScenario(page, { failDraft: true, failLibrary: true, library });
  await field(page, 'Design name').fill('Current unsaved draft');
  const attemptsBeforeSave = await page.evaluate(() => window.__formboxStorageFailureProbe.draftAttempts);
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  await expect(page.getByRole('status')).toContainText(/^Design not saved to your local library\./);
  expect(await page.evaluate(() => window.__formboxStorageFailureProbe.libraryAttempts)).toBe(1);
  expect(await page.evaluate(() => window.__formboxStorageFailureProbe.draftAttempts)).toBe(attemptsBeforeSave);
  await page.clock.runFor(1000);
  await expect.poll(() => page.evaluate(() => window.__formboxStorageFailureProbe.draftAttempts)).toBe(attemptsBeforeSave + 1);
  await expect(page.getByRole('status')).toContainText(/^Design not saved to your local library\./);
  await expect(page.getByText('Draft not saved', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save design', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toHaveCount(0);
  expect(await libraryBytes(page)).toBe(library);
  expect(await page.evaluate(() => window.__formboxStorageFailureProbe.libraryWrites)).toBe(0);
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
  await ready(page);
  await field(page, 'Design name').fill('CON');
  const stl = await exportStl(page);
  expect(stl.name).toBe('box-CON.stl');
  [180, 120, 35].forEach((size, axis) => expect(stl.size[axis]).toBeCloseTo(size, 4));
});

test('viewport grid, keyboard orbit and fullscreen controls operate on the rendered view', async ({ page }) => {
  await openBox(page);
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
  await openBox(page, boxDraft());
  await field(page, 'Design name').fill('Labelled storage');
  await page.getByRole('radio', { name: 'Rounded corners' }).check();
  await openMoreSettings(page);
  await field(page, 'Floor thickness').fill('3.2');
  await field(page, 'Floor label').fill('TOOLS');
  await ready(page);
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  await field(page, 'Floor label').fill('CHANGED');
  await page.getByRole('button', { name: /My designs/ }).click();
  await page.getByRole('button', { name: /^Labelled storage/ }).click();
  // Opening over unsaved edits asks first; keeping them changes nothing.
  const discard = page.getByRole('alertdialog', { name: 'Discard unsaved changes?' });
  await expect(discard).toContainText('Your unsaved changes to “Labelled storage” will be discarded.');
  await discard.getByRole('button', { name: 'Keep editing', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(field(page, 'Floor label')).toHaveValue('CHANGED');
  await page.getByRole('button', { name: /My designs/ }).click();
  await page.getByRole('button', { name: /^Labelled storage/ }).click();
  await discard.getByRole('button', { name: 'Discard and open', exact: true }).click();
  await ready(page);
  await openMoreSettings(page);
  await expect(field(page, 'Floor label')).toHaveValue('TOOLS');
  await expect(page.getByRole('radio', { name: 'Rounded corners' })).toBeChecked();
  await expect(field(page, 'Floor thickness')).toHaveValue('3.2');
  await page.getByRole('button', { name: /My designs/ }).click();
  await page.getByRole('button', { name: 'Delete Labelled storage', exact: true }).click();
  const remove = page.getByRole('alertdialog', { name: 'Delete “Labelled storage”?' });
  await expect(remove).toContainText('permanently removed');
  await remove.getByRole('button', { name: 'Cancel', exact: true }).click();
  expect(await libraryDesigns(page)).toHaveLength(1);
  await page.getByRole('button', { name: 'Delete Labelled storage', exact: true }).click();
  await remove.getByRole('button', { name: 'Delete design', exact: true }).click();
  expect(await libraryDesigns(page)).toHaveLength(0);
  await expect(page.getByRole('dialog')).toContainText('A fresh start.');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('saving preserves an incompatible existing library and reports the problem', async ({ page }) => {
  await openBox(page, { [BOX_KEYS.library]: JSON.stringify({ version: 999, designs: [{ name: 'Future design' }] }) });
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  await expect(page.getByRole('status')).toContainText(/preserved/i);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).version, BOX_KEYS.library)).toBe(999);
});
