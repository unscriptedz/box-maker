import { expect, test, type Page } from '@playwright/test';
import { goTo, openBox, openMoreSettings, ready } from './box-helpers';

/** Every visible number setting on the current step, with More settings open, has an explanation. */
async function expectExplained(page: Page, where: string) {
  await openMoreSettings(page);
  const controls = page.locator('#model-settings .precision-control:visible');
  expect(await controls.count(), where).toBeGreaterThan(0);
  await expect(page.locator('#model-settings .precision-control:visible:not(:has(.info-tip))'), where).toHaveCount(0);
  for (const tip of await page.locator('#model-settings .box-step:not([hidden]) .info-tip-bubble').allTextContents()) expect(tip.trim().length, where).toBeGreaterThan(20);
}

test('every model setting on every step explains itself', async ({ page }) => {
  await openBox(page);
  await expectExplained(page, 'Size');
  await goTo(page, 'Compartments');
  await expectExplained(page, 'Compartments');
  await goTo(page, 'Front');
  for (const style of ['Block letters', 'Plaque']) {
    await page.getByRole('radio', { name: style, exact: true }).check();
    await ready(page);
    await expectExplained(page, `Front: ${style}`);
  }
});

test('hovering a setting name shows its explanation, and the field describes it to screen readers', async ({ page }) => {
  await openBox(page);
  await goTo(page, 'Front');
  await page.getByRole('radio', { name: 'Block letters', exact: true }).check();
  await ready(page);
  await openMoreSettings(page);
  const tip = page.locator('#model-settings .info-tip').filter({ has: page.locator('.info-tip-term', { hasText: /^Letter lift$/ }) });
  const term = tip.locator('.info-tip-term');
  const bubble = tip.locator('.info-tip-bubble');
  await expect(tip).toHaveCount(1);
  await expect(bubble).toBeHidden();
  await term.hover();
  await expect(bubble).toBeVisible();
  await expect(bubble).toContainText('stand on the desk');
  await page.mouse.move(0, 0);
  await expect(bubble).toBeHidden();
  await expect(page.getByRole('textbox', { name: 'Letter lift', exact: true })).toHaveAccessibleDescription(/stand on the desk/);
  // Touch and keyboard users see it while the field has focus.
  await page.getByRole('textbox', { name: 'Letter lift', exact: true }).focus();
  await expect(bubble).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveAccessibleDescription(/capital/i);
  await expect(page.getByRole('combobox', { name: 'Font', exact: true })).toHaveAccessibleDescription(/.{20}/);
  await expect(page.getByRole('radiogroup', { name: 'Front' })).toHaveAccessibleDescription(/.{20}/);
});
