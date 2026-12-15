// The prototype zooms like the board: the island's buttons, Ctrl/Cmd with + - 0, Ctrl/Cmd with the wheel. Fit is the default;
// a screen larger than the area scrolls; the zoom stays from screen to screen and is Fit again when you leave.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/** The zoom the island shows, in percent. */
const percent = async (page: Page) =>
  Number(((await page.locator('.pd-island__zoom span').textContent()) ?? '').replace('%', ''));
/** How wide the screen is drawn, and its real width. */
const widths = (page: Page) =>
  page
    .locator('.pd-stage__frame')
    .evaluate((el) => ({ drawn: el.getBoundingClientRect().width, own: (el as HTMLElement).offsetWidth }));
const frame = (page: Page) => page.locator('.pd-stage__frame[data-pd-content]');
const area = (page: Page) => page.locator('.pd-screen-page');

const open = async (page: Page, id: string) => {
  await page.goto(`/#/s/${id}`);
  await expect(frame(page)).toBeVisible();
  await expect(page.locator('.pd-island__zoom span')).toBeVisible();
  // the key listeners are on after the first paint
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
};

test.describe('zoom in the prototype', () => {
  test('a desktop screen opens at Fit, below its real size, and the island buttons zoom it', async ({ page }) => {
    await open(page, 'admin-dashboard');
    const fit = await percent(page);

    expect(fit).toBeLessThan(100);
    expect(fit).toBeGreaterThanOrEqual(40);
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await expect.poll(() => percent(page)).toBeGreaterThan(fit);
    // the screen is drawn at the size the island says, and the area scrolls once it is wider than the area
    const w = await widths(page);

    expect(Math.abs(w.drawn / w.own - (await percent(page)) / 100)).toBeLessThan(0.02);
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.getByRole('button', { name: 'Zoom in' }).click();
    expect(await area(page).evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await page.getByRole('button', { name: 'Zoom out' }).click();
    await page.getByRole('button', { name: 'Fit' }).click();
    await expect.poll(() => percent(page)).toBe(fit);
  });

  test("a button or a key keeps the screen's top where it was: zooming never hides it under the bar", async ({
    page,
  }) => {
    await open(page, 'plant-list');
    const top = () => frame(page).evaluate((el) => el.getBoundingClientRect().top);
    const before = await top();

    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await expect.poll(() => percent(page)).toBeGreaterThan(150);
    expect(Math.abs((await top()) - before)).toBeLessThan(2);
    expect(await area(page).evaluate((el) => el.scrollTop)).toBe(0);
  });

  test('a step across 100% lands on it', async ({ page }) => {
    await open(page, 'admin-dashboard');
    for (let i = 0; i < 6 && (await percent(page)) < 100; i++) {
      const before = await percent(page);

      await page.getByRole('button', { name: 'Zoom in' }).click();
      await expect.poll(() => percent(page)).not.toBe(before);
    }
    expect(await percent(page)).toBe(100);
  });

  test('Ctrl + + − 0 zoom and fit, and the browser never zooms the page', async ({ page }) => {
    await open(page, 'admin-dashboard');
    // what the page sees after the prototype's own listener: a key it took is already prevented
    await page.evaluate(() => {
      const seen: [string, boolean][] = [];

      (window as unknown as { seen: typeof seen }).seen = seen;
      window.addEventListener('keydown', (e) => seen.push([e.key, e.defaultPrevented]));
    });
    const fit = await percent(page);

    await page.keyboard.press('Control+=');
    await expect.poll(() => percent(page)).toBeGreaterThan(fit);
    const up = await percent(page);

    await page.keyboard.press('Control+-');
    await expect.poll(() => percent(page)).toBeLessThan(up);
    await page.keyboard.press('Control+=');
    await page.keyboard.press('Control+=');
    await page.keyboard.press('Control+0');
    await expect.poll(() => percent(page)).toBe(fit);
    const seen = (await page.evaluate(() => (window as unknown as { seen: [string, boolean][] }).seen)).filter(
      ([key]) => key !== 'Control',
    );

    expect(seen.filter(([, prevented]) => !prevented)).toEqual([]);
    expect(seen.length).toBe(5);
  });

  test('Ctrl + wheel zooms at the cursor and the browser does not', async ({ page }) => {
    await open(page, 'admin-dashboard');
    await page.evaluate(() => {
      const seen: boolean[] = [];

      (window as unknown as { wheelSeen: boolean[] }).wheelSeen = seen;
      window.addEventListener('wheel', (e) => seen.push(e.defaultPrevented), { passive: true });
    });
    const fit = await percent(page);
    const spin = async (steps: number) => {
      await page.keyboard.down('Control');
      for (let i = 0; i < steps; i++) await page.mouse.wheel(0, -120);
      await page.keyboard.up('Control');
    };

    // the point under the cursor is still under it as the zoom goes on (the first steps may stop at the edge of what can scroll)
    await page.mouse.move(700, 330);
    await spin(3);
    await expect.poll(() => percent(page)).toBeGreaterThan(fit + 20);
    const was = await percent(page);
    const before = (await frame(page).boundingBox())!;
    const [fx, fy] = [(700 - before.x) / before.width, (330 - before.y) / before.height];

    await spin(3);
    await expect.poll(() => percent(page)).toBeGreaterThan(was + 20);
    const after = (await frame(page).boundingBox())!;

    expect(Math.abs((700 - after.x) / after.width - fx)).toBeLessThan(0.02);
    expect(Math.abs((330 - after.y) / after.height - fy)).toBeLessThan(0.02);
    const seen = await page.evaluate(() => (window as unknown as { wheelSeen: boolean[] }).wheelSeen);

    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every(Boolean)).toBe(true);
    // a plain wheel scrolls, it does not zoom
    const level = await percent(page);

    await page.mouse.wheel(0, 200);
    expect(await percent(page)).toBe(level);
  });

  test('a link works at every zoom, the zoom stays on the next screen, and Fit is back after leaving', async ({
    page,
  }) => {
    await open(page, 'admin-dashboard');
    const fit = await percent(page);

    for (const _ of [1, 2, 3]) await page.keyboard.press('Control+=');
    const zoomed = await percent(page);

    expect(zoomed).toBeGreaterThan(fit);
    // a plain click on a link of the screen follows it, with the screen larger than the area
    await page
      .locator('.pd-stage__frame')
      .getByRole('button', { name: /catalog/i })
      .first()
      .click();
    // in Latest (Product mode) the catalogue is its open change, "Denser catalogue"; in Approved the approved screen
    await expect(page).toHaveURL(/#\/s\/admin-catalog(-v2)?$/);
    await expect(frame(page)).toBeVisible();
    expect(await percent(page)).toBe(zoomed);
    // the zoomed screen opens in the middle of the area, not at its left edge
    const centred = await area(page).evaluate((el) => ({ at: el.scrollLeft, max: el.scrollWidth - el.clientWidth }));

    expect(centred.at).toBeGreaterThan(centred.max / 2 - 2);
    expect(centred.at).toBeLessThan(centred.max / 2 + 2);
    // leaving the prototype gives the zoom up
    await page.getByRole('link', { name: 'Board', exact: true }).click();
    await expect(page.locator('.pd-world')).toBeVisible();
    await page.goto('/#/s/admin-dashboard');
    await expect(frame(page)).toBeVisible();
    expect(await percent(page)).toBe(fit);
  });

  test('a phone screen zooms too, and is dragged with Space held', async ({ page }) => {
    await open(page, 'plant-list');
    expect(await percent(page)).toBe(100);
    for (const _ of [1, 2, 3, 4, 5]) await page.keyboard.press('Control+=');
    await expect.poll(() => percent(page)).toBeGreaterThan(250);
    // the screen is taller than the area: Space and a drag scroll it
    const was = await area(page).evaluate((el) => el.scrollTop);

    await page.mouse.move(700, 500);
    await page.keyboard.down('Space');
    await expect(page.locator('.pd-pan')).toBeVisible();
    await page.mouse.down();
    await page.mouse.move(700, 380, { steps: 4 });
    await page.mouse.up();
    await page.keyboard.up('Space');
    await expect(page.locator('.pd-pan')).toHaveCount(0);
    expect(await area(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(was + 60);
    // and the press did not click anything on the screen
    await expect(page).toHaveURL(/#\/s\/plant-list$/);
  });

  test("the island carries the zoom controls in the prototype, without the board's view options", async ({ page }) => {
    await open(page, 'plant-list');
    await expect(page.getByRole('button', { name: 'Fit' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Zoom out' })).toBeVisible();
    // the board's view options (filters) are not offered where they do not apply
    await expect(page.locator('.pd-viewmenu')).toHaveCount(0);
  });
});
