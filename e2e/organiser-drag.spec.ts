import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { inspectStl } from '../tests/helpers/inspect-stl';

const stl = (page: Page) => page.getByRole('button', { name: 'Export STL', exact: true });
const number = (page: Page, label: string) => page.getByRole('textbox', { name: label, exact: true });
const wall = (page: Page, label: string) => page.getByRole('slider', { name: label, exact: true });
async function open(page: Page) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await expect(stl(page)).toBeEnabled();
  await page.getByRole('combobox', { name: 'Design type' }).selectOption('storage-organiser');
  await expect(stl(page)).toBeEnabled();
}
async function bytes(page: Page, button = 'Export STL') {
  await expect(stl(page)).toBeEnabled();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: button, exact: true }).click();
  return readFile((await (await pending).path())!);
}
async function beginDrag(page: Page, label: string) {
  const handle = wall(page, label).locator('circle');
  await handle.scrollIntoViewIfNeeded();
  const bounds = await handle.boundingBox();
  if (!bounds) throw new Error('Missing divider handle');
  const x = bounds.x + bounds.width / 2, y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  return { x, y };
}
async function drag(page: Page, label: string, dx: number, dy: number) {
  const { x, y } = await beginDrag(page, label);
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.mouse.up();
}

test('dragging walls updates clear sizes, CAD and JSON; each gesture undoes once', async ({ page }) => {
  await open(page);
  const original = await bytes(page);
  const initialColumn = await wall(page, 'Column divider 1').getAttribute('aria-valuenow');
  const initialRow = await wall(page, 'Row divider 1').getAttribute('aria-valuenow');
  await drag(page, 'Column divider 1', 24, 0);
  const columnAfter = await wall(page, 'Column divider 1').getAttribute('aria-valuenow');
  expect(Number(columnAfter)).toBeGreaterThan(Number(initialColumn));
  await expect(page.getByTestId('compartment-clearance')).not.toHaveText('57.2 × 56.7 mm');
  await drag(page, 'Row divider 1', 0, -20);
  const rowAfter = await wall(page, 'Row divider 1').getAttribute('aria-valuenow');
  expect(Number(rowAfter)).toBeGreaterThan(Number(initialRow));
  const arranged = await bytes(page);
  inspectStl(arranged);
  expect(arranged.equals(original)).toBe(false);
  const json = JSON.parse((await bytes(page, 'Export design JSON')).toString());
  expect(json.design.parameters.layout.columnPositions[0]).toBe(Number(columnAfter));
  expect(json.design.parameters.layout.rowPositions[0]).toBe(Number(rowAfter));
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(wall(page, 'Row divider 1')).toHaveAttribute('aria-valuenow', initialRow!);
  await expect(wall(page, 'Column divider 1')).toHaveAttribute('aria-valuenow', columnAfter!);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(wall(page, 'Column divider 1')).toHaveAttribute('aria-valuenow', initialColumn!);
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
  expect(await bytes(page)).toEqual(original);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  expect(await bytes(page)).toEqual(arranged);
  const pending = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import design', exact: true }).click();
  await (await pending).setFiles({ name: 'arranged.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(json)) });
  await page.getByRole('dialog').getByRole('button', { name: 'Import design', exact: true }).click();
  expect(await bytes(page)).toEqual(arranged);
  await page.screenshot({ path: 'test-results/organiser-drag-desktop.png', fullPage: true });
});

test('Escape cancels dragging, preserves redo, and active gestures block exports', async ({ page }) => {
  await open(page);
  await drag(page, 'Column divider 1', 20, 0);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  const before = await bytes(page, 'Export design JSON');
  const { x, y } = await beginDrag(page, 'Row divider 1');
  await page.mouse.move(x, y - 20, { steps: 8 });
  // The model stays visible with no error while a drag is in progress.
  await expect(page.locator('.viewport-message[role="alert"]')).toHaveCount(0);
  await expect(page.locator('.three-host canvas')).toBeVisible();
  await expect(stl(page)).toBeDisabled();
  await expect(page.locator('#export-message')).toContainText('Release the divider');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await bytes(page, 'Export design JSON')).toEqual(before);
  await expect(page.getByRole('button', { name: 'Redo', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Top-down compartment layout' }).getByRole('button', { name: 'Make spaces equal', exact: true })).toBeEnabled();
  await drag(page, 'Column divider 1', 800, 0);
  inspectStl(await bytes(page));
  await expect(wall(page, 'Column divider 1')).toHaveAttribute('aria-valuenow', await wall(page, 'Column divider 1').getAttribute('aria-valuemax') as string);
  await page.getByRole('region', { name: 'Top-down compartment layout' }).getByRole('button', { name: 'Make spaces equal', exact: true }).click();
  await expect(page.getByTestId('compartment-clearance')).toHaveText('57.2 × 56.7 mm');
});

test('matching tray height follows height and floor changes, while custom heights stay fixed', async ({ page }) => {
  await open(page);
  const match = page.getByRole('checkbox', { name: /Match tray height/ });
  await expect(match).toBeChecked();
  await number(page, 'Height').fill('50');
  await number(page, 'Floor thickness').fill('3');
  await expect(stl(page)).toBeEnabled();
  await expect(page.locator('.layout-measurements')).toContainText('47 mm');
  inspectStl(await bytes(page));
  await match.uncheck();
  await expect(number(page, 'Divider height')).toHaveValue('47');
  await number(page, 'Divider height').fill('20');
  await number(page, 'Height').fill('60');
  await expect(number(page, 'Divider height')).toHaveValue('20');
  const json = JSON.parse((await bytes(page, 'Export design JSON')).toString());
  expect(json.design.parameters.layout).toMatchObject({ heightMode: 'custom', dividerHeight: 20 });
  await match.check();
  await expect(page.locator('.layout-measurements')).toContainText('57 mm');
  const linked = await bytes(page, 'Export design JSON');
  expect(JSON.parse(linked.toString()).design.parameters.layout.heightMode).toBe('tray');
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  await page.reload();
  await expect(match).toBeChecked();
  expect(await bytes(page, 'Export design JSON')).toEqual(linked);
});

test('touch dragging works in the narrow layout and keyboard nudges respect exact limits', async ({ page, context }) => {
  await open(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const control = wall(page, 'Column divider 1');
  const original = Number(await control.getAttribute('aria-valuenow'));
  await control.locator('circle').scrollIntoViewIfNeeded();
  const box = await control.locator('circle').boundingBox();
  if (!box) throw new Error('Missing touch handle');
  const client = await context.newCDPSession(page);
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 15, y }] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  expect(Number(await control.getAttribute('aria-valuenow'))).toBeGreaterThan(original);
  await expect(stl(page)).toBeEnabled();
  await control.focus();
  await control.press('Home');
  const minimum = Number(await control.getAttribute('aria-valuemin'));
  expect(Number(await control.getAttribute('aria-valuenow'))).toBe(minimum);
  await control.press('Alt+ArrowRight');
  expect(Number(await control.getAttribute('aria-valuenow'))).toBeCloseTo(minimum + .1, 8);
  inspectStl(await bytes(page));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('equal-spacing walls commit clean positions from keyboard, drag, undo and add, while unchanged STL stays identical', async ({ page }) => {
  await open(page);
  const original = await bytes(page);
  const json = async () => JSON.parse((await bytes(page, 'Export design JSON')).toString()).design.parameters.layout;
  const clean = (values: number[]) => values.every((value) => /^\d+(\.\d{1,9})?$/.test(String(value)));
  // The CAD formula gives 58.099999999999994; the accessible value is the exact centreline.
  await expect(wall(page, 'Column divider 1')).toHaveAttribute('aria-valuenow', '58.1');
  await expect(wall(page, 'Column divider 2')).toHaveAttribute('aria-valuenow', '117.1');
  await wall(page, 'Column divider 1').focus();
  await page.keyboard.press('ArrowRight');
  await expect(wall(page, 'Column divider 1')).toHaveAttribute('aria-valuenow', '59.1');
  expect((await json()).columnPositions).toEqual([59.1, 117.1]);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(wall(page, 'Column divider 1')).toHaveAttribute('aria-valuenow', '58.1');
  expect((await json()).columnPositions).toBeUndefined();
  expect(await bytes(page)).toEqual(original);
  await drag(page, 'Row divider 1', 0, -17);
  const rows = (await json()).rowPositions as number[];
  expect(rows).toHaveLength(1);
  expect(clean(rows)).toBe(true);
  await expect(wall(page, 'Row divider 1')).toHaveAttribute('aria-valuenow', String(rows[0]));
  inspectStl(await bytes(page));
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await bytes(page)).toEqual(original);
  await number(page, 'Columns').fill('4'); await number(page, 'Columns').press('Enter');
  await wall(page, 'Column divider 2').focus();
  await page.keyboard.press('Shift+ArrowLeft');
  const columns = (await json()).columnPositions as number[];
  expect(columns).toHaveLength(3);
  expect(clean(columns)).toBe(true);
});
