import { expect, test, type Page } from '@playwright/test';
import { gridToSpaces } from '../src/generators/box/spaces';
import { field, goTo, moreSettings, openBox, ready, step } from './box-helpers';

const wall = (page: Page, n: number) => page.getByRole('slider', { name: `Wall ${n}`, exact: true });
const sizes = (page: Page) => page.getByTestId(/^space-size-/);
const value = async (page: Page, n: number) => Number(await wall(page, n).getAttribute('aria-valuenow'));
const decimal = (n: number) => String(Number(n.toFixed(6)));
/** Drag a plan wall by its round handle, optionally holding a modifier key. */
async function dragWall(page: Page, n: number, dx: number, dy: number, modifier?: 'Shift') {
  const handle = wall(page, n).locator('circle');
  await handle.scrollIntoViewIfNeeded();
  const b = (await handle.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  if (modifier) await page.keyboard.down(modifier);
  await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy, { steps: 12 });
  await expect(page.getByTestId('drag-sizes')).toBeVisible();
  await page.mouse.up();
  if (modifier) await page.keyboard.up(modifier);
  await ready(page);
}

test('split a space, drag the new wall with 1 mm and 5 mm snapping, then remove it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openBox(page);
  await goTo(page, 'Compartments');
  await expect(sizes(page)).toHaveCount(6);
  await page.getByRole('button', { name: 'Split space 1 into front and back' }).click();
  await ready(page);
  await expect(sizes(page)).toHaveCount(7);
  const equal = await value(page, 4);
  // About 3 px per mm at this size: both drags stay inside the wall's limits and well past the 1.5 mm equal snap.
  await dragWall(page, 4, 0, -40);
  expect(await value(page, 4)).toBeGreaterThan(equal + 1.5);
  expect(Number.isInteger(await value(page, 4))).toBe(true);
  await dragWall(page, 4, 0, 25, 'Shift');
  expect((await value(page, 4)) % 5).toBe(0);
  await page.getByRole('button', { name: 'Remove wall 4' }).click();
  await ready(page);
  await expect(sizes(page)).toHaveCount(6);
});
test('arrow keys move a wall 1 mm, Shift 5 mm, and Undo reverses each move', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Compartments');
  const start = await value(page, 1);
  await wall(page, 1).focus();
  await page.keyboard.press('ArrowRight');
  await expect(wall(page, 1)).toHaveAttribute('aria-valuenow', decimal(start + 1));
  await page.keyboard.press('Shift+ArrowRight');
  await expect(wall(page, 1)).toHaveAttribute('aria-valuenow', decimal(start + 6));
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(wall(page, 1)).toHaveAttribute('aria-valuenow', decimal(start + 1));
});
test('Make equal evens out moved walls and the plan shows each space size', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Compartments');
  await wall(page, 1).focus();
  await page.keyboard.press('Shift+ArrowLeft');
  await page.getByRole('button', { name: 'Make equal' }).click();
  await ready(page);
  const sizes = await page.getByTestId(/space-size-/).allTextContents();
  expect(new Set(sizes).size).toBe(1);
});
test('the 40th space disables splitting', async ({ page }) => {
  const box = {
    origin: 'box', shape: { outline: 'rectangle', cornerRadius: 12, polygonSides: 6 }, width: 500, depth: 500, height: 35, wallThickness: 2.4, floorThickness: 2.4,
    spaces: gridToSpaces(Array.from({ length: 38 }, (_, i) => 12 * (i + 1)), []),   // 39 spaces in one row
    dividers: { thickness: 1.8, height: 25, heightMode: 'tray' }, label: { text: '', mode: 'raised', size: 10, depth: 0.8 }, front: { style: 'none' },
  };
  await openBox(page, { 'formbox.box-draft.v1': JSON.stringify({ version: 1, name: '39 spaces', parameters: box, id: null }) });
  await goTo(page, 'Compartments');
  await page.getByRole('button', { name: 'Split space 39 into front and back' }).click();
  await ready(page);
  await expect(sizes(page)).toHaveCount(40);
  await expect(page.locator('[aria-label^="Split space"]:not([aria-disabled="true"])')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Split space 1 into left and right' })).toHaveAttribute('title', 'A box can have at most 40 spaces.');
});
test('a polygon box skips Compartments', async ({ page }) => {
  await openBox(page);
  await page.getByRole('radio', { name: 'Polygon' }).check();
  await expect(step(page, 'Compartments')).toBeDisabled();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(step(page, 'Download')).toHaveAttribute('aria-current', 'step');
});
test('Compartments shows Divider thickness, with the divider height under More settings', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Compartments');
  await expect(page.locator('#model-settings')).toContainText('6 spaces');
  await expect(field(page, 'Divider thickness')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Match the rim/ })).toBeHidden();
  await moreSettings(page).locator('summary').click();
  await expect(page.getByRole('checkbox', { name: /Match the rim/ })).toBeChecked();
  await expect(field(page, 'Divider height')).toHaveCount(0);
  await page.getByRole('checkbox', { name: /Match the rim/ }).uncheck();
  await expect(field(page, 'Divider height')).toBeVisible();
  await ready(page);
});
test('the plan stays readable on desktop and mobile', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Compartments');
  for (const width of [1600, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), String(width)).toBe(true);
    await expect(sizes(page)).toHaveCount(6);
    await expect(wall(page, 1)).toBeVisible();
    await expect(page.locator('.layout-edit-tools')).toHaveCSS('display', 'flex');
  }
  await page.screenshot({ path: 'test-results/box-plan-mobile.png', fullPage: true });
});
test('Escape cancels a wall drag and keeps Redo; Undo waits until the drag ends', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openBox(page);
  await goTo(page, 'Compartments');
  const start = await value(page, 1);
  await wall(page, 1).focus();
  await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(wall(page, 1)).toHaveAttribute('aria-valuenow', decimal(start));
  const handle = wall(page, 1).locator('circle');
  const b = (await handle.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 40, b.y + b.height / 2, { steps: 8 });
  await expect(page.getByTestId('drag-sizes')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(wall(page, 1)).toHaveAttribute('aria-valuenow', decimal(start));
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(wall(page, 1)).toHaveAttribute('aria-valuenow', decimal(start + 1));
  await ready(page);
});
