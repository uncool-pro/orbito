import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// The compare screen gives the screens the whole room of the page: a phone screen goes side by side, a web screen one over
// the other (flip with ← → or Space), Fit / 100% / + / − zoom, and a screen bigger than its room scrolls.
const MOBILE = '/#/review/change%3Aux-audit/plant-detail-v2';
const WEB = '/#/review/change%3Adense-catalogue/admin-catalog-v2';

const open = async (page: Page, address: string) => {
  await page.goto(address);
  await expect(page.locator('.pd-review [data-pd-content]').first()).toBeAttached();
};
const visibleSide = (page: Page) => page.locator('.pd-review__side:not(.is-off)');
const frameOf = (page: Page, side: 'before' | 'after') =>
  page.locator(`.pd-review__side${side === 'after' ? '.is-latest' : ':not(.is-latest)'} .pd-review__frame`);

test.describe('the big compare', () => {
  test('a phone screen opens side by side, each side fitted to half the width, and Swap shows one at a time', async ({
    page,
  }) => {
    await open(page, MOBILE);
    await expect(page.getByRole('button', { name: 'Side by side' })).toHaveAttribute('aria-pressed', 'true');
    await expect(visibleSide(page)).toHaveCount(2);
    const stage = (await page.locator('.pd-review__stage').boundingBox())!;
    const before = (await frameOf(page, 'before').boundingBox())!;
    const after = (await frameOf(page, 'after').boundingBox())!;

    // before on the left half, after on the right half, the same size, and far bigger than the old 300 x 460 frame
    expect(before.x + before.width).toBeLessThanOrEqual(stage.x + stage.width / 2);
    expect(after.x).toBeGreaterThanOrEqual(stage.x + stage.width / 2);
    expect(Math.round(before.width)).toBe(Math.round(after.width));
    expect(before.height).toBeGreaterThan(460);

    await page.getByRole('button', { name: 'Swap' }).click();
    await expect(visibleSide(page)).toHaveCount(1);
    await expect(visibleSide(page)).toHaveClass(/is-latest/);
    await page.getByRole('button', { name: 'Before', exact: true }).click();
    await expect(visibleSide(page)).not.toHaveClass(/is-latest/);
  });

  test('a web screen opens in Swap, fitted to the whole width, and flips with the arrow keys and Space', async ({
    page,
  }) => {
    await open(page, WEB);
    await expect(page.getByRole('button', { name: 'Swap' })).toHaveAttribute('aria-pressed', 'true');
    await expect(visibleSide(page)).toHaveCount(1);
    await expect(visibleSide(page)).toHaveClass(/is-latest/);
    const stage = (await page.locator('.pd-review__stage').boundingBox())!;
    const frame = (await frameOf(page, 'after').boundingBox())!;

    // fitted to the room the stage has, not to a small frame
    expect(frame.width).toBeGreaterThan(stage.width * 0.5);
    expect(frame.height).toBeGreaterThan(stage.height * 0.7);
    expect(frame.width).toBeLessThanOrEqual(stage.width);
    expect(frame.height).toBeLessThanOrEqual(stage.height);

    await page.keyboard.press('ArrowLeft');
    await expect(visibleSide(page)).not.toHaveClass(/is-latest/);
    await page.keyboard.press('ArrowRight');
    await expect(visibleSide(page)).toHaveClass(/is-latest/);
    await page.keyboard.press('Space');
    await expect(visibleSide(page)).not.toHaveClass(/is-latest/);
    await page.keyboard.press('Space');
    await expect(visibleSide(page)).toHaveClass(/is-latest/);
    // the choice of mode is kept from one screen to the next of the change, and Side by side puts both on the page
    await page.getByRole('button', { name: 'Side by side' }).click();
    await expect(page.locator('.pd-review__side:not(.is-off)')).toHaveCount(2);
  });

  test('100% shows the screen at its real size and scrolls; Fit comes back; plus and minus zoom', async ({ page }) => {
    await open(page, WEB);
    await page.getByRole('button', { name: '100%', exact: true }).click();
    const frame = frameOf(page, 'after');

    await expect(frame).toHaveCSS('width', '1440px');
    await expect(frame).toHaveCSS('height', '900px');
    // the screen is bigger than its room, so the box scrolls, and the screen inside is only scaled from outside
    const scroll = page.locator('.pd-review__side.is-latest .pd-review__scroll');

    expect(await scroll.evaluate((el) => el.scrollHeight > el.clientHeight && el.scrollWidth > el.clientWidth)).toBe(
      true,
    );
    expect(await frame.locator('[data-pd-content]').evaluate((el) => getComputedStyle(el).transform)).toMatch(
      /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/,
    );
    await scroll.evaluate((el) => el.scrollTo(0, 200));
    expect(await scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    // the side that is not shown keeps the same place, so flipping compares the same part
    await page.keyboard.press('ArrowLeft');
    expect(
      await page.locator('.pd-review__side:not(.is-latest) .pd-review__scroll').evaluate((el) => el.scrollTop),
    ).toBeGreaterThan(0);

    await page.getByRole('button', { name: 'Zoom out' }).click();
    await expect(page.locator('.pd-review__k')).toHaveText('80%');
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await expect(page.locator('.pd-review__k')).toHaveText('125%');
    await page.getByRole('button', { name: 'Fit', exact: true }).click();
    const fitted = (await frameOf(page, 'before').boundingBox())!;

    expect(fitted.width).toBeLessThan(1440);
    await expect(page.getByRole('button', { name: 'Fit', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });
});
