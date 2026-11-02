import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { calculateCameraFrame } from '../src/components/camera-framing';
import { inspectStl } from '../tests/helpers/inspect-stl';

const stl = (page: Page) => page.getByRole('button', { name: 'Export STL', exact: true });
const canvas = (page: Page) => page.getByRole('img', { name: /Interactive 3D view of the CAD storage organiser/ });
async function open(page: Page) {
  await page.setViewportSize({ width: 1500, height: 1050 });
  await page.goto('/'); await expect(stl(page)).toBeEnabled();
  await page.getByRole('combobox', { name: 'Design type' }).selectOption('storage-organiser');
  await expect(stl(page)).toBeEnabled();
  await expect(canvas(page)).toHaveAttribute('aria-busy', 'false');
}
async function download(page: Page, name = 'Export STL') {
  await expect(stl(page)).toBeEnabled();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name, exact: true }).click();
  return readFile((await (await pending).path())!);
}
/** Project physical top-face points through the documented default fitted view. */
async function project(page: Page, world: Vector3) {
  const c = canvas(page);
  await c.scrollIntoViewIfNeeded();
  const rect = await c.boundingBox();
  if (!rect) throw new Error('Missing canvas');
  const frame = calculateCameraFrame(new Box3(new Vector3(-90, -60, 0), new Vector3(90, 60, 35)), 35, rect.width / rect.height);
  const camera = new PerspectiveCamera(35, rect.width / rect.height, frame.near, frame.far);
  camera.up.set(0, 0, 1); camera.position.copy(frame.position); camera.lookAt(frame.center); camera.updateMatrixWorld(true);
  const ndc = world.clone().project(camera);
  return { x: rect.x + (ndc.x + 1) * rect.width / 2, y: rect.y + (1 - ndc.y) * rect.height / 2 };
}

test('select and drag physical 3D walls, update the layout, and undo exact printable geometry', async ({ page }) => {
  await open(page);
  const original = await download(page);
  const wall = page.getByRole('slider', { name: 'Column divider 1', exact: true });
  const before = Number(await wall.getAttribute('aria-valuenow'));
  const start = await project(page, new Vector3(before - 87.6, -25, 35));
  const end = await project(page, new Vector3(before - 87.6 + 12, -25, 35));
  await page.mouse.move(start.x, start.y); await page.mouse.down();
  await expect(page.getByRole('group', { name: 'Selected 3D divider' })).toContainText('Column divider 1');
  await expect(stl(page)).toBeDisabled();
  await page.mouse.move(end.x, end.y, { steps: 15 }); await page.mouse.up();
  await expect(stl(page)).toBeEnabled();
  expect(Number(await wall.getAttribute('aria-valuenow'))).toBeCloseTo(before + 12, 1);
  const edited = await download(page); inspectStl(edited);
  expect(edited.equals(original)).toBe(false);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(wall).toHaveAttribute('aria-valuenow', String(before));
  expect(await download(page)).toEqual(original);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  expect(await download(page)).toEqual(edited);
  await page.screenshot({ path: 'test-results/organiser-3d-editing.png', fullPage: true });
});

