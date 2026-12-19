// Measuring like in Figma: hold Alt (Option) and hover an element. In every seat, on the board and in the prototype;
// the Dev seat keeps it always on (board.spec.ts).
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { chooseMode } from './settings-helpers.ts';

const cardOf = (page: Page, id: string) => page.locator(`[data-pd-card][data-screen="${id}"]`).first();

const openBoard = async (page: Page) => {
  await page.goto('/#/board/plants');
  await expect(cardOf(page, 'plant-list')).toBeVisible();
};

const centre = async (page: Page, id: string) => {
  const box = await cardOf(page, id).boundingBox();

  if (!box) throw new Error(`card ${id} is not on the board`);

  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test.describe('hold Alt to measure', () => {
  test('on the board in the product seat: Alt shows the layer over a screen, releasing it takes it away', async ({
    page,
  }) => {
    await openBoard(page);
    const { x, y } = await centre(page, 'plant-list');

    await page.mouse.move(x, y);
    await expect(page.locator('.pd-measure')).toHaveCount(0);
    await page.keyboard.down('Alt');
    // the pointer did not move: measuring starts under it at once
    await expect(page.locator('.pd-measure__box')).toBeVisible();
    await expect(page.locator('.pd-measure__size')).toBeVisible();
    await page.mouse.move(x + 6, y + 6);
    await expect(page.locator('.pd-measure__box')).toBeVisible();
    await page.keyboard.up('Alt');
    await expect(page.locator('.pd-measure')).toHaveCount(0);
  });

  test('Alt pressed first and then the pointer moved over a screen also measures', async ({ page }) => {
    await openBoard(page);
    const { x, y } = await centre(page, 'plant-list');

    await page.mouse.move(5, 5);
    await page.keyboard.down('Alt');
    await expect(page.locator('.pd-measure__box')).toHaveCount(0);
    await page.mouse.move(x, y);
    await expect(page.locator('.pd-measure__box')).toBeVisible();
    await page.keyboard.up('Alt');
  });

  test('Esc turns measuring off even while Alt is still held, and a new press turns it on again', async ({ page }) => {
    await openBoard(page);
    const { x, y } = await centre(page, 'plant-list');

    await page.mouse.move(x, y);
    await page.keyboard.down('Alt');
    await expect(page.locator('.pd-measure__box')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.pd-measure')).toHaveCount(0);
    await page.keyboard.up('Alt');
    await page.keyboard.down('Alt');
    await expect(page.locator('.pd-measure__box')).toBeVisible();
    await page.keyboard.up('Alt');
  });

  test('losing the window focus turns measuring off', async ({ page }) => {
    await openBoard(page);
    const { x, y } = await centre(page, 'plant-list');

    await page.mouse.move(x, y);
    await page.keyboard.down('Alt');
    await expect(page.locator('.pd-measure__box')).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect(page.locator('.pd-measure')).toHaveCount(0);
    await page.keyboard.up('Alt');
  });

  test('a click on a card still selects it while Alt is held', async ({ page }) => {
    await openBoard(page);
    const { x, y } = await centre(page, 'plant-list');

    await page.mouse.move(x, y);
    await page.keyboard.down('Alt');
    await page.mouse.click(x, y);
    await expect(page.locator('.pd-insp__head')).toContainText('List');
    await expect(page).toHaveURL(/#\/board\/plants$/);
    await page.keyboard.up('Alt');
  });

  test('in the prototype Alt measures what is hovered, and a click still follows the link', async ({ page }) => {
    await page.goto('/#/s/plant-list');
    const stage = page.locator('.pd-stage');

    await expect(page.locator('.pd-stage__frame')).toBeVisible();
    const link = page.locator('.pd-stage__frame [data-pd-to]').first();
    const box = await link.boundingBox();

    if (!box) throw new Error('the screen has no link');
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;

    await page.mouse.move(x, y);
    await expect(page.locator('.pd-measure')).toHaveCount(0);
    await page.keyboard.down('Alt');
    await expect(page.locator('.pd-measure__box')).toBeVisible();
    await expect(stage.locator('.pd-measure__size')).toBeVisible();
    // nothing is pinned in the prototype: a click there is the screen's own (its links), never a pick
    await page.mouse.click(x, y);
    await expect(page).not.toHaveURL(/#\/s\/plant-list$/);
    await expect(page.locator('.pd-measure__picked')).toHaveCount(0);
    await page.keyboard.up('Alt');
  });

  test('on the board Alt and a click on the selected screen pin an element; the next hover measures from it', async ({
    page,
  }) => {
    await openBoard(page);
    const card = cardOf(page, 'plant-list');
    const { x, y } = await centre(page, 'plant-list');

    // the first click selects the screen, as always
    await page.mouse.click(x, y);
    await expect(card).toHaveClass(/pd-card--active/);
    await page.mouse.move(x, y);
    await page.keyboard.down('Alt');
    await page.mouse.click(x, y);
    // still the same screen selected, and nothing else opened
    await expect(page.locator('.pd-insp__head')).toContainText('List');
    // another element: the status bar at the top of the screen
    const top = (await card.locator('.pd-card__inner').boundingBox())!;

    await page.mouse.move(x, top.y + 12);
    await expect(page.locator('.pd-measure__picked')).toHaveCount(1);
    await page.keyboard.up('Alt');
    // measuring off lets go of the pin
    await expect(page.locator('.pd-measure')).toHaveCount(0);
  });

  test('the Dev seat keeps measuring on without Alt', async ({ page }) => {
    await openBoard(page);
    await chooseMode(page, 'Dev Handoff');
    const { x, y } = await centre(page, 'plant-list');

    await page.mouse.move(x, y);
    await expect(page.locator('.pd-measure__box')).toBeVisible();
    await page.keyboard.down('Alt');
    await page.keyboard.up('Alt');
    await expect(page.locator('.pd-measure__box')).toBeVisible();
  });
});
