import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { chooseMode } from './settings-helpers.ts';

const STATUS = resolve(dirname(fileURLToPath(import.meta.url)), '../demo/.orbito/status.json');
const cardOf = (page: Page, id: string) => page.locator(`[data-card][data-screen="${id}"]`).first();
const board = async (page: Page) => {
  await page.goto('/#/board/plants');
  await expect(cardOf(page, 'plant-list')).toBeVisible();
};

// the demo has one change waiting (the UX audit replaces the detail screen in the first feature)
test.describe('changes waiting for approval', () => {
  test('Product opens on Latest with the change as a lane and a dot; Approved hides it; the choice is remembered', async ({
    page,
  }) => {
    await board(page);
    await expect(page.getByRole('radio', { name: 'Latest' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.pd-lane--version')).toHaveCount(1);
    await expect(cardOf(page, 'plant-detail').locator('xpath=..').locator('.pd-card__dot').first()).toBeAttached();

    await page.getByRole('radio', { name: 'Approved' }).click();
    await expect(page.locator('.pd-lane--version')).toHaveCount(0);
    await expect(page.locator('.pd-card__dot')).toHaveCount(0);
    await expect(page.locator('.pd-card__newer').first()).toBeVisible();

    await page.reload();
    await expect(page.getByRole('radio', { name: 'Approved' })).toHaveAttribute('aria-checked', 'true');
    // "Newer version" is the way back to Latest
    await page.locator('.pd-card__newer').first().click();
    await expect(page.locator('.pd-lane--version')).toHaveCount(1);
  });

  test('Dev opens on Approved, and says on a changed screen which change it is in', async ({ page }) => {
    await board(page);
    await chooseMode(page, 'Dev');
    await expect(page.locator('.pd-lane--version')).toHaveCount(0);
    await page.getByRole('radio', { name: 'Latest' }).click();
    await cardOf(page, 'plant-detail').click({ position: { x: 60, y: 150 } });
    await expect(page.locator('.pd-insp__changed')).toContainText('Changed in After UX audit');
    await page.locator('.pd-insp__changed a').click();
    await expect(page).toHaveURL(/#\/review\//);
  });

  test('the prototype follows the view: a screen a change replaces leads to the new one in Latest only', async ({
    page,
  }) => {
    await board(page);
    await cardOf(page, 'plant-detail').locator('.pd-card__play').click();
    await expect(page).toHaveURL(/#\/s\/plant-detail-v2$/);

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
      await page.locator('.pd-changes__list a', { hasText: 'Review' }).click();
      await expect(page).toHaveURL(/#\/review\/change%3Aux-audit$/);
      await expect(page.locator('.pd-review__head h1')).toHaveText('After UX audit');
      await expect(page.locator('.pd-review__side')).toHaveCount(2);
      await expect(page.locator('.pd-review__what')).toContainText('The watering status is below the photo');
      await expect(page.locator('.pd-review__saves').first()).toContainText('approve/ux-audit');
      // the screens are shown as they are
      await expect(page.locator('.pd-review [data-pd-content]')).toHaveCount(2);

      await page.getByRole('button', { name: 'Approve change' }).click();
      await expect.poll(() => JSON.parse(readFileSync(STATUS, 'utf8'))['change:ux-audit']?.status).toBe('approved');
      await expect(page.locator('.pd-review__head .pd-changes__state')).toHaveText('Approved');
      // the feature entries are untouched
      expect(JSON.parse(readFileSync(STATUS, 'utf8'))).toMatchObject(JSON.parse(before));

      await page.getByRole('button', { name: 'Ask for changes' }).click();
      await page.getByLabel('What should change?').fill('Water now is too loud');
      await page.getByRole('button', { name: 'Send' }).click();
      await expect
        .poll(() => JSON.parse(readFileSync(STATUS, 'utf8'))['change:ux-audit'])
        .toMatchObject({ status: 'changes', note: 'Water now is too loud' });
      await page.getByRole('link', { name: 'Board' }).click();
      await expect(page).toHaveURL(/#\/board\/plants$/);
      await expect(page.locator('.pd-changes__list .pd-changes__state')).toHaveText('Changes requested');
    } finally {
      writeFileSync(STATUS, before);
    }
  });
});
