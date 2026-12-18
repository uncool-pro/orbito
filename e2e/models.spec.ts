import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { clearSettings } from './settings-helpers.ts';

const DEMO = resolve(dirname(fileURLToPath(import.meta.url)), '../demo');
const MINE = join(DEMO, '.orbito/local/models.json');
const TEAM = join(DEMO, '.orbito/settings.json');
const PERSON = join(DEMO, '.orbito/local/settings.json');

// the tests that choose a mode leave the demo as it was
test.beforeEach(() => clearSettings(DEMO));
test.afterAll(() => clearSettings(DEMO));

// a file written by hand into the person's folder, which a fresh project does not have yet
const writeMine = (text: string) => {
  mkdirSync(dirname(MINE), { recursive: true });
  writeFileSync(MINE, text);
};
/**
 * The person's model mode as the file says it. The board writes the file while a test polls it: a file not there yet,
 * or caught half written, reads as no mode, and the poll asks again until it parses.
 */
const mine = (): { models?: string } => {
  try {
    return JSON.parse(readFileSync(MINE, 'utf8')) as { models?: string };
  } catch {
    return {};
  }
};
const capsule = (page: Page) => page.locator('.pd-powercap');
const power = (page: Page) => capsule(page).getByRole('switch');
// a file written by hand: wait until the dev server answers with what was written (no fixed wait), then open the board
const settle = (page: Page, expected: { models?: string; team?: string }) =>
  expect
    .poll(async () => {
      const got = (await (await page.request.get('/__orbito/settings')).json()) as {
        team?: { models?: string };
        models?: { personal?: string };
      };

      return { models: got.models?.personal, team: got.team?.models };
    })
    .toEqual(expect.objectContaining(expected));
const board = async (page: Page) => {
  await page.goto('/#/board/plants');
  await expect(power(page)).toBeVisible();
};

