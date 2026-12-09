import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// The board is the flows diagram drawn with live screens (core/src/layout.ts, `layoutBoard`): one field per feature,
// states under their step, alternative and error flows as branches one row lower, ways into another feature as exit
// cards, arrows that start beside the element that triggers them. The left panel lists the same features.

const cardOf = (page: Page, id: string) => page.locator(`[data-card][data-screen="${id}"]`).first();
const box = async (page: Page, id: string) => (await cardOf(page, id).boundingBox())!;

/** The approved screens, so the ids are the demo's plain ones. */
const approved = (page: Page) => page.addInitScript(() => localStorage.setItem('pd.changes.product', 'approved'));

const open = async (page: Page, address: string, first = 'plant-list') => {
  await page.goto(`/${address}`);
  await expect(cardOf(page, first)).toBeVisible();
  // the arrows are drawn once the links of the screens are known
  await expect(page.locator('.pd-edge').first()).toBeAttached();
};

test.describe('the board as a diagram', () => {
  test('hangs a state under its step', async ({ page }) => {
    await approved(page);
    await open(page, '#/board/plants');
    const step = await box(page, 'plant-list');
    const state = await box(page, 'plant-list-empty');

    expect(state.y).toBeGreaterThan(step.y + step.height);
    // under it: the two cards share their columns
    expect(state.x).toBeLessThan(step.x + step.width);
    expect(state.x + state.width).toBeGreaterThan(step.x);
  });

  test('draws an alternative flow as a branch, one row below the main path, in the same field', async ({ page }) => {
    await approved(page);
    await open(page, '#/board/plants');
    const main = await box(page, 'plant-detail');
    const branch = await box(page, 'schedule');

    // "Water from the weekly schedule" leaves the main path and joins it at the detail: below it, not in a row of its own
    expect(branch.y).toBeGreaterThan(main.y + main.height);
    await expect(page.locator('.pd-field')).toHaveCount(1);
    // the main path stays in one row, its title rows on one line
    const row = await Promise.all(['plant-list', 'plant-detail', 'watered'].map((id) => box(page, id)));

    expect(new Set(row.map((r) => Math.round(r.y))).size).toBe(1);
  });

  test('leads into another feature through an exit card, which opens that feature', async ({ page }) => {
    await open(page, '#/board/account/A1', 'schedule');
    const exit = page.locator('.pd-dg-exit').first();

    await expect(exit).toBeVisible();
    const to = await exit.getAttribute('data-exit');

    expect(to).toBeTruthy();
    await exit.click();
    await expect(page).toHaveURL(new RegExp(`#/board/account/${to}$`));
    await expect(page.locator('.pd-field')).toHaveCount(1);
  });

  test('starts an arrow beside the element that triggers it', async ({ page }) => {
    await approved(page);
    await open(page, '#/board/plants');
    const card = cardOf(page, 'plant-list');
    // the top-most element of the list that leads to the detail
    const triggers = await card.locator('[data-pd-to="plant-detail"]').evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();

        return { top: r.top, bottom: r.bottom };
      }),
    );
    const trigger = triggers.sort((a, b) => a.top - b.top)[0]!;
    const dot = (await page.locator('[data-edge="plant-list>plant-detail"] .pd-dg-dot').boundingBox())!;
    const frame = (await card.locator('.pd-card__frame').boundingBox())!;
    const y = dot.y + dot.height / 2;

    expect(y).toBeGreaterThanOrEqual(trigger.top - 1);
    expect(y).toBeLessThanOrEqual(trigger.bottom + 1);
    // beside the screen, never over it
    expect(dot.x).toBeGreaterThanOrEqual(frame.x + frame.width - 1);
  });

  test('the left panel lists the features the board draws', async ({ page }) => {
    for (const [address, first] of [
      ['#/board/plants', 'plant-list'],
      ['#/board/account', 'schedule'],
    ] as const) {
      await open(page, address, first);
      const fields = await page.locator('.pd-field__head b').allTextContents();
      const tree = await page
        .locator('.pd-tree > .pd-tree__level > li > .pd-tree__line .pd-tree__name')
        .allTextContents();

      expect(tree).toEqual(fields);
      // the pages list counts features the same way
      const count = await page.locator('.pd-pages__page.is-on .pd-tree__code').textContent();

      expect(Number(count)).toBe(fields.length);
    }
  });
});
