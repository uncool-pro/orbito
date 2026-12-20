// Hints in the prototype: a click on a spot that leads nowhere lights every link of the screen for about a second, like
// Figma. A click on a link navigates and shows nothing; Settings → Only me can turn it off.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { clearSettings, setSettings } from './settings-helpers.ts';

const frame = (page: Page) => page.locator('.pd-stage__frame[data-pd-content]');
const boxes = (page: Page) => page.locator('.pd-hints__box');

const open = async (page: Page, id: string) => {
  await page.goto(`/#/s/${id}`);
  await expect(frame(page)).toBeVisible();
  // the click listeners are on after the first paint
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
};

/** How many links the screen has inside its frame (a phone screen cuts what lies below it): what the hints should light. */
const links = (page: Page) =>
  frame(page).evaluate((el) => {
    const f = el.getBoundingClientRect();

    return [...el.querySelectorAll('[data-pd-to], [data-pd-back]')].filter((n) => {
      const r = n.getBoundingClientRect();

      return (
        r.width > 0 &&
        r.height > 0 &&
        r.top < f.bottom - 0.5 &&
        r.bottom > f.top + 0.5 &&
        r.left < f.right &&
        r.right > f.left
      );
    }).length;
  });

/** A spot in the screen that is not inside any link. */
const emptySpot = (page: Page) =>
  frame(page).evaluate((el) => {
    const r = el.getBoundingClientRect();

    for (let y = r.top + 8; y < r.bottom - 8; y += 12)
      for (let x = r.left + 4; x < r.right - 4; x += 12) {
        const hit = document.elementFromPoint(x, y);

        if (hit && el.contains(hit) && !hit.closest('[data-pd-to], [data-pd-back], [data-pd-href]')) return { x, y };
      }

    throw new Error('no empty spot in the screen');
  });

test.afterEach(() => clearSettings('demo'));

test.describe('hints in the prototype', () => {
  test('a click on an empty spot lights every link of the screen, then they are gone', async ({ page }) => {
    await open(page, 'plant-list');
    const want = await links(page);
    const { x, y } = await emptySpot(page);

    expect(want).toBeGreaterThan(1);
    await expect(boxes(page)).toHaveCount(0);
    await page.mouse.click(x, y);
    // at once: no delay before it shows
    await expect(boxes(page)).toHaveCount(want, { timeout: 300 });
    expect(page.url()).toContain('/s/plant-list');
    // the layer is outside the screen, and nothing inside it got a class or a style
    expect(await frame(page).locator('.pd-hints__box').count()).toBe(0);
    await expect(boxes(page)).toHaveCount(0, { timeout: 2500 });
  });

  test('a click while it shows starts it again', async ({ page }) => {
    await open(page, 'plant-list');
    const { x, y } = await emptySpot(page);

    await page.mouse.click(x, y);
    await expect(boxes(page).first()).toBeVisible();
    await page.waitForTimeout(600);
    await page.mouse.click(x, y);
    // 600 ms after the first click the first one would be nearly over; the second one keeps it for its own time
    await page.waitForTimeout(600);
    await expect(boxes(page).first()).toBeAttached();
    await expect(boxes(page)).toHaveCount(0, { timeout: 2500 });
  });

  test("the boxes follow the zoom and the screen's corners", async ({ page }) => {
    await open(page, 'plant-list');
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.getByRole('button', { name: 'Zoom in' }).click();
    const { x, y } = await emptySpot(page);

    await page.mouse.click(x, y);
    await expect(boxes(page).first()).toBeVisible();
    // each box lies on a link of the screen (cut to what is in sight), at the zoom the screen is drawn at
    const lying = await page.evaluate(() => {
      const links = [
        ...document.querySelectorAll('.pd-stage__frame [data-pd-to], .pd-stage__frame [data-pd-back]'),
      ].map((n) => n.getBoundingClientRect());
      const hints = [...document.querySelectorAll('.pd-hints__box')].map((n) => n.getBoundingClientRect());

      return hints.every((h) =>
        links.some(
          (l) =>
            h.left >= l.left - 1.5 && h.top >= l.top - 1.5 && h.right <= l.right + 1.5 && h.bottom <= l.bottom + 1.5,
        ),
      );
    });

    expect(lying).toBe(true);
  });

  test('a click on a link navigates and shows nothing', async ({ page }) => {
    await open(page, 'plant-list');
    await page.locator('.pd-stage__frame [data-pd-to="plant-detail"]').first().click();
    await expect(page).toHaveURL(/\/s\/plant-detail/);
    await expect(boxes(page)).toHaveCount(0);
    await page.waitForTimeout(150);
    await expect(boxes(page)).toHaveCount(0);
  });

  test('with the setting off, nothing shows; the switch in Settings saves it for this person', async ({
    page,
    request,
  }) => {
    await setSettings(request, 'local', { prototypeHints: false });
    await open(page, 'plant-list');
    const { x, y } = await emptySpot(page);

    await page.mouse.click(x, y);
    await page.waitForTimeout(250);
    await expect(boxes(page)).toHaveCount(0);

    await page.goto('/#/settings');
    const hints = page.getByRole('switch', { name: 'Show hints in the prototype' });

    await expect(hints).toHaveAttribute('aria-checked', 'false');
    await hints.click();
    await expect(hints).toHaveAttribute('aria-checked', 'true');
    await open(page, 'plant-list');
    await page.mouse.click(x, y);
    await expect(boxes(page).first()).toBeVisible({ timeout: 300 });
  });
});
