import { expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { calculateCameraFrame } from '../src/components/camera-framing';
import { BOX_KEYS, PLAIN_BOX } from './box-data';
export { BOX_KEYS, OLD_KEYS, PLAIN_BOX } from './box-data';
export const BOX_URL = '/';
/** Storage for openBox that starts the box maker on this box as its draft. */
export const boxDraft = (parameters: object = PLAIN_BOX, name = 'Untitled box') => ({ [BOX_KEYS.draft]: JSON.stringify({ version: 1, name, parameters, id: null }) });
export const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
export const step = (page: Page, name: string) => page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name, exact: true });
/** More settings on the current step (every step's panel stays mounted). */
export const moreSettings = (page: Page) => page.locator('#model-settings .box-step:not([hidden]) details.more-settings');
/** Open More settings on the current step, if it is closed. */
export async function openMoreSettings(page: Page) {
  const more = moreSettings(page);
  if (await more.getAttribute('open') === null) await more.locator('summary').click();
  await expect(more).toHaveAttribute('open', '');
}
export const canvas = (page: Page) => page.getByRole('img', { name: /Interactive 3D view of the box/ });
export async function ready(page: Page) { await expect(page.getByTestId('geometry-status')).toHaveText('Geometry ready'); }
/** Seed storage before the app's first autosave can write a new draft; the
 * sessionStorage guard keeps later reloads in the same tab from re-seeding. */
export async function openBox(page: Page, items: Record<string, string> = {}) {
  await page.addInitScript((values) => {
    if (sessionStorage.getItem('box-seeded')) return;
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
    sessionStorage.setItem('box-seeded', '1');
  }, items);
  await page.goto(BOX_URL);
  await ready(page);
}
/** Project a world point (mm) through the default fitted view of a box with these bounds. */
export async function project(page: Page, world: Vector3, bounds = new Box3(new Vector3(-90, -60, 0), new Vector3(90, 60, 35))) {
  const c = canvas(page);
  await c.scrollIntoViewIfNeeded();
  const rect = (await c.boundingBox())!;
  const frame = calculateCameraFrame(bounds, 35, rect.width / rect.height);
  const camera = new PerspectiveCamera(35, rect.width / rect.height, frame.near, frame.far);
  camera.up.set(0, 0, 1); camera.position.copy(frame.position); camera.lookAt(frame.center); camera.updateMatrixWorld(true);
  const ndc = world.clone().project(camera);
  return { x: rect.x + (ndc.x + 1) * rect.width / 2, y: rect.y + (1 - ndc.y) * rect.height / 2 };
}
export async function goTo(page: Page, name: string) { await step(page, name).click(); await expect(step(page, name)).toHaveAttribute('aria-current', 'step'); }
export async function edit(page: Page, label: string, value: string) { await field(page, label).fill(value); await field(page, label).press('Enter'); await ready(page); }
export async function download(page: Page, name: string) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name, exact: true }).click();
  const file = await pending;
  return { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) };
}
export async function importFile(page: Page, contents: string) {
  const pending = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import design', exact: true }).click();
  await (await pending).setFiles({ name: 'design.formbox.json', mimeType: 'application/json', buffer: Buffer.from(contents) });
}
