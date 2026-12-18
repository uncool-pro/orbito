import { expect, test } from '@playwright/test';

import { chooseMode } from './settings-helpers.ts';

// The rapid mode (satellite Rapid Prototyping): the screens and the way through them, a note beside each screen on why
// it is so, no right panel and no design-system tab.
test.describe('the rapid mode', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#/s/plant-list');
    await expect(page.locator('.pd-stage__frame')).toBeVisible();
    await chooseMode(page, 'Rapid prototype');
  });

  test('keeps only the pages on the left and gives the right panel to the screen', async ({ page }) => {
    await expect(page.locator('.pd-insp')).toHaveCount(0);
    await expect(page.locator('.pd-drawer__tabs')).toHaveCount(0);
    await expect(page.locator('.pd-drawer')).toContainText('Plants');
  });

  test("opens a screen's note beside it, keeps it open while clicking through, and closes it", async ({ page }) => {
    const toggle = page.locator('[data-pd-note-toggle]');

    await toggle.click();
    const note = page.locator('.pd-note');

    await expect(note).toContainText('From the sources');
    await expect(note.locator('b').first()).toHaveText('List');
    // the note never covers the screen: the screen moves aside
    const [frame, panel] = await Promise.all([
      page.locator('.pd-stage__frame').boundingBox(),
      note.boundingBox(),
    ]);

    expect(frame!.x + frame!.width).toBeLessThanOrEqual(panel!.x);
    // a screen without a note: no button, and the open note says there is none yet
    await page.locator('.pd-stage__frame [data-pd-to]').first().click();
    await expect(page).not.toHaveURL(/plant-list$/);
    await expect(toggle).toHaveCount(0);
    await expect(note).toContainText('No note for this screen yet');
    await note.getByRole('button', { name: 'Close the note' }).click();
    await expect(note).toHaveCount(0);
  });

  test('is not offered in Product mode: no note button there', async ({ page }) => {
    await chooseMode(page, 'Product');
    await expect(page.locator('[data-pd-note-toggle]')).toHaveCount(0);
    await expect(page.locator('.pd-insp')).toBeVisible();
  });
});
