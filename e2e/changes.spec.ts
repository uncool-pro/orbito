import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { chooseMode } from './settings-helpers.ts';

const STATUS = resolve(dirname(fileURLToPath(import.meta.url)), '../demo/.orbito/status.json');
/**
 * The decisions in status.json as they are now. The board writes the file in place (in Docker it is mounted on its own),
 * so a read can land between the truncate and the write: that read is "not yet" (undefined), and a poll simply tries again.
 */
const statuses = (): Record<string, { status?: string; note?: string }> | undefined => {
  try {
    return JSON.parse(readFileSync(STATUS, 'utf8'));
  } catch {
    return undefined;
  }
};
const cardOf = (page: Page, id: string) => page.locator(`[data-pd-card][data-screen="${id}"]`).first();
const board = async (page: Page) => {
  await page.goto('/#/board/plants');
  await expect(cardOf(page, 'plant-list')).toBeVisible();
  // the links of the screens come in a moment after the cards and the layout follows them: wait until it stands still
  await expect(page.locator('.pd-edge').first()).toBeAttached();
  let last = '';

  await expect
    .poll(
      async () => {
        const now = await place(page, 'plant-list');
        const still = now === last;

        last = now;

        return still;
      },
      { intervals: [250] },
    )
    .toBe(true);
};
/** Where a card sits in the world (its own style: it does not move with the camera). */
const place = (page: Page, id: string, flow = 0) =>
  page
    .locator(`[data-pd-card][data-screen="${id}"]`)
    .nth(flow)
    .evaluate((el) => `${(el as HTMLElement).style.left},${(el as HTMLElement).style.top}`);

