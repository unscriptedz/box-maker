import { expect, test, type Page } from '@playwright/test';
import { Vector3 } from 'three';
import { inspectStl } from '../tests/helpers/inspect-stl';
import { canvas, download, field, goTo, openBox, project, ready } from './box-helpers';

async function selectSide(page: Page, world: Vector3, handle: string) {
  await expect(canvas(page)).toHaveAttribute('aria-busy', 'false');
  const point = await project(page, world);
  await page.mouse.click(point.x, point.y);
  return page.getByRole('button', { name: handle, exact: true });
}
async function dragBy(page: Page, grip: Awaited<ReturnType<typeof selectSide>>, from: Vector3, to: Vector3, finish: 'up' | 'escape' | 'hold' = 'up') {
  const box = (await grip.boundingBox())!;
  const a = await project(page, from), b = await project(page, to);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + b.x - a.x, box.y + box.height / 2 + b.y - a.y, { steps: 12 });
  if (finish === 'hold') return;
  if (finish === 'escape') await page.keyboard.press('Escape');
  await page.mouse.up();
  await ready(page);
}

test('dragging the right edge handle widens the box and its label updates while dragging', async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 1050 });
  await openBox(page);
  const label = page.getByTestId('model-label-width');
  await expect(label).toHaveText('180 mm');
  const grip = await selectSide(page, new Vector3(90, -15, 20), 'Drag box width');
  await dragBy(page, grip, new Vector3(88.8, 0, 35), new Vector3(98.8, 0, 35), 'hold');
  await expect(label).not.toHaveText('180 mm');
  await page.mouse.up();
  await ready(page);
  const width = Number(await field(page, 'Width').inputValue());
  expect(width).toBeGreaterThan(180);
  expect(parseFloat((await label.textContent())!)).toBeCloseTo(width, 3);
  await goTo(page, 'Download');
  expect(inspectStl((await download(page, 'Export STL')).bytes).size[0]).toBeCloseTo(width, 4);
});
test('Escape cancels a resize and Undo reverses a finished one', async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 1050 });
  await openBox(page);
  const grip = await selectSide(page, new Vector3(0, -60, 20), 'Drag box depth');
  await dragBy(page, grip, new Vector3(0, -58.8, 35), new Vector3(0, -48.8, 35), 'escape');
  await expect(field(page, 'Depth')).toHaveValue('120');
  await dragBy(page, grip, new Vector3(0, -58.8, 35), new Vector3(0, -48.8, 35));
  expect(Number(await field(page, 'Depth').inputValue())).toBeLessThan(120);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(field(page, 'Depth')).toHaveValue('120');
});
test('touch can resize the box with the edge handle', async ({ page, context }) => {
  await openBox(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const grip = await selectSide(page, new Vector3(0, -60, 20), 'Drag box depth');
  const box = (await grip.boundingBox())!;
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const client = await context.newCDPSession(page);
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x, y: point.y - 18 }] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await ready(page);
  expect(Number(await field(page, 'Depth').inputValue())).toBeLessThan(120);
  await expect(field(page, 'Width')).toHaveValue('180');
});
test('the 3D view speaks of box edges, and the nudge buttons resize the box', async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 1050 });
  await openBox(page);
  await expect(page.locator('.viewport-help .gesture-desktop')).toContainText('Drag a box edge to resize · Alt-drag to rotate');
  await expect(page.locator('.viewport-help')).not.toContainText('divider');
  const grip = await selectSide(page, new Vector3(90, -15, 20), 'Drag box width');
  await expect(page.getByRole('button', { name: 'Make box taller', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Done resizing the box', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Deselect divider' })).toHaveCount(0);
  await dragBy(page, grip, new Vector3(88.8, 0, 35), new Vector3(89.8, 0, 35));
  const before = Number(await field(page, 'Width').inputValue());
  await page.getByRole('button', { name: 'Make box wider', exact: true }).click();
  await ready(page);
  expect(Number(await field(page, 'Width').inputValue())).toBeCloseTo(before + 1, 6);
  await expect(page.getByRole('button', { name: 'Make box narrower', exact: true })).toBeVisible();
});
test('a width too narrow for the spaces names the smallest width', async ({ page }) => {
  await openBox(page);
  await field(page, 'Width').fill('11');
  await expect(page.locator('[data-setting="width"] .field-error')).toContainText('11.927');
});