test('3D row dragging cancels with Escape and camera movement preserves CAD', async ({ page }) => {
  await open(page);
  const original = await download(page);
  const row = page.getByRole('slider', { name: 'Row divider 1', exact: true });
  const before = Number(await row.getAttribute('aria-valuenow'));
  const start = await project(page, new Vector3(-50, before - 57.6, 35));
  const end = await project(page, new Vector3(-50, before - 57.6 + 10, 35));
  await page.mouse.move(start.x, start.y); await page.mouse.down();
  await expect(page.getByRole('group', { name: 'Selected 3D divider' })).toContainText('Row divider 1');
  await page.mouse.move(end.x, end.y, { steps: 10 });
  expect(Number(await row.getAttribute('aria-valuenow'))).toBeGreaterThan(before);
  await page.keyboard.press('Escape'); await page.mouse.up();
  expect(await download(page)).toEqual(original);
  await page.getByRole('button', { name: 'Deselect divider' }).click();
  await page.getByRole('button', { name: 'Move view', exact: true }).click();
  const beforePan = (await canvas(page).screenshot()).toString('base64');
  const box = await canvas(page).boundingBox(); if (!box) throw new Error('Missing canvas');
  const x = box.x + box.width * .5, y = box.y + box.height * .6;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 60, y + 25, { steps: 10 }); await page.mouse.up();
  await expect(canvas(page)).toHaveAttribute('aria-busy', 'false');
  expect((await canvas(page).screenshot()).toString('base64')).not.toBe(beforePan);
  expect(await download(page)).toEqual(original);
  await page.getByRole('button', { name: 'Rotate view', exact: true }).click();
  await page.keyboard.down('Alt');
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 50, y - 25, { steps: 10 }); await page.mouse.up();
  await page.keyboard.up('Alt');
  await expect(canvas(page)).toHaveAttribute('aria-busy', 'false');
  expect(await download(page)).toEqual(original);
  // Pick a visible wall in the moved/rotated camera, without resetting the view.
  const moved = await canvas(page).boundingBox(); if (!moved) throw new Error('Missing canvas');
  let hit: { x: number; y: number } | null = null;
  for (let dy = moved.height * .45; dy < moved.height - 75 && !hit; dy += 14) {
    for (let dx = moved.width * .2; dx < moved.width * .8; dx += 14) {
      await page.mouse.move(moved.x + dx, moved.y + dy);
      if (await canvas(page).evaluate((node) => node.style.cursor === 'grab')) { hit = { x: moved.x + dx, y: moved.y + dy }; break; }
    }
  }
  expect(hit).not.toBeNull();
  await page.mouse.move(hit!.x, hit!.y); await page.mouse.down();
  await expect(page.getByRole('group', { name: 'Selected 3D divider' })).toBeVisible();
  await page.mouse.move(hit!.x + 25, hit!.y - 18, { steps: 8 }); await page.mouse.up();
  const movedWall = await download(page); inspectStl(movedWall);
  expect(movedWall.equals(original)).toBe(false);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await download(page)).toEqual(original);
  await page.getByRole('button', { name: 'Reset view', exact: true }).click();
  await expect(canvas(page)).toHaveAttribute('aria-busy', 'false');
  // Editing remains usable after camera manipulation and a reset.
  const again = await project(page, new Vector3(-50, before - 57.6, 35));
  await page.mouse.click(again.x, again.y);
  await page.getByRole('button', { name: 'Move divider backward' }).click();
  await expect(stl(page)).toBeEnabled();
  expect(Number(await row.getAttribute('aria-valuenow'))).toBeCloseTo(before + 1, 8);
});

test('touch can drag a visible 3D divider in the narrow workspace', async ({ page, context }) => {
  await open(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await canvas(page).scrollIntoViewIfNeeded();
  await expect(canvas(page)).toHaveAttribute('aria-busy', 'false');
  const wall = page.getByRole('slider', { name: 'Column divider 1', exact: true });
  const before = Number(await wall.getAttribute('aria-valuenow'));
  const start = await project(page, new Vector3(before - 87.6, -25, 35));
  const end = await project(page, new Vector3(before - 87.6 + 10, -25, 35));
  const client = await context.newCDPSession(page);
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  await expect(page.getByRole('group', { name: 'Selected 3D divider' })).toContainText('Column divider 1');
  for (let step = 1; step <= 8; step++) {
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x + (end.x - start.x) * step / 8, y: start.y + (end.y - start.y) * step / 8 }] });
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(stl(page)).toBeEnabled();
  // Touch coordinates are quantised to screen pixels by Chromium/CDP on Windows.
  expect(Number(await wall.getAttribute('aria-valuenow')) - before).toBeGreaterThan(8);
  expect(Number(await wall.getAttribute('aria-valuenow')) - before).toBeLessThan(12);
  inspectStl(await download(page));
});

