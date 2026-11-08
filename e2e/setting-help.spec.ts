import { expect, test, type Page } from '@playwright/test';

async function open(page: Page, type: string) {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Design type' }).selectOption(type);
  await expect(page.locator('#model-settings')).toBeVisible();
}

test('every model setting in every design type explains itself', async ({ page }) => {
  for (const type of ['storage-box', 'storage-organiser', 'name-organiser']) {
    await open(page, type);
    if (type === 'storage-box') {
      // The box keeps its text settings on a second tab.
      const settings = page.locator('#model-settings .precision-control:visible');
      expect(await settings.count()).toBeGreaterThan(0);
      await expect(page.locator('#model-settings .precision-control:visible:not(:has(.info-tip))')).toHaveCount(0);
      await page.getByRole('tab', { name: 'Personalize' }).click();
    }
    const controls = page.locator('#model-settings .precision-control:visible');
    expect(await controls.count(), type).toBeGreaterThan(0);
    await expect(page.locator('#model-settings .precision-control:visible:not(:has(.info-tip))'), type).toHaveCount(0);
    for (const tip of await page.locator('#model-settings .info-tip-bubble').allTextContents()) expect(tip.trim().length, type).toBeGreaterThan(20);
  }
});

test('hovering a setting name shows its explanation, and the field describes it to screen readers', async ({ page }) => {
  await open(page, 'name-organiser');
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
  await expect(page.getByRole('radiogroup', { name: 'Tray length' })).toHaveAccessibleDescription(/.{20}/);
});
