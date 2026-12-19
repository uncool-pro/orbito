// Keyboard and pointer fixes in the shell: Space on a focused control in the prototype, the feature heads' addresses, the
// states of the Dev panel in the prototype, and the View and Mode menus (outside click, Esc, arrows).
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { chooseMode } from './settings-helpers.ts';

const HIDE_UI = 'Control+Backslash';

// the app is up and its key listeners are on
const open = async (page: Page, address: string) => {
  await page.goto(address);
  await expect(page.locator('.pd-island')).toBeVisible();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
};
const shell = (page: Page) => page.locator('.pd-shell');

test.describe('Space in the prototype', () => {
  test('presses the focused control: a size button changes the size', async ({ page }) => {
    await open(page, '/#/s/plant-list');
    const sizes = page.locator('.pd-sizes button');
    const title = await sizes.and(page.locator('[aria-pressed="false"]')).first().getAttribute('title');
    const other = page.locator(`.pd-sizes button[title="${title}"]`);

    await other.focus();
    await page.keyboard.press('Space');
    await expect(other).toHaveAttribute('aria-pressed', 'true');
  });

  test('presses an island button, and the Mode menu button', async ({ page }) => {
    await open(page, '/#/s/plant-list');
    const before = await page.locator('.pd-island__zoom span').textContent();

    await page.getByRole('button', { name: 'Zoom in' }).focus();
    await page.keyboard.press('Space');
    await expect(page.locator('.pd-island__zoom span')).not.toHaveText(before ?? '');
    await page.getByRole('button', { name: /^Mode/ }).focus();
    await page.keyboard.press('Space');
    await expect(page.locator('.pd-modemenu')).toBeVisible();
  });

  test('still pans when nothing has the focus', async ({ page }) => {
    await open(page, '/#/s/plant-list');
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.down('Space');
    await expect(page.locator('.pd-pan')).toBeVisible();
    await page.keyboard.up('Space');
    await expect(page.locator('.pd-pan')).toHaveCount(0);
  });
});

test('a feature head in the flows diagram links to its own flow, as the page and the flow', async ({ page }) => {
  await open(page, '/#/flows/plants');
  const head = page.locator('a.pd-dg-head').first();
  const href = await head.getAttribute('href');
  const key = await head.getAttribute('data-pd-feature');

  expect(href).toBe(`#/flows/plants/${key}`);
  await head.click();
  await expect(page).toHaveURL(new RegExp(`#/flows/plants/${key}$`));
});

test('in the Dev panel, a state clicked in the prototype opens that screen on the stage', async ({ page }) => {
  await open(page, '/#/s/plant-list');
  await chooseMode(page, 'Dev Handoff');
  const states = page.locator('.pd-inspector--code .pd-dev__state');

  await expect(states).toHaveCount(2);
  await states.and(page.locator(':not(.is-on)')).first().click();
  await expect(page).toHaveURL(/#\/s\/plant-list-empty$/);
  await expect(page.locator('.pd-inspector--code .pd-dev__state.is-on')).toContainText('PL-06');
});

test.describe('menus', () => {
  test('the View menu closes on a press outside, and the Hide UI key works again', async ({ page }) => {
    await open(page, '/#/board/plants');
    await page.locator('.pd-viewmenu summary').click();
    await expect(page.locator('.pd-viewmenu')).toHaveAttribute('open', '');
    await page.mouse.click(700, 300);
    await expect(page.locator('.pd-viewmenu')).not.toHaveAttribute('open', '');
    await page.keyboard.press(HIDE_UI);
    await expect(shell(page)).toHaveClass(/no-drawer.*no-inspector|no-inspector.*no-drawer/);
  });

  test('the View menu closes with Esc, and the focus is back on its button', async ({ page }) => {
    await open(page, '/#/board/plants');
    await page.locator('.pd-viewmenu summary').click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.pd-viewmenu')).not.toHaveAttribute('open', '');
    await expect(page.locator('.pd-viewmenu summary')).toBeFocused();
  });

  test('the Mode menu closes on a press outside and with Esc, and its arrows reach the link to the satellites', async ({
    page,
  }) => {
    await open(page, '/#/board/plants');
    const button = page.getByRole('button', { name: /^Mode/ });

    await button.click();
    await expect(page.locator('.pd-modemenu')).toBeVisible();
    await page.mouse.click(700, 300);
    await expect(page.locator('.pd-modemenu')).toHaveCount(0);
    await button.click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.pd-modemenu')).toHaveCount(0);
    await button.click();
    await page.keyboard.press('End');
    await expect(page.getByRole('menuitem', { name: /Satellites/ })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitemradio').first()).toBeFocused();
  });
});

test('the Hide UI key after closing both panels by hand brings back the one closed last', async ({ page }) => {
  await open(page, '/#/board/plants');
  const drawer = page.locator('.pd-top .pd-iconbtn').first();
  const inspector = page.locator('.pd-top .pd-iconbtn').last();

  await drawer.click();
  await inspector.click();
  await expect(shell(page)).toHaveClass(/no-drawer.*no-inspector|no-inspector.*no-drawer/);
  await page.keyboard.press(HIDE_UI);
  await expect(shell(page)).toHaveClass(/no-drawer/);
  await expect(shell(page)).not.toHaveClass(/no-inspector/);
});