test('on-wall plus/minus adds and removes the selected divider without shifting existing walls', async ({ page }) => {
  await open(page);
  const original = await download(page);
  const wall = page.getByRole('slider', { name: 'Column divider 1', exact: true });
  const before = Number(await wall.getAttribute('aria-valuenow'));
  const other = Number(await page.getByRole('slider', { name: 'Column divider 2', exact: true }).getAttribute('aria-valuenow'));
  const start = await project(page, new Vector3(before - 87.6, -25, 35));
  await page.mouse.click(start.x, start.y);
  const actions = page.getByRole('group', { name: 'Actions on selected wall' });
  await expect(actions).toBeVisible();
  await actions.getByRole('button', { name: 'Add parallel divider', exact: true }).click();
  await expect(stl(page)).toBeEnabled();
  await expect(page.getByRole('textbox', { name: 'Columns', exact: true })).toHaveValue('4');
  const positions = await page.locator('[data-divider^="column-"]').evaluateAll((walls) => walls.map((wall) => Number(wall.getAttribute('aria-valuenow'))));
  expect(positions).toContain(before); expect(positions).toContain(other);
  const added = await download(page); inspectStl(added); expect(added.equals(original)).toBe(false);
  await actions.getByRole('button', { name: 'Remove selected divider', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Columns', exact: true })).toHaveValue('3');
  expect(await download(page)).toEqual(original);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await download(page)).toEqual(added);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  expect(await download(page)).toEqual(original);
});

test('each side has an independent vertical handle, undo, persistent JSON and printable stepped corners', async ({ page }) => {
  await open(page);
  const original = await download(page);
  const front = await project(page, new Vector3(0, -60, 20));
  await page.mouse.click(front.x, front.y);
  const selected = page.getByRole('group', { name: 'Selected 3D side' });
  await expect(selected).toContainText('Front side');
  const grip = page.getByRole('button', { name: 'Drag side height', exact: true });
  const rect = await grip.boundingBox(); if (!rect) throw new Error('Missing height grip');
  const anchor = await project(page, new Vector3(0, -58.8, 35));
  const taller = await project(page, new Vector3(0, -58.8, 50));
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2); await page.mouse.down();
  await expect(stl(page)).toBeDisabled();
  await page.mouse.move(rect.x + rect.width / 2 + taller.x - anchor.x, rect.y + rect.height / 2 + taller.y - anchor.y, { steps: 12 });
  await page.mouse.up();
  await expect(stl(page)).toBeEnabled();
  const edited = await download(page); inspectStl(edited);
  const json = JSON.parse((await download(page, 'Export design JSON')).toString());
  // The grip is offset from the wall; perspective changes millimetres per pixel.
  const height = json.design.parameters.sideHeights.front;
  expect(height).toBeGreaterThan(48); expect(height).toBeLessThan(52);
  expect(json.design.parameters.sideHeights).toEqual({ front: height, back: 35, left: 35, right: 35 });
  expect(json.design.parameters.height).toBe(height);
  await page.screenshot({ path: 'test-results/organiser-side-height.png', fullPage: true });
  const right = await project(page, new Vector3(90, -20, 20));
  await page.mouse.click(right.x, right.y);
  await expect(selected).toContainText('Right side');
  await page.getByRole('button', { name: 'Raise selected side', exact: true }).click({ modifiers: ['Shift'] });
  const both = await download(page); inspectStl(both);
  const bothJson = JSON.parse((await download(page, 'Export design JSON')).toString());
  expect(bothJson.design.parameters.sideHeights).toEqual({ front: height, back: 35, left: 35, right: 45 });
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await download(page)).toEqual(edited);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await download(page)).toEqual(original);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  expect(await download(page)).toEqual(edited);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  expect(await download(page)).toEqual(both);
  await expect(page.getByText('Saved on this device', { exact: true })).toBeVisible();
  await page.reload(); await expect(stl(page)).toBeEnabled();
  const loaded = JSON.parse((await download(page, 'Export design JSON')).toString());
  expect(loaded.design.parameters.sideHeights).toEqual(bothJson.design.parameters.sideHeights);
  // Editable import also retains every side and the resulting STL.
  const pending = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import design', exact: true }).click();
  await (await pending).setFiles({ name: 'stepped.formbox.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bothJson)) });
  await expect(page.getByRole('dialog')).toContainText('Side heights');
  await page.getByRole('dialog').getByRole('button', { name: 'Import design', exact: true }).click();
  expect(await download(page)).toEqual(both);
});