test.describe('the models power switch', () => {
  test('sits in one capsule with the link to the satellites, and starts calm on Optimal', async ({ page }) => {
    await board(page);
    await expect(capsule(page).getByRole('link', { name: 'Satellites' })).toHaveAttribute('href', '#/satellites');
    await expect(power(page)).toHaveAttribute('aria-checked', 'false');
    await expect(capsule(page)).toContainText('Optimal');
    await expect(capsule(page)).not.toHaveClass(/is-high/);
    // the old badge is gone: nothing else of the top bar says "Models: ..."
    await expect(page.getByText('Models: optimal')).toHaveCount(0);
    await capsule(page).getByRole('link', { name: 'Satellites' }).click();
    await expect(page).toHaveURL(/#\/satellites$/);
  });

  test('flips the mode at once and writes only your own file', async ({ page }) => {
    await board(page);
    await power(page).click();
    // the board answers in the same moment, before the file is written
    await expect(power(page)).toHaveAttribute('aria-checked', 'true', { timeout: 500 });
    await expect(capsule(page)).toHaveClass(/is-high/);
    await expect(capsule(page)).toContainText('High');
    await expect.poll(() => (existsSync(MINE) ? mine().models : undefined)).toBe('high');
    // neither the team's file nor your name and role file is touched
    expect(existsSync(TEAM)).toBe(false);
    expect(existsSync(PERSON)).toBe(false);
    await power(page).click();
    await expect(power(page)).toHaveAttribute('aria-checked', 'false', { timeout: 500 });
    await expect.poll(() => mine().models).toBe('optimal');
  });

  test('keeps what else is in your file, and the team default stays as it is', async ({ page }) => {
    writeMine('{ "models": "optimal", "theme": "dark" }\n');
    writeFileSync(TEAM, '{ "models": "high" }\n');
    await settle(page, { models: 'optimal', team: 'high' });
    await board(page);
    // your own choice wins over the team's default
    await expect(power(page)).toHaveAttribute('aria-checked', 'false');
    await power(page).click();
    await expect.poll(() => mine().models).toBe('high');
    expect(JSON.parse(readFileSync(MINE, 'utf8'))).toEqual({ models: 'high', theme: 'dark' });
    expect(JSON.parse(readFileSync(TEAM, 'utf8'))).toEqual({ models: 'high' });
  });

  test('follows the team default until you choose, and a press then is your own choice', async ({ page }) => {
    writeFileSync(TEAM, '{ "models": "high" }\n');
    await settle(page, { team: 'high' });
    await board(page);
    await expect(power(page)).toHaveAttribute('aria-checked', 'true');
    expect(existsSync(MINE)).toBe(false);
    await power(page).click();
    await expect.poll(() => (existsSync(MINE) ? mine().models : undefined)).toBe('optimal');
    expect(JSON.parse(readFileSync(TEAM, 'utf8'))).toEqual({ models: 'high' });
  });

  test('takes in a change made elsewhere (orbito models) without a reload', async ({ page }) => {
    await board(page);
    await page.evaluate(() => {
      (window as unknown as { __kept: boolean }).__kept = true;
    });
    writeMine('{ "models": "high" }\n');
    await expect(power(page)).toHaveAttribute('aria-checked', 'true');
    expect(await page.evaluate(() => (window as unknown as { __kept?: boolean }).__kept)).toBe(true);
  });

  test('says what the mode does, where the choice lives and what a press does, on hover and on focus', async ({
    page,
  }) => {
    await board(page);
    const tip = page.getByRole('tooltip');

    await expect(tip).toBeHidden();
    await power(page).hover();
    await expect(tip).toBeVisible();
    await expect(tip).toContainText('Fewer tokens');
    await expect(tip).toContainText('Your choice, only on this computer. The team default is Optimal.');
    await expect(tip).toContainText('Press to switch to High.');
    await page.mouse.move(5, 400);
    await expect(tip).toBeHidden();
    // after a click with the mouse the tooltip does not stay open
    await power(page).click();
    await page.mouse.move(5, 400);
    await expect(tip).toBeHidden();
    // the keyboard opens it, and Enter flips the switch
    await capsule(page).getByRole('link', { name: 'Satellites' }).focus();
    await page.keyboard.press('Tab');
    await expect(power(page)).toBeFocused();
    await expect(tip).toBeVisible();
    await expect(tip).toContainText('More care, more tokens');
    await expect(tip).toContainText('The team default stays Optimal.');
    await expect(tip).toContainText('Press to switch to Optimal.');
    await page.keyboard.press('Enter');
    await expect(power(page)).toHaveAttribute('aria-checked', 'false');
  });

  test('burns only in High: the glow and the sparks run, and are paused in Optimal', async ({ page }) => {
    await board(page);
    // the looping CSS animations of the capsule (a transition that settles in 200 ms is not one of them)
    const loops = (state: 'running' | 'paused') => () =>
      page.evaluate(
        (s) =>
          document
            .getAnimations()
            .filter(
              (a) => a instanceof CSSAnimation && (a.effect as KeyframeEffect | null)?.target?.closest('.pd-powercap'),
            )
            .filter((a) => a.playState === s).length,
        state,
      );

    expect(await loops('running')()).toBe(0);
    expect(await loops('paused')()).toBeGreaterThanOrEqual(6);
    await power(page).click();
    await expect.poll(loops('running')).toBeGreaterThanOrEqual(7);
    // only opacity and transform move (nothing that makes the page lay out or repaint around it)
    const props = await page.evaluate(() =>
      [
        ...new Set(
          document
            .getAnimations()
            .filter(
              (a) => a instanceof CSSAnimation && (a.effect as KeyframeEffect | null)?.target?.closest('.pd-powercap'),
            )
            .flatMap((a) => (a.effect as KeyframeEffect).getKeyframes().flatMap((k) => Object.keys(k))),
        ),
      ].filter((k) => !['offset', 'easing', 'composite', 'computedOffset'].includes(k)),
    );

    expect(props.sort()).toEqual(['opacity', 'transform']);
    await power(page).click();
    await expect.poll(loops('running')).toBe(0);
  });

  test('with reduced motion nothing animates: the glow is still', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await board(page);
    await power(page).click();
    await expect(power(page)).toHaveAttribute('aria-checked', 'true');
    // no animation and no transition of the capsule at all, not even a settling one
    const moving = await page.evaluate(
      () =>
        document.getAnimations().filter((a) => (a.effect as KeyframeEffect | null)?.target?.closest('.pd-powercap'))
          .length,
    );

    expect(moving).toBe(0);
    const glow = page.locator('.pd-powercap .pd-ember__halo--near');

    await expect(glow).toBeVisible();
    expect(Number(await glow.evaluate((el) => getComputedStyle(el).opacity))).toBeGreaterThan(0.5);
    await expect(page.locator('.pd-powercap .pd-ember__spark').first()).toBeHidden();
  });

  test('shows why a press was refused, and the switch jumps back', async ({ page }) => {
    await page.route('**/__orbito/settings', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({
              error:
                'This file is read-only here. In Docker, add the settings lines to compose.yaml (see UPGRADE_NOTES.md)',
            }),
          })
        : route.fallback(),
    );
    await board(page);
    await power(page).click();
    await expect(power(page)).toHaveAttribute('aria-checked', 'false');
    // the reason is on screen without hovering: the person who clicked and moved on still sees it
    await page.mouse.move(5, 400);
    await expect(page.getByRole('tooltip')).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'This file is read-only here' })).toBeVisible();
    expect(existsSync(MINE)).toBe(false);
  });

  test('sits at the foot of the left panel, next to Settings, and fits it; the top bar has room for Export', async ({
    page,
  }) => {
    for (const width of [1440, 1024]) {
      await page.setViewportSize({ width, height: 800 });
      await board(page);
      await expect(page.locator('.pd-top .pd-powercap')).toHaveCount(0);
      for (const high of [false, true]) {
        if (high !== ((await power(page).getAttribute('aria-checked')) === 'true')) await power(page).click();
        const fits = await page.evaluate(() => {
          const foot = document.querySelector('.pd-drawer__foot') as HTMLElement;
          const cap = document.querySelector('.pd-powercap') as HTMLElement;
          const settings = document.querySelector('.pd-drawer__settings') as HTMLElement;
          const bar = document.querySelector('.pd-top') as HTMLElement;
          const exp = (document.querySelector('.pd-export') as HTMLElement).getBoundingClientRect();
          const search = (document.querySelector('.pd-search') as HTMLElement).getBoundingClientRect();
          const a = cap.getBoundingClientRect();
          const f = foot.getBoundingClientRect();

          return {
            // the glow of High may spill past the switch, as it did in the top bar; the row itself stays inside the panel
            inFoot: foot.contains(cap) && a.left >= f.left && a.right <= f.right,
            aboveSettings: a.bottom <= settings.getBoundingClientRect().top,
            barOverflow: bar.scrollWidth > bar.clientWidth,
            exportApart: exp.right <= search.left,
          };
        });

        expect(fits).toEqual({
          inFoot: true,
          aboveSettings: true,
          barOverflow: false,
          exportApart: true,
        });
      }
      await power(page).click();
    }
  });
});

