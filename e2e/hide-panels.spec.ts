// Ctrl+\ (Cmd+\ on a Mac) hides and shows both side panels, like Figma's Show/Hide UI.
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { clearSettings } from './settings-helpers.ts';

const DEMO = resolve(dirname(fileURLToPath(import.meta.url)), '../demo');

const shell = (page: Page) => page.locator('.pd-shell');
const both = async (page: Page, open: boolean) => {
  if (open) await expect(shell(page)).not.toHaveClass(/no-drawer|no-inspector/);
  else await expect(shell(page)).toHaveClass(/no-drawer.*no-inspector|no-inspector.*no-drawer/);
};
// the app is up and its key listeners are on (a key pressed in the first moments after the page loads reaches nothing yet)
const open = async (page: Page, address: string) => {
  await page.goto(address);
  await expect(page.locator('.pd-island')).toBeVisible();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
};
const drawerButton = (page: Page) => page.locator('.pd-top .pd-iconbtn').first();
const inspectorButton = (page: Page) => page.locator('.pd-top .pd-iconbtn').last();

test.describe('Ctrl + backslash hides and shows both panels', () => {
  for (const [view, address] of [
    ['the board', '/#/board/plants'],
    ['the flows', '/#/flows/plants'],
    ['the prototype', '/#/s/plant-list'],
  ] as const)
    test(`in ${view}: hides both, brings both back`, async ({ page }) => {
      await open(page, address);
      await both(page, true);
      await page.keyboard.press('Control+\\');
      await both(page, false);
      await expect(page.locator('.pd-drawer')).toHaveCount(0);
      await expect(page.locator('.pd-inspector')).toHaveCount(0);
      await page.keyboard.press('Control+\\');
      await both(page, true);
      await expect(page.locator('.pd-drawer')).toBeVisible();
    });

  test('with one panel open it hides it too, and brings back the ones that were open', async ({ page }) => {
    await open(page, '/#/board/plants');
    await inspectorButton(page).click();
    await expect(shell(page)).toHaveClass(/no-inspector/);
    await page.keyboard.press('Control+\\');
    await both(page, false);
    await page.keyboard.press('Control+\\');
    await expect(shell(page)).not.toHaveClass(/no-drawer/);
    await expect(shell(page)).toHaveClass(/no-inspector/);
    // the last panel closed by hand: the key brings back that one
    await drawerButton(page).click();
    await both(page, false);
    await page.keyboard.press('Control+\\');
    await expect(shell(page)).not.toHaveClass(/no-drawer/);
    await expect(shell(page)).toHaveClass(/no-inspector/);
    // the other one opened by hand instead: the key hides it, and brings that one back
    await page.keyboard.press('Control+\\');
    await inspectorButton(page).click();
    await expect(shell(page)).toHaveClass(/no-drawer/);
    await expect(shell(page)).not.toHaveClass(/no-inspector/);
    await page.keyboard.press('Control+\\');
    await both(page, false);
    await page.keyboard.press('Control+\\');
    await expect(shell(page)).toHaveClass(/no-drawer/);
    await expect(shell(page)).not.toHaveClass(/no-inspector/);
  });

  test('not while typing', async ({ page }) => {
    await open(page, '/#/board/plants');
    await page.locator('.pd-search__input').click();
    await page.keyboard.press('Control+\\');
    await both(page, true);
  });

  test('not while a menu has the keyboard', async ({ page }) => {
    await open(page, '/#/board/plants');
    await page.getByRole('button', { name: /^Mode/ }).click();
    await expect(page.locator('.pd-modemenu')).toBeVisible();
    await page.keyboard.press('Control+\\');
    await both(page, true);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+\\');
    await both(page, false);
  });

  test('not while the welcome dialog is open', async ({ page }) => {
    // the dialog is for someone with no name saved: a test before this one may have saved one, so start as a newcomer
    clearSettings(DEMO);
    await expect
      .poll(
        async () =>
          ((await (await page.request.get('/__orbito/settings')).json()) as { local?: { name?: string } }).local?.name,
      )
      .toBeUndefined();
    await page.addInitScript(() => localStorage.removeItem('pd.welcomed'));
    await open(page, '/#/board/plants');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Control+\\');
    await both(page, true);
  });

  test('the two panel buttons say so in their tooltips', async ({ page }) => {
    await open(page, '/#/board/plants');
    // the key is named as the computer's own (Ctrl, or ⌘ on a Mac)
    for (const button of [drawerButton(page), inspectorButton(page)])
      await expect(button).toHaveAttribute('data-tip', /(Ctrl|⌘)\+\\ hides or shows both panels/);
  });

  test('other keys with Ctrl do nothing', async ({ page }) => {
    await open(page, '/#/board/plants');
    await page.keyboard.press('Control+Shift+\\');
    await page.keyboard.press('Control+/');
    await both(page, true);
  });
});