test('touch height handles work on narrow screens and cancellation restores the solid', async ({ page, context }) => {
  await open(page);
  const original = await download(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await canvas(page).scrollIntoViewIfNeeded();
  await expect(canvas(page)).toHaveAttribute('aria-busy', 'false');
  const front = await project(page, new Vector3(0, -60, 20));
  const client = await context.newCDPSession(page);
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [front] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.getByRole('group', { name: 'Selected 3D side' })).toContainText('Front side');
  const grip = page.getByRole('button', { name: 'Drag side height', exact: true });
  const box = await grip.boundingBox(); if (!box) throw new Error('Missing touch height grip');
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await expect(stl(page)).toBeDisabled();
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x, y: point.y - 22 }] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  expect(await download(page)).toEqual(original);
  // Download scrolls the view out of sight; bring the actual handle back.
  await grip.scrollIntoViewIfNeeded(); await expect(canvas(page)).toHaveAttribute('aria-busy', 'false');
  const again = await grip.boundingBox(); if (!again) throw new Error('Missing touch height grip');
  const start = { x: again.x + again.width / 2, y: again.y + again.height / 2 };
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x, y: start.y - 22 }] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(stl(page)).toBeEnabled();
  const json = JSON.parse((await download(page, 'Export design JSON')).toString());
  expect(json.design.parameters.sideHeights.front).toBeGreaterThan(35);
  expect(json.design.parameters.sideHeights.back).toBe(35);
  inspectStl(await download(page));
  await page.screenshot({ path: 'test-results/organiser-side-height-mobile.png', fullPage: true });
});

test('make walls the same height copies the selected outer side in one undoable action from either control', async ({ page }) => {
  await open(page);
  const original = await download(page);
  const settingsButton = page.getByRole('complementary', { name: 'Organiser settings' }).getByRole('button', { name: 'Make walls the same height', exact: true });
  // Not offered until an outer side is selected, rather than shown disabled.
  await expect(settingsButton).toBeHidden();
  const front = await project(page, new Vector3(0, -60, 20));
  await page.mouse.click(front.x, front.y);
  await page.getByRole('button', { name: 'Lower selected side', exact: true }).click({ modifiers: ['Shift'] });
  const lowered = await download(page); inspectStl(lowered);
  expect(lowered.equals(original)).toBe(false);
  await expect(settingsButton).toBeEnabled();
  const liveButton = page.getByRole('group', { name: 'Selected 3D side' }).getByRole('button', { name: 'Make walls the same height', exact: true });
  await liveButton.click();
  const matched = await download(page); inspectStl(matched);
  expect(inspectStl(matched).size[2]).toBeCloseTo(25, 4);
  await expect(liveButton).toBeDisabled();
  await expect(settingsButton).toBeDisabled();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await download(page)).toEqual(lowered);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  expect(await download(page)).toEqual(matched);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(stl(page)).toBeEnabled();
  const width = page.getByRole('textbox', { name: 'Width', exact: true });
  await width.fill('-');
  await expect(settingsButton).toBeDisabled(); await expect(stl(page)).toBeDisabled();
  await width.fill('120'); await width.press('Enter');
  await expect(settingsButton).toBeEnabled();
  await settingsButton.click();
  expect(await download(page)).toEqual(matched);
  const json = JSON.parse((await download(page, 'Export design JSON')).toString());
  expect(json.design.parameters.height).toBe(25);
  expect(json.design.parameters.sideHeights).toBeUndefined();
  expect(json.design.parameters.layout.heightMode).toBe('tray');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(stl(page)).toBeEnabled();
  const back = await project(page, new Vector3(0, 58.8, 35));
  await page.mouse.click(back.x, back.y);
  await expect(page.getByRole('group', { name: 'Selected 3D side' })).toContainText('Back side');
  await settingsButton.click();
  expect(await download(page)).toEqual(original);
});

test('3D side steps store exact decimals: 43.7 + 0.1 shows 43.8, not 43.800000000000004', async ({ page }) => {
  await open(page);
  const height = page.getByRole('textbox', { name: 'Height', exact: true });
  await height.fill('43.7'); await height.press('Enter');
  await expect(stl(page)).toBeEnabled();
  expect(43.7 + 0.1).toBe(43.800000000000004);
  const front = await project(page, new Vector3(0, -60, 20));
  await page.mouse.click(front.x, front.y);
  await expect(page.getByRole('group', { name: 'Selected 3D side' })).toContainText('Front side');
  await page.getByRole('button', { name: 'Raise selected side', exact: true }).click({ modifiers: ['Alt'] });
  await expect(height).toHaveValue('43.8');
  const json = JSON.parse((await download(page, 'Export design JSON')).toString());
  expect(json.design.parameters.sideHeights.front).toBe(43.8);
  expect(json.design.parameters.height).toBe(43.8);
  inspectStl(await download(page));
  // Typed precision is never rounded.
  await height.fill('43.456789'); await height.press('Enter');
  await expect(stl(page)).toBeEnabled();
  expect(JSON.parse((await download(page, 'Export design JSON')).toString()).design.parameters.height).toBe(43.456789);
});