test.describe('the models card and the settings row', () => {
  test('the Satellites page has a compact card above the list, with the same switch', async ({ page }) => {
    await page.goto('/#/satellites');
    const card = page.locator('.pd-models-card');
    const sw = card.getByRole('switch');

    await expect(card).toBeVisible();
    await expect(card).toContainText('Models');
    await expect(card).toContainText('Fewer tokens');
    await expect(card).toContainText('More care, more tokens');
    // one short row of it, not a block that pushes the list down
    const box = await card.boundingBox();

    expect(box!.height).toBeLessThan(130);
    expect((await page.locator('.pd-sats__list').boundingBox())!.y).toBeLessThan(450);
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'true', { timeout: 500 });
    await expect.poll(() => (existsSync(MINE) ? mine().models : undefined)).toBe('high');
    // the glow stays inside the card: its border stays the calm one
    expect(await card.evaluate((el) => getComputedStyle(el).overflow)).toBe('hidden');
    // either mode can be pressed too
    await card.getByRole('button', { name: /^Optimal/ }).click();
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    await expect.poll(() => mine().models).toBe('optimal');
    // what each mode does is one press away
    await expect(card).not.toContainText('Sonnet with high effort');
    await card.getByRole('button', { name: /What each mode does/ }).click();
    await expect(card).toContainText('Sonnet with high effort plays the synthetic personas.');
    await expect(card).toContainText('one effort step up');
  });

  test('Settings > Only me has a Models row, and it agrees with the left panel', async ({ page }) => {
    await page.goto('/#/settings');
    const row = page.locator('.pd-set__row--models');

    await expect(row).toContainText('Models');
    await expect(row).toContainText('Optimal: fewer tokens. High: more care, more tokens.');
    await expect(page.locator('.pd-set__card', { hasText: 'Only me' })).toContainText('Saved in .orbito/local/');
    await row.getByRole('switch').click();
    await expect(row.getByRole('switch')).toHaveAttribute('aria-checked', 'true', { timeout: 500 });
    await expect(power(page)).toHaveAttribute('aria-checked', 'true');
    await expect.poll(() => (existsSync(MINE) ? mine().models : undefined)).toBe('high');
    expect(existsSync(TEAM)).toBe(false);
    // the same choice is there on the satellites page
    await page.goto('/#/satellites');
    await expect(page.locator('.pd-models-card').getByRole('switch')).toHaveAttribute('aria-checked', 'true');
  });
});
