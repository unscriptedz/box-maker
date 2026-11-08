import { expect, test, type Locator } from '@playwright/test';
import { field, openBox } from './box-helpers';

type Rgba = [number, number, number, number];
const luminance = ([r, g, b]: Rgba) => {
  const [lr, lg, lb] = [r, g, b].map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
};
const contrast = (a: Rgba, b: Rgba) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

/** The text and background colours an element is actually drawn in, after its
 * colour alpha and its (and its ancestors') opacity blend it into what lies behind. */
async function renderedColours(locator: Locator): Promise<{ text: Rgba; background: Rgba }> {
  return locator.evaluate((element) => {
    const parse = (colour: string): [number, number, number, number] => {
      const values = colour.match(/[\d.]+/g)!.map(Number);
      return [values[0], values[1], values[2], values[3] ?? 1];
    };
    const mix = (top: number[], bottom: number[], alpha: number): [number, number, number, number] =>
      [0, 1, 2].map((i) => top[i] * alpha + bottom[i] * (1 - alpha)).concat(1) as [number, number, number, number];
    const backgroundOf = (from: Element | null): [number, number, number, number] => {
      for (let node = from; node; node = node.parentElement) {
        const colour = parse(getComputedStyle(node).backgroundColor);
        if (colour[3] > 0) return colour;
      }
      return [255, 255, 255, 1];
    };
    let opacity = 1;
    for (let node: Element | null = element; node; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
    const behind = backgroundOf(element.parentElement);
    const ownBackground = parse(getComputedStyle(element).backgroundColor);
    const background = ownBackground[3] > 0 ? mix(ownBackground, behind, ownBackground[3]) : behind;
    const colour = parse(getComputedStyle(element).color);
    const text = mix(colour, background, colour[3]);
    return { text: mix(text, behind, opacity), background: mix(background, behind, opacity) };
  });
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the ${colorScheme} theme is black and white with readable text`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await openBox(page);
    await expect(page).toHaveTitle("Script's Boxes");
    await expect(page.getByRole('link', { name: "Script's Boxes home" })).toBeVisible();
    const [background, text, primary] = await page.evaluate(() => {
      const style = getComputedStyle(document.body);
      const button = getComputedStyle(document.querySelector('.button-primary')!);
      return [style.backgroundColor, style.color, button.backgroundColor];
    });
    const rgb = (colour: string) => colour.match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number) as unknown as Rgba;
    for (const colour of [background, text, primary]) {
      const [r, g, b] = rgb(colour);
      expect(Math.max(r, g, b) - Math.min(r, g, b), colour).toBeLessThanOrEqual(8);
    }
    expect(contrast(rgb(background), rgb(text))).toBeGreaterThanOrEqual(4.5);

    // The primary button's label is readable on it.
    const next = await renderedColours(page.getByRole('button', { name: 'Next', exact: true }));
    expect(contrast(next.text, next.background), 'Next button').toBeGreaterThanOrEqual(4.5);

    // A disabled button stays readable: Back is disabled on the first step.
    const back = page.getByRole('button', { name: 'Back', exact: true });
    await expect(back).toBeDisabled();
    const disabled = await renderedColours(back);
    expect(contrast(disabled.text, disabled.background), 'disabled Back button').toBeGreaterThanOrEqual(4.5);

    // Error text is readable on its panel.
    await field(page, 'Width').fill('11');
    const error = page.locator('[data-setting="width"] .field-error');
    await expect(error).toBeVisible();
    const errorColours = await renderedColours(error);
    expect(contrast(errorColours.text, errorColours.background), 'error text').toBeGreaterThanOrEqual(4.5);
  });
}