test('live width and length handles resize the footprint, preserve heights, and undo exact STL geometry', async ({ page }) => {
  await open(page);
  const original = await download(page);
  const front = await project(page, new Vector3(0, -60, 20));
  await page.mouse.click(front.x, front.y);
  const widthGrip = page.getByRole('button', { name: 'Drag tray width', exact: true });
  const rect = await widthGrip.boundingBox(); if (!rect) throw new Error('Missing width handle');
  const anchor = await project(page, new Vector3(0, -58.8, 35));
  const inward = await project(page, new Vector3(0, -48.8, 35));
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2); await page.mouse.down();
  await expect(stl(page)).toBeDisabled();
  await page.mouse.move(rect.x + rect.width / 2 + inward.x - anchor.x, rect.y + rect.height / 2 + inward.y - anchor.y, { steps: 12 });
  await page.mouse.up();
  const width = Number(await page.getByRole('textbox', { name: 'Width', exact: true }).inputValue());
  expect(width).toBeLessThan(120); expect(width).toBeGreaterThan(85);
  const editedWidth = await download(page); inspectStl(editedWidth);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await download(page)).toEqual(original);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  expect(await download(page)).toEqual(editedWidth);
  // Escape cancels a second gesture without leaving a stale exportable mesh.
  const again = await widthGrip.boundingBox(); if (!again) throw new Error('Missing width handle');
  await page.mouse.move(again.x + again.width / 2, again.y + again.height / 2); await page.mouse.down();
  await page.mouse.move(again.x + again.width / 2 + 25, again.y + again.height / 2 - 15, { steps: 6 });
  await page.keyboard.press('Escape'); await page.mouse.up();
  expect(await download(page)).toEqual(editedWidth);
  const right = await project(page, new Vector3(90, -15, 20));
  await page.mouse.click(right.x, right.y);
  const lengthGrip = page.getByRole('button', { name: 'Drag tray length', exact: true });
  const lengthBox = await lengthGrip.boundingBox(); if (!lengthBox) throw new Error('Missing length handle');
  const start = await project(page, new Vector3(88.8, 0, 35));
  const outward = await project(page, new Vector3(98.8, 0, 35));
  await page.mouse.move(lengthBox.x + lengthBox.width / 2, lengthBox.y + lengthBox.height / 2); await page.mouse.down();
  await page.mouse.move(lengthBox.x + lengthBox.width / 2 + outward.x - start.x, lengthBox.y + lengthBox.height / 2 + outward.y - start.y, { steps: 12 });
  await page.mouse.up();
  const json = JSON.parse((await download(page, 'Export design JSON')).toString());
  const p = json.design.parameters;
  expect(p.length).toBeGreaterThan(180); expect(p.width).toBe(width);
  expect(p.height).toBe(35); expect(p.floorThickness).toBe(2.4); expect(p.wallThickness).toBe(2.4);
  expect(p.layout.rows).toBe(2); expect(p.layout.columns).toBe(3); expect(p.sideHeights).toBeUndefined();
  const metrics = inspectStl(await download(page));
  expect(metrics.size[0]).toBeCloseTo(p.length, 4); expect(metrics.size[1]).toBeCloseTo(p.width, 4);
  await page.screenshot({ path: 'test-results/organiser-live-resize.png', fullPage: true });
});

test('touch can resize the tray with the horizontal wall handle', async ({ page, context }) => {
  await open(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await canvas(page).scrollIntoViewIfNeeded(); await expect(canvas(page)).toHaveAttribute('aria-busy', 'false');
  const front = await project(page, new Vector3(0, -60, 20));
  await page.mouse.click(front.x, front.y);
  const grip = page.getByRole('button', { name: 'Drag tray width', exact: true });
  const box = await grip.boundingBox(); if (!box) throw new Error('Missing resize handle');
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const client = await context.newCDPSession(page);
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await expect(stl(page)).toBeDisabled();
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x, y: point.y - 18 }] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const json = JSON.parse((await download(page, 'Export design JSON')).toString());
  expect(json.design.parameters.width).toBeLessThan(120);
  expect(json.design.parameters.length).toBe(180); expect(json.design.parameters.height).toBe(35);
  inspectStl(await download(page));
});
