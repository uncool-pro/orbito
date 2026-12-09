import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

// From a screen in the prototype, Board or Flows on the island shows that screen: the whole page it is on, the screen
// selected with its details on the right, and the camera on its card, also once the links come in and the board is laid
// out again. Back returns to the prototype screen.

const approved = (page: Page) => page.addInitScript(() => localStorage.setItem('pd.changes.product', 'approved'));
const island = (page: Page) => page.getByRole('toolbar');
const cardOf = (page: Page, id: string) => page.locator(`[data-pd-card][data-screen="${id}"]`).first();

/** Waits until the element stops moving (the links come in a moment after the cards and the board may be laid out again). */
const still = async (el: Locator) => {
  let last = '';

  await expect
    .poll(
      async () => {
        const box = await el.boundingBox();
        const now = box ? `${box.x.toFixed(1)},${box.y.toFixed(1)},${box.width.toFixed(1)}` : '';
        const same = now !== '' && now === last;

        last = now;

        return same;
      },
      { intervals: [300], timeout: 15_000 },
    )
    .toBe(true);
};

/** The part of the board nothing floats over: under the Approved / Latest bar, above the island. */
const freeArea = async (page: Page, canvas: string) => {
  const board = (await page.locator(canvas).boundingBox())!;
  const bar = await page.locator('.pd-changes, .pd-dg-bar').first().boundingBox();
  const isle = (await page.locator('.pd-island').boundingBox())!;
  const top = bar ? bar.y + bar.height : board.y;

  return { left: board.x, right: board.x + board.width, top, bottom: isle.y };
};

const inside = async (page: Page, el: Locator, canvas: string) => {
  await still(el);
  const box = (await el.boundingBox())!;
  const area = await freeArea(page, canvas);

  expect(box.x).toBeGreaterThanOrEqual(area.left - 1);
  expect(box.x + box.width).toBeLessThanOrEqual(area.right + 1);
  expect(box.y).toBeGreaterThanOrEqual(area.top - 1);
  expect(box.y + box.height).toBeLessThanOrEqual(area.bottom + 1);
};

const showsOnBoard = async (page: Page, id: string) => {
  const card = cardOf(page, id);

  await expect(card).toBeVisible();
  await expect(card).toHaveClass(/pd-card--hl/);
  await expect(page.locator('.pd-insp__open')).toHaveAttribute('href', new RegExp(`#/s/${id}$`));
  await inside(page, card, '.pd-board');
  // the camera came to the card: at a readable size, not wherever the first view of the page left it
  const k = await card.evaluate((el) => el.getBoundingClientRect().width / (el as HTMLElement).offsetWidth);

  expect(k).toBeGreaterThanOrEqual(0.69);
};

test.describe('from the prototype to the board', () => {
  test('Board shows the whole page with the screen selected and in view, and Back returns', async ({ page }) => {
    await approved(page);
    await page.goto('/#/s/plant-offline');
    await expect(page.locator('[data-pd-content]').first()).toBeVisible();
    await island(page).getByRole('link', { name: 'Board' }).click();
    await expect(page).toHaveURL(/#\/board\/plants$/);
    await showsOnBoard(page, 'plant-offline');
    await page.goBack();
    await expect(page).toHaveURL(/#\/s\/plant-offline$/);
  });

  test('after clicking through the prototype, the board shows the screen the person ended on', async ({ page }) => {
    await approved(page);
    await page.goto('/#/s/plant-list');
    const first = page.locator('[data-pd-to="plant-detail"]').first();

    await expect(first).toBeVisible();
    await first.click();
    await expect(page).toHaveURL(/#\/s\/plant-detail$/);
    const next = page.locator('[data-pd-to="watered"]').first();

    await expect(next).toBeVisible();
    await next.click();
    await expect(page).toHaveURL(/#\/s\/watered$/);
    await island(page).getByRole('link', { name: 'Board' }).click();
    await expect(page).toHaveURL(/#\/board\/plants$/);
    await showsOnBoard(page, 'watered');
  });

  test('a version of a change shown in Latest lands on the card that shows it', async ({ page }) => {
    await page.goto('/#/s/plant-detail-v2');
    await expect(page).toHaveURL(/#\/s\/plant-detail-v2$/);
    await island(page).getByRole('link', { name: 'Board' }).click();
    await expect(page).toHaveURL(/#\/board\/plants$/);
    await showsOnBoard(page, 'plant-detail-v2');
  });

  test('a version opened in Approved lands on the card in its place, the approved screen', async ({ page }) => {
    await approved(page);
    await page.goto('/#/s/plant-detail-v2');
    await expect(page).toHaveURL(/#\/s\/plant-detail-v2$/);
    await island(page).getByRole('link', { name: 'Board' }).click();
    await expect(page).toHaveURL(/#\/board\/plants$/);
    await showsOnBoard(page, 'plant-detail');
  });
});

test.describe('from the prototype to the flows diagram', () => {
  test('Flows shows the whole page with the screen selected and in view, and Back returns', async ({ page }) => {
    await approved(page);
    // a screen the Show filter keeps (an error branch is hidden by default, and a hidden screen has no node to go to)
    await page.goto('/#/s/add-plant');
    await island(page).getByRole('link', { name: 'Flows' }).click();
    await expect(page).toHaveURL(/#\/flows\/plants$/);
    const node = page.locator('.pd-dg-card[data-step="add-plant"]');

    await expect(node).toHaveClass(/is-selected/);
    await inside(page, node, '.pd-flows');
    const k = await node.evaluate((el) => el.getBoundingClientRect().width / (el as HTMLElement).offsetWidth);

    expect(k).toBeGreaterThanOrEqual(0.89);
    // in the middle of the diagram's area, where the camera put it
    const box = (await node.boundingBox())!;
    const area = (await page.locator('.pd-flows').boundingBox())!;

    expect(Math.abs(box.x + box.width / 2 - (area.x + area.width / 2))).toBeLessThan(4);
    expect(Math.abs(box.y + box.height / 2 - (area.y + area.height / 2))).toBeLessThan(4);
    await page.goBack();
    await expect(page).toHaveURL(/#\/s\/add-plant$/);
  });
});
