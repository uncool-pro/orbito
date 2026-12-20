// The tooltip of an icon button is Orbito's own, not the browser's `title`: it shows after a short rest of the pointer
// and at once for the keyboard, stands next to the button without covering it and inside the window, and goes with the
// pointer leaving, a click or Escape.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const tip = (page: Page) => page.locator('.pd-tip');
const drawerButton = (page: Page) => page.locator('.pd-top .pd-iconbtn').first();
const inspectorButton = (page: Page) => page.locator('.pd-top .pd-iconbtn').last();

const open = async (page: Page) => {
  await page.goto('/#/board/plants');
  await expect(page.locator('[data-pd-card][data-screen="plant-list"]').first()).toBeVisible();
  // the key listeners are on after the first paint
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
};

test.describe('tooltips of icon buttons', () => {
  test('rest on a button: its own tooltip shows next to it, and the browser title is gone', async ({ page }) => {
    await open(page);
    const button = inspectorButton(page);

    await button.hover();
    await expect(tip(page)).toHaveText(/Show or hide the inspector/);
    await expect(button).not.toHaveAttribute('title');
    // the button keeps its name for a screen reader
    await expect(button).toHaveAttribute('aria-label', 'Show or hide the inspector');

    const at = (await tip(page).boundingBox())!;
    const on = (await button.boundingBox())!;
    const window = page.viewportSize()!;

    // under the button, not over it; inside the window even at its right edge; never takes the pointer
    expect(at.y).toBeGreaterThanOrEqual(on.y + on.height);
    expect(at.x).toBeGreaterThanOrEqual(0);
    expect(at.x + at.width).toBeLessThanOrEqual(window.width);
    expect(await tip(page).evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
  });

  test('it goes with the pointer leaving, a click and Escape', async ({ page }) => {
    await open(page);
    const button = drawerButton(page);

    await button.hover();
    await expect(tip(page)).toBeVisible();
    await page.mouse.move(600, 400);
    await expect(tip(page)).toHaveCount(0);

    await button.hover();
    await expect(tip(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tip(page)).toHaveCount(0);

    // a click does its work and takes the tooltip with it, as the browser's own does (the pointer comes from outside again:
    // one that never left the button sends no new event)
    await page.mouse.move(600, 400);
    await button.hover();
    await expect(tip(page)).toBeVisible();
    await button.click();
    await expect(tip(page)).toHaveCount(0);
  });

  test('the keyboard gets it at once, on focus', async ({ page }) => {
    await open(page);
    await page.keyboard.press('Tab');
    await expect(drawerButton(page)).toBeFocused();
    await expect(tip(page)).toHaveText(/Show or hide the left panel/);
    // the next stop (the logo) has no tooltip, and the one of the button it left is gone
    await page.keyboard.press('Tab');
    await expect(tip(page)).toHaveCount(0);
  });

  test('the Play button of a card has it too', async ({ page }) => {
    await open(page);
    await page.locator('[data-pd-card][data-screen="plant-list"]').first().locator('.pd-card__play').hover();
    await expect(tip(page)).toHaveText('Start the prototype from this screen');
  });
});