// the demo has changes waiting: the UX audit and "Care notes first" both replace the detail screen of the Plants (so it
// has A, B and C), "Care notes first" also replaces the success screen alone, and "Denser catalogue" replaces a web screen
test.describe('changes waiting for approval', () => {
  test('Latest draws a changed screen in the place of the one it replaces, with no field of versions; Approved shows the approved ones', async ({
    page,
  }) => {
    await board(page);
    await expect(page.getByRole('radio', { name: 'Latest' })).toHaveAttribute('aria-checked', 'true');
    // one field per feature (a happy flow, with the flows that branch off it), no field of versions
    await expect(page.locator('.pd-field')).toHaveCount(2);
    await expect(page.locator('.pd-field__head b')).toHaveText(['Water a plant', 'Add a plant']);
    await expect(cardOf(page, 'plant-detail-v2')).toBeVisible();
    await expect(page.locator('[data-pd-card][data-screen="plant-detail"]')).toHaveCount(0);
    const latest = await place(page, 'plant-detail-v2');

    await page.getByRole('radio', { name: 'Approved' }).click();
    await expect(page.locator('.pd-field')).toHaveCount(2);
    await expect(page.locator('.pd-card--review')).toHaveCount(0);
    await expect(page.locator('.pd-card__switch')).toHaveCount(0);
    await expect(page.locator('.pd-card__newer').first()).toBeVisible();
    // the same place, in the same feature
    expect(await place(page, 'plant-detail')).toBe(latest);

    await page.reload();
    await expect(page.getByRole('radio', { name: 'Approved' })).toHaveAttribute('aria-checked', 'true');
    // "Newer version" is the way back to Latest
    await page.locator('.pd-card__newer').first().click();
    await expect(cardOf(page, 'plant-detail-v2')).toBeVisible();
  });

  test('the bar names the changes a page shows, also one declared on another page; with none it lists nothing', async ({
    page,
  }) => {
    // the Schedule page shows the detail screen in its own flow: both changes that replace it are drawn there
    await page.goto('/#/board/account');
    await expect(page.getByRole('radio', { name: 'Latest' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.pd-changes__list b')).toHaveText(['After UX audit', 'Care notes first']);
    // in Approved there is no list at all, not an empty one
    await page.getByRole('radio', { name: 'Approved' }).click();
    await expect(page.locator('.pd-changes__list')).toHaveCount(0);
  });

  test('the arrows keep working: they lead to and from the changed screen', async ({ page }) => {
    // a slow computer: the pointer is on the card before the links of the screens are known, and the light follows them
    const cdp = await page.context().newCDPSession(page);

    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    await board(page);
    const card = cardOf(page, 'plant-detail-v2').locator('.pd-card__frame');

    await card.hover();
    // from the list into the changed screen, and from it on to the success screen
    await expect.poll(() => page.locator('.pd-edge.is-on').count()).toBeGreaterThanOrEqual(2);
  });

  test('a changed screen has a frame in the accent colour and says it is in review', async ({ page }) => {
    await board(page);
    const card = cardOf(page, 'plant-detail-v2');

    await expect(card).toHaveClass(/pd-card--review/);
    await expect(card.locator('.pd-card__review')).toHaveText('In review');
    const outline = await card.locator('.pd-card__frame').evaluate((el) => getComputedStyle(el).outlineColor);
    const accent = await page.evaluate(() => {
      const probe = document.createElement('i');

      probe.style.color = 'var(--pd-accent)';
      document.body.append(probe);
      const c = getComputedStyle(probe).color;

      probe.remove();

      return c;
    });

    expect(outline).toBe(accent);
    // an approved screen nothing replaces has neither
    await expect(cardOf(page, 'plant-list')).not.toHaveClass(/pd-card--review/);
    await expect(cardOf(page, 'plant-list').locator('.pd-card__review')).toHaveCount(0);
  });

  test('the switcher above a card: one change reads Approved | name, two read Approved | B | C', async ({ page }) => {
    await board(page);
    // the success screen has one change
    const watered = cardOf(page, 'watered-v2').locator('.pd-card__switch .pd-vseg button');

    await expect(watered).toHaveText(['Approved', 'Care notes first']);
    await expect(watered.nth(1)).toHaveAttribute('title', 'Care notes first');
    await expect(watered.nth(1)).toHaveAttribute('aria-pressed', 'true');
    // the detail screen has two
    const detail = cardOf(page, 'plant-detail-v2').locator('.pd-card__switch');

    await expect(detail.locator('.pd-vseg button')).toHaveText(['Approved', 'B', 'C']);
    await expect(detail.locator('.pd-vseg button').nth(2)).toHaveAttribute('title', 'Version C: Care notes first');
    await expect(detail.locator('.pd-card__switchname')).toHaveText('After UX audit');
    // the switcher is board interface next to the screen, never inside it
    expect(await detail.evaluate((el) => !!el.closest('[data-pd-content]'))).toBe(false);
    expect(await detail.evaluate((el) => el.hasAttribute('data-pd-ui'))).toBe(true);

    // a click shows that version in the same place, and the card keeps its place
    const before = await place(page, 'plant-detail-v2');

    await detail.locator('.pd-vseg button').nth(2).click();
    await expect(cardOf(page, 'plant-detail-v3')).toBeVisible();
    await expect(page.locator('[data-pd-card][data-screen="plant-detail-v2"]')).toHaveCount(0);
    expect(await place(page, 'plant-detail-v3')).toBe(before);
    await expect(cardOf(page, 'plant-detail-v3').locator('.pd-card__switchname')).toHaveText('Care notes first');
    await cardOf(page, 'plant-detail-v3').locator('.pd-vseg button').first().click();
    await expect(cardOf(page, 'plant-detail')).toBeVisible();
    await expect(cardOf(page, 'plant-detail')).not.toHaveClass(/pd-card--review/);
    expect(await place(page, 'plant-detail')).toBe(before);
    // the choice belongs to the screen: the other flows that list it follow
    await expect(page.locator('[data-pd-card][data-screen="plant-detail-v2"]')).toHaveCount(0);

    // the switch for the whole project starts every card from its default again
    await page.getByRole('radio', { name: 'Approved' }).click();
    await page.getByRole('radio', { name: 'Latest' }).click();
    await expect(cardOf(page, 'plant-detail-v2')).toBeVisible();
  });

  test('Compare opens the review of that change on that screen', async ({ page }) => {
    await board(page);
    await cardOf(page, 'watered-v2').locator('.pd-card__compare').click();
    await expect(page).toHaveURL(/#\/review\/change%3Acare-notes\/watered-v2$/);
    await expect(page.locator('.pd-review__head h1')).toHaveText('Care notes first');
    await expect(page.locator('.pd-review__tabs .is-on')).toContainText('Watered');

    await board(page);
    await cardOf(page, 'plant-detail-v2').locator('.pd-vseg button').nth(2).click();
    await cardOf(page, 'plant-detail-v3').locator('.pd-card__compare').click();
    await expect(page).toHaveURL(/#\/review\/change%3Acare-notes\/plant-detail-v3$/);
  });

  test('a change in the bar takes the camera to its first changed screen and flashes it', async ({ page }) => {
    await board(page);
    // move the board away first, so that the jump has somewhere to come from
    await page.mouse.move(700, 500);
    await page.mouse.wheel(0, 2400);
    await expect.poll(async () => (await cardOf(page, 'plant-detail-v2').boundingBox())?.y ?? 0).toBeLessThan(0);

    await page.locator('.pd-changes__jump', { hasText: 'Care notes first' }).click();
    // the detail card showed the UX audit (B); the jump shows this change's version (C) there
    const card = cardOf(page, 'plant-detail-v3');

    await expect(card).toHaveClass(/pd-card--flash/);
    const box = await card.boundingBox();
    const win = page.viewportSize()!;

    expect(box && box.y >= 0 && box.y + box.height <= win.height && box.x >= 0 && box.x + box.width <= win.width).toBe(
      true,
    );
    await expect(page.locator('[data-pd-card][data-screen="plant-detail-v2"]')).toHaveCount(0);
    // the details on the right are about that screen, and name that change
    await expect(page.locator('.pd-insp__head')).toContainText('Detail');
    await expect(page.locator('.pd-insp__change[data-change="change:care-notes"]')).toBeVisible();
    await expect(page.locator('.pd-card--flash')).toHaveCount(0, { timeout: 5000 });
  });

  test('a jump to a change shows its version even when another one was picked on the card', async ({ page }) => {
    await board(page);
    // pick C (Care notes first) on the detail card, then jump to B (After UX audit) in the bar
    await cardOf(page, 'plant-detail-v2').locator('.pd-vseg button').nth(2).click();
    await expect(cardOf(page, 'plant-detail-v3')).toBeVisible();
    await page.locator('.pd-changes__jump', { hasText: 'After UX audit' }).click();
    const card = cardOf(page, 'plant-detail-v2');

    await expect(card).toHaveClass(/pd-card--flash/);
    await expect(page.locator('[data-pd-card][data-screen="plant-detail-v3"]')).toHaveCount(0);
    await expect(card.locator('.pd-vseg button').nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.pd-insp__change[data-change="change:ux-audit"]')).toBeVisible();
  });

  test('Dev opens on Approved, and says on a changed screen which change it is in', async ({ page }) => {
    await board(page);
    await chooseMode(page, 'Dev');
    await expect(page.locator('.pd-card--review')).toHaveCount(0);
    await page.getByRole('radio', { name: 'Latest' }).click();
    await cardOf(page, 'plant-detail-v2').click({ position: { x: 60, y: 150 } });
    await expect(page.locator('.pd-insp__changed')).toContainText('Changed in After UX audit');
    await page.locator('.pd-insp__changed a').click();
    await expect(page).toHaveURL(/#\/review\//);
  });

  test('the details of a changed screen list its findings, which used to sit on the card', async ({ page }) => {
    await board(page);
    await cardOf(page, 'plant-detail-v2').click({ position: { x: 60, y: 150 } });
    await expect(page.locator('.pd-insp__findings li')).toHaveText([
      /^#1 The watering status is below the photo/,
      /^#2 Two equal buttons at the bottom/,
    ]);
    await expect(page.locator('.pd-card .pd-badge:not(.pd-badge--new)')).toHaveCount(0);
  });

  test('the prototype follows what the cards show: the version chosen on a card, else the change', async ({ page }) => {
    await board(page);
    await cardOf(page, 'plant-detail-v2').locator('.pd-card__play').click();
    await expect(page).toHaveURL(/#\/s\/plant-detail-v2$/);

    await board(page);
    await cardOf(page, 'plant-detail-v2').locator('.pd-vseg button').nth(2).click();
    // a link to the approved screen leads to the version chosen on its card
    await page.evaluate(() => {
      window.location.hash = '#/s/plant-detail';
    });
    await expect(page).toHaveURL(/#\/s\/plant-detail-v3$/);
    await page.evaluate(() => {
      window.location.hash = '#/board/plants';
    });
    await expect(cardOf(page, 'plant-detail-v3')).toBeVisible();
    await cardOf(page, 'plant-detail-v3').locator('.pd-vseg button').first().click();
    await page.evaluate(() => {
      window.location.hash = '#/s/plant-detail';
    });
    await expect(page).toHaveURL(/#\/s\/plant-detail$/);

    await board(page);
    await page.getByRole('radio', { name: 'Approved' }).click();
    await cardOf(page, 'plant-detail').locator('.pd-card__play').click();
    await expect(page).toHaveURL(/#\/s\/plant-detail$/);
  });

  test('the review shows the approved and the latest screen side by side, and approving writes the decision to status.json', async ({
    page,
  }) => {
    const before = readFileSync(STATUS, 'utf8');

    try {
      await board(page);
      await page.locator('.pd-changes__list a', { hasText: 'Review' }).first().click();
      await expect(page).toHaveURL(/#\/review\/change%3Aux-audit$/);
      await expect(page.locator('.pd-review__head h1')).toHaveText('After UX audit');
      await expect(page.locator('.pd-review__side')).toHaveCount(2);
      await expect(page.locator('.pd-review__what')).toContainText('The watering status is below the photo');
      await expect(page.locator('.pd-review__saves').first()).toContainText('approve/ux-audit');
      // the screens are shown as they are
      await expect(page.locator('.pd-review [data-pd-content]')).toHaveCount(2);

      await page.getByRole('button', { name: 'Approve change' }).click();
      await expect.poll(() => statuses()?.['change:ux-audit']?.status).toBe('approved');
      await expect(page.locator('.pd-review__head .pd-changes__state')).toHaveText('Approved');
      // the feature entries are untouched
      await expect.poll(() => statuses()).toMatchObject(JSON.parse(before));

      await page.getByRole('button', { name: 'Ask for changes' }).click();
      await page.getByLabel('What should change?').fill('Water now is too loud');
      await page.getByRole('button', { name: 'Send' }).click();
      await expect
        .poll(() => statuses()?.['change:ux-audit'])
        .toMatchObject({ status: 'changes', note: 'Water now is too loud' });
      // approving after a request for changes takes the request's note away
      await page.getByRole('button', { name: 'Approve change' }).click();
      await expect
        .poll(() => {
          const entry = statuses()?.['change:ux-audit'];

          return entry && { status: entry.status, note: 'note' in entry };
        })
        .toEqual({ status: 'approved', note: false });
      await page.getByRole('button', { name: 'Ask for changes' }).click();
      await page.getByLabel('What should change?').fill('Water now is too loud');
      await page.getByRole('button', { name: 'Send' }).click();
      await expect.poll(() => statuses()?.['change:ux-audit']?.status).toBe('changes');
      await page.getByRole('link', { name: 'Board' }).click();
      await expect(page).toHaveURL(/#\/board\/plants$/);
      await expect(page.locator('.pd-changes__list li[data-change="change:ux-audit"] .pd-changes__state')).toHaveText(
        'Changes requested',
      );
    } finally {
      writeFileSync(STATUS, before);
    }
  });

  test('the tabs of a review are in the address, and say which one is shown', async ({ page }) => {
    await page.goto('/#/review/change%3Acare-notes');
    const tabs = page.locator('.pd-review__tabs button');

    await expect(tabs).toHaveCount(2);
    await expect(tabs.nth(0)).toHaveAttribute('aria-current', 'page');
    await expect(tabs.nth(1)).not.toHaveAttribute('aria-current', /.*/);
    // the way you look at the screens stays from tab to tab
    await page.getByRole('button', { name: 'Swap' }).click();
    await tabs.nth(1).click();
    await expect(page).toHaveURL(/#\/review\/change%3Acare-notes\/watered-v2$/);
    await expect(tabs.nth(1)).toHaveAttribute('aria-current', 'page');
    await expect(tabs.nth(0)).not.toHaveAttribute('aria-current', /.*/);
    await expect(page.getByRole('button', { name: 'Swap' })).toHaveAttribute('aria-pressed', 'true');
    // a reload opens the same tab
    await page.reload();
    await expect(page.locator('.pd-review__tabs button[aria-current="page"]')).toContainText('Watered');
  });
});

// A screen file of a change goes missing (renamed by hand, or by Claude mid-edit): the board keeps the approved screen in
// its place, and the review of the change says so instead of taking the whole viewer down.
test.describe('a change that names a missing screen', () => {
  const FILE = resolve(dirname(fileURLToPath(import.meta.url)), '../demo/screens/plants/watered-v2.screen.tsx');
  const AWAY = `${FILE}.e2e-away`;

  test.beforeEach(() => renameSync(FILE, AWAY));
  test.afterEach(() => {
    if (existsSync(AWAY)) renameSync(AWAY, FILE);
  });

  test('Latest keeps the approved screen, and the review shows the problem and lets you go on', async ({ page }) => {
    await board(page);
    await expect(cardOf(page, 'watered')).toBeVisible();
    await expect(page.locator('[data-pd-card][data-screen="watered-v2"]')).toHaveCount(0);
    // its version is not offered on the card either
    await expect(cardOf(page, 'watered').locator('.pd-card__switch')).toHaveCount(0);

    await page.goto('/#/review/change%3Acare-notes/watered-v2');
    await expect(page.locator('.pd-review__head h1')).toHaveText('Care notes first');
    await expect(page.locator('.pd-review [data-missing="watered-v2"]')).toContainText('Screen file not found');
    await expect(page.locator('.pd-crash')).toHaveCount(0);
    await expect(page.locator('.pd-review__saves').nth(1)).toContainText('no file');
    // the other screen of the change is there as before
    await page.locator('.pd-review__tabs button').first().click();
    await expect(page.locator('.pd-review [data-pd-content]')).toHaveCount(2);
    await page.getByRole('link', { name: 'Board' }).click();
    await expect(cardOf(page, 'plant-list')).toBeVisible();
  });
});
