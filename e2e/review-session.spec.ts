import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// Going through a change: a screen picked in the change's list starts a review session; the board goes to the screen
// (on another page too, zoomed in on arrival), the item stays lit, the top of the right panel steps on with Next and
// Previous, and only ✕ ends it. On the review page each screen scrolls on its own. With the team's review in stages the
// UX and UI versions of a screen stand beside the approved one, and each screen is moved on and approved by itself.
const DEMO = resolve(dirname(fileURLToPath(import.meta.url)), '../demo');
const STATUS = resolve(DEMO, '.orbito/status.json');
const SETTINGS = resolve(DEMO, '.orbito/settings.json');
const PLANTS = resolve(DEMO, 'flows/plants.flow.ts');

const cardOf = (page: Page, id: string) => page.locator(`[data-pd-card][data-screen="${id}"]`).first();
/** The board's zoom, from where the world is drawn. */
const zoomOf = (page: Page) =>
  page.locator('.pd-world').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
const openChange = async (page: Page, name: string) => {
  await page.keyboard.press('Escape');
  const back = page.getByRole('button', { name: 'Everything to review' });

  if (await back.isVisible()) await back.click();
  await page.locator('.pd-queue__change', { hasText: name }).click();
};

test.describe('a review session on the board', () => {
  test('a screen picked in the list is shown and lit, Next steps on, and ✕ ends the session', async ({ page }) => {
    await page.goto('/#/board/plants');
    await expect(cardOf(page, 'plant-list')).toBeVisible();
    await openChange(page, 'Care notes first');
    // no "show it on the board": the list is the way in
    await expect(page.getByRole('button', { name: 'Show it on the board' })).toHaveCount(0);
    await page.locator('.pd-queue__screens button.pd-queue__screen').first().click();
    const bar = page.locator('.pd-revbar');

    await expect(bar).toContainText('Care notes first');
    await expect(bar).toContainText('1 of 2');
    await expect(cardOf(page, 'plant-detail-v3')).toHaveClass(/pd-card--flash/);
    await bar.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(bar).toContainText('2 of 2');
    await expect(page.locator('.pd-insp__head')).toContainText('Watered');
    // a click on the empty board leaves the selection, not the session: the change is in the panel with the same
    // navigation for its head (one head, not two) and its screen lit
    await page.keyboard.press('Escape');
    await expect(page.locator('.pd-revbar')).toHaveCount(0);
    const nav = page.locator('.pd-queue__nav');

    await expect(nav).toContainText('2 of 2');
    await expect(page.locator('.pd-queue__screens li.is-current')).toContainText('Watered');
    await expect(page.locator('.pd-insp__hint')).toHaveCount(0);
    await nav.getByRole('button', { name: 'End the review of this change' }).click();
    await expect(page.locator('.pd-queue__nav')).toHaveCount(0);
    await expect(page.locator('.pd-queue__title')).toHaveText('Care notes first');
  });

  test('another screen picked during a review has a panel of its own, and Esc with nothing selected ends the review', async ({
    page,
  }) => {
    await page.goto('/#/board/plants');
    await expect(cardOf(page, 'plant-list')).toBeVisible();
    await openChange(page, 'Care notes first');
    await page.locator('.pd-queue__screens button.pd-queue__screen').first().click();
    await expect(page.locator('.pd-revbar')).toContainText('1 of 2');
    // a screen outside the change: no review bar over it, nothing covers its details
    await cardOf(page, 'plant-list').click();
    await expect(page.locator('.pd-insp__head')).toContainText('List');
    await expect(page.locator('.pd-revbar')).toHaveCount(0);
    // the first Esc leaves the selection (the change waits in the panel), the second leaves the review
    await page.keyboard.press('Escape');
    await expect(page.locator('.pd-queue__nav')).toContainText('1 of 2');
    await page.keyboard.press('Escape');
    await expect(page.locator('.pd-queue__nav')).toHaveCount(0);
    await expect(page.locator('.pd-queue__screens li.is-current')).toHaveCount(0);
  });

  test('a screen on another page opens that page zoomed in on the screen, not on its first view', async ({ page }) => {
    await page.goto('/#/board/plants');
    await expect(cardOf(page, 'plant-list')).toBeVisible();
    await openChange(page, 'Denser catalogue');
    await page.locator('.pd-queue__screens button.pd-queue__screen').first().click();
    await expect(page).toHaveURL(/#\/board\/admin$/);
    await expect(page.locator('.pd-insp__head')).toContainText('Plant catalogue');
    await expect.poll(() => zoomOf(page)).toBeGreaterThanOrEqual(0.69);
  });

  test('from Approved, a screen on another page opens that page in Latest, on the screen', async ({ page }) => {
    await page.goto('/#/board/plants');
    await expect(cardOf(page, 'plant-list')).toBeVisible();
    await page.getByRole('radio', { name: 'Approved' }).click();
    await openChange(page, 'Denser catalogue');
    await page.locator('.pd-queue__screens button.pd-queue__screen').first().click();
    await expect(page).toHaveURL(/#\/board\/admin$/);
    await expect(page.getByRole('radio', { name: /Latest/ })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.pd-insp__head')).toContainText('Plant catalogue');
  });
});

test('on the review page each screen scrolls on its own, and a click does not scroll it back', async ({ page }) => {
  await page.goto('/#/review/change%3Aux-audit/plant-detail-v2');
  const before = page.locator('.pd-review__side').first();

  await expect(before.locator('[data-pd-content]')).toBeAttached();
  const box = (await before.locator('.pd-review__frame').boundingBox())!;
  const scrolled = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.pd-review__side')].map(
        (s) => s.querySelector<HTMLElement>('[data-pd-scroll]')?.scrollTop ?? 0,
      ),
    );

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 400);
  await expect.poll(async () => (await scrolled())[0]).toBeGreaterThan(50);
  expect((await scrolled())[1]).toBe(0);
  const at = (await scrolled())[0];

  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  expect((await scrolled())[0]).toBe(at);
});

test('the review page steps through a change with soft buttons and a list whose arrow sits inside it', async ({
  page,
}) => {
  await page.goto('/#/review/change%3Acare-notes');
  const step = page.locator('.pd-review__step');
  const next = step.getByRole('button', { name: 'Next screen of this change' });

  await expect(next).toBeVisible();
  // secondary buttons: the accent's light fill, not a white button that looks switched off
  const fill = await next.evaluate((el) => getComputedStyle(el).backgroundColor);
  const soft = await page.evaluate(() => {
    const probe = document.createElement('i');
    probe.style.color = 'var(--pd-accent-soft)';
    document.body.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  });
  expect(fill).toBe(soft);
  // the list draws its own arrow: centred in its height, a little in from the right edge, never against it
  const select = (await step.locator('select').boundingBox())!;
  const arrow = (await step.locator('.pd-review__pick > svg').boundingBox())!;
  expect(await step.locator('select').evaluate((el) => getComputedStyle(el).appearance)).toBe('none');
  expect(Math.abs(arrow.y + arrow.height / 2 - (select.y + select.height / 2))).toBeLessThan(1);
  const gap = select.x + select.width - (arrow.x + arrow.width);
  expect(gap).toBeGreaterThanOrEqual(8);
  expect(gap).toBeLessThanOrEqual(12);
  // what the approval commits is the AI's business, not the reviewer's: no line about the commit and the tag
  await expect(page.locator('.pd-review__foot')).not.toContainText('commit');
});

test.describe('a review in stages', () => {
  const flows = readFileSync(PLANTS, 'utf8');
  const status = readFileSync(STATUS, 'utf8');
  const hadSettings = existsSync(SETTINGS);
  const settings = hadSettings ? readFileSync(SETTINGS, 'utf8') : '';

  test.beforeEach(() => {
    // the UX audit gets a UI version of the detail screen (the screen the second change uses, as a stand-in)
    writeFileSync(
      PLANTS,
      flows.replace(
        "screens: [{ id: 'plant-detail-v2', replaces: 'plant-detail', findings: [1, 2] }]",
        "screens: [{ id: 'plant-detail-v2', replaces: 'plant-detail', findings: [1, 2], stage: 'ux' }, { id: 'plant-detail-v3', replaces: 'plant-detail', stage: 'ui' }]",
      ),
    );
    writeFileSync(SETTINGS, '{ "reviewStages": true }\n');
  });
  test.afterEach(() => {
    writeFileSync(PLANTS, flows);
    writeFileSync(STATUS, status);
    if (hadSettings) writeFileSync(SETTINGS, settings);
    else rmSync(SETTINGS, { force: true });
  });

  test('shows Approved, UX and UI side by side, and a screen is approved by itself before the change', async ({
    page,
  }) => {
    await page.goto('/#/review/change%3Aux-audit');
    await expect(page.locator('.pd-review__cap b')).toHaveText(['Approved', 'UX', 'UI']);
    await expect(page.locator('.pd-review [data-pd-content]')).toHaveCount(3);
    const approveChange = page.getByRole('button', { name: 'Approve change' });

    await expect(approveChange).toBeDisabled();
    await page.getByRole('button', { name: 'Approve screen' }).click();
    await expect
      .poll(() => JSON.parse(readFileSync(STATUS, 'utf8'))['change:ux-audit@plant-detail']?.status)
      .toBe('approved');
    await expect(page.locator('.pd-review__saves').first()).toContainText('1 of 1 screens approved');
    await expect(approveChange).toBeEnabled();
  });

  test('a screen at UX says where it goes next, and moving it is saved per screen', async ({ page }) => {
    writeFileSync(
      PLANTS,
      flows.replace(
        "screens: [{ id: 'plant-detail-v2', replaces: 'plant-detail', findings: [1, 2] }]",
        "screens: [{ id: 'plant-detail-v2', replaces: 'plant-detail', findings: [1, 2], stage: 'ux' }]",
      ),
    );
    await page.goto('/#/review/change%3Aux-audit');
    await expect(page.locator('.pd-review__cap b')).toHaveText(['Approved', 'UX']);
    await page.getByRole('button', { name: 'Finish UX → UI' }).click();
    await expect.poll(() => JSON.parse(readFileSync(STATUS, 'utf8'))['change:ux-audit@plant-detail']?.stage).toBe('ui');
    await expect(page.getByRole('button', { name: 'Approve screen' })).toBeVisible();
  });

  test('a change made before stages were on starts as UX, and a screen moved to UI says how to get its UI version', async ({
    page,
  }) => {
    writeFileSync(PLANTS, flows);
    await page.goto('/#/review/change%3Aux-audit');
    await expect(page.locator('.pd-review__cap b')).toHaveText(['Approved', 'UX']);
    await expect(page.locator('.pd-review__tomake')).toHaveCount(0);
    await page.getByRole('button', { name: 'Finish UX → UI' }).click();
    await expect(page.locator('.pd-review__tomake')).toContainText('Make the UI version of');
  });
});
