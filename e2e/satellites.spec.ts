import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { expect, type Page, test } from '@playwright/test';

test.describe('satellites page', () => {
  test('shows your orbit on the left and the satellites on the right', async ({ page }) => {
    await page.goto('/#/satellites');
    await expect(page.locator('.pd-sats h1')).toHaveText('Satellites');
    await expect(page.locator('.pd-stats')).toContainText('satellites');
    // the orbit is the line above the list, not a row of it
    await expect(page.locator('.pd-sat--orbit')).toContainText('the orbit');
    await expect(page.locator('.pd-sats__list [data-satellite="orbit"]')).toHaveCount(0);
    await expect(page.locator('.pd-sats__list [data-satellite="product-design"]')).toContainText('Product Design');
    // the moons of the group have no rows of their own
    await expect(page.locator('.pd-sats__list [data-satellite="ux-design"]')).toHaveCount(0);
    await expect(page.locator('.pd-orbit')).toContainText('your product');
    // the visible text never names the AI by its brand
    await expect(page.locator('.pd-sats')).not.toContainText('Claude');
  });

  test('the left half stays while the list scrolls', async ({ page }) => {
    await page.goto('/#/satellites');
    const orbit = page.locator('.pd-sats__orbit');
    const before = await orbit.boundingBox();

    await page.locator('.pd-sats__side').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect.poll(() => page.locator('.pd-sats__side').evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await orbit.boundingBox()).toEqual(before);
    await expect(page.locator('#create-satellite')).toBeInViewport();
  });

  test('a satellite that is always on has a padlock and no switch to move', async ({ page }) => {
    await page.goto('/#/satellites');
    const locked = page.locator('[data-satellite="product-design"] .pd-switch');

    await expect(locked).toBeDisabled();
    await expect(locked).toHaveAttribute('aria-checked', 'true');
    await expect(locked.locator('svg')).toBeVisible();
    await expect(page.locator('[data-satellite="dev"] .pd-switch')).toBeEnabled();
  });

  test('a switch asks the dev server, and a refusal shows in its row', async ({ page }) => {
    const asked: unknown[] = [];

    await page.route('**/__orbito/satellites', async (route) => {
      asked.push(route.request().postDataJSON());
      await route.fulfill({ status: 400, json: { error: 'The team keeps this one on' } });
    });
    await page.goto('/#/satellites');
    await page.locator('[data-satellite="dev"] .pd-switch').click();
    await expect(page.locator('[data-satellite="dev"] .pd-sat__error')).toContainText('The team keeps this one on');
    expect(asked).toEqual([{ id: 'dev', on: false }]);
    // the switch went back to what the data says
    await expect(page.locator('[data-satellite="dev"] .pd-switch')).toHaveAttribute('aria-checked', 'true');
  });

  // where a satellite stands in the picture (its own units, 610 × 440): the loop sets it as the translate of the orb
  const stands = (page: Page, id: string) =>
    page.locator(`.pd-orbit__sat[data-satellite="${id}"]`).evaluate((el) => {
      const [x, y] = (el as HTMLElement).style.translate.split(' ').map(parseFloat);

      return { x: x as number, y: y as number };
    });

  test('the orbit drifts: the satellites move along it, together', async ({ page }) => {
    await page.goto('/#/satellites');
    await expect(page.locator('.pd-orbit__sat[data-satellite="dev"]')).toBeVisible();
    const before = [await stands(page, 'dev'), await stands(page, 'product-design')];
    // wait for the state, not for a time: the orbit has turned by a few units
    await expect
      .poll(async () =>
        Math.hypot((await stands(page, 'dev')).x - before[0]!.x, (await stands(page, 'dev')).y - before[0]!.y),
      )
      .toBeGreaterThan(5);
    const after = [await stands(page, 'dev'), await stands(page, 'product-design')];
    // both turned the same way round the orbit, none stayed behind
    for (const i of [0, 1])
      expect(Math.hypot(after[i]!.x - before[i]!.x, after[i]!.y - before[i]!.y)).toBeGreaterThan(5);
  });

  test('with reduced motion the orbit stands still', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#/satellites');
    await expect(page.locator('.pd-orbit__sat[data-satellite="dev"]')).toBeVisible();
    const before = await stands(page, 'dev');
    await page.waitForTimeout(600);
    expect(await stands(page, 'dev')).toEqual(before);
  });

  test('a satellite that has just come on is sent in from the bottom right on a thin line and lands with a halo; reduced motion skips it', async ({
    page,
  }) => {
    // the last picture this tab saw had only Product Design: as after switching the others on (a switch reloads)
    const before = () => sessionStorage.setItem('orbito:orbit-picture', JSON.stringify([['product-design', false]]));
    await page.goto('/#/satellites');
    await page.evaluate(before);
    await page.reload();
    await expect(page.locator('.pd-orbit__trail').first()).toBeAttached();
    await expect(page.locator('.pd-orbit__sat[data-satellite="dev"] .pd-orbit__halo')).toBeAttached();
    // it sets off outside the bottom-right corner of the picture and every look finds it further along its road
    const route: number[] = [];
    await expect
      .poll(async () => {
        const { x, y } = await stands(page, 'dev');
        route.push(Math.hypot(610 - x, 440 - y));

        return route.length;
      })
      .toBeGreaterThan(2);
    expect(route[0]).toBeLessThan(300);
    expect(route[1]).toBeGreaterThan(route[0] as number);
    expect(route[2]).toBeGreaterThan(route[1] as number);
    // once landed (the launch is over when the trail has gone) it stands on the orbit, well inside the picture
    await expect(page.locator('.pd-orbit__trail')).toHaveCount(0, { timeout: 10_000 });
    const landed = await stands(page, 'dev');
    expect(landed.x).toBeLessThan(610);
    expect(landed.y).toBeLessThan(380);
    // each satellite in its own hue: the same orb on the orbit and in its row
    await expect(page.locator('.pd-orbit__sat[data-satellite="dev"] .pd-orb')).toHaveClass(/is-blue/);
    await expect(page.locator('.pd-sats__list [data-satellite="dev"] .pd-orb')).toHaveClass(/is-blue/);
    await expect(page.locator('.pd-sats__list [data-satellite="product-design"] .pd-orb')).toHaveClass(/is-cyan/);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(before);
    await page.reload();
    await expect(page.locator('.pd-orbit__sat[data-satellite="dev"]')).toBeVisible();
    await expect(page.locator('.pd-orbit__trail')).toHaveCount(0);
    await expect(page.locator('.pd-orbit__halo')).toHaveCount(0);
  });

  test('a satellite opens as a profile and Satellites leads back', async ({ page }) => {
    await page.goto('/#/satellites');
    await page.locator('[data-satellite="product-design"] .pd-sat__main').click();
    await expect(page).toHaveURL(/#\/satellites\/product-design$/);
    await expect(page.locator('.pd-prof h1')).toHaveText('Product Design');
    // one section per moon, with its role and skills: two moons, and the stories are a skill of UX Design
    await expect(page.locator('.pd-prof__section[data-section="ui-design"]')).toContainText('ui-designer');
    await expect(page.locator('.pd-prof__section[data-section="ux-design"]')).toContainText('ux-designer');
    await expect(page.locator('.pd-prof__section[data-section="ux-design"]')).toContainText('user-stories');
    await expect(page.locator('.pd-prof__section[data-section="requirements"]')).toHaveCount(0);
    // the orbit on the left stays and marks this satellite
    await expect(page.locator('.pd-orbit__sat.is-picked')).toHaveAttribute('data-satellite', 'product-design');
    await page.locator('.pd-sats__back').click();
    await expect(page).toHaveURL(/#\/satellites$/);
    await expect(page.locator('.pd-sats__list')).toBeVisible();
  });

  test('what a satellite brings is folded, and its processes are maps that open at full size', async ({ page }) => {
    await page.goto('/#/satellites/orbit');
    const hood = page.locator('[data-pd-hood]');

    await expect(hood).not.toHaveAttribute('open', '');
    await hood.locator('summary').click();
    await expect(page.locator('.pd-prof__section[data-section="processes"]')).toBeVisible();
    // every step of the new product process is a card on its map
    const map = page.locator('[data-pd-procmap="process-new-product"]').first();

    await expect(map.locator('[data-pd-step]')).toHaveCount(12);
    await map.click();
    const dialog = page.locator('.pd-procmap__dialog[open]');

    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-pd-step="1"]')).toContainText('1. Kickoff and sources');
    await page.keyboard.press('Escape');
    await expect(page.locator('.pd-procmap__dialog[open]')).toHaveCount(0);
  });

  test('a satellite that does not exist says so and leads back', async ({ page }) => {
    await page.goto('/#/satellites/nope');
    await expect(page.locator('.pd-sats__missing h1')).toHaveText('No such satellite');
    await page.locator('.pd-sats__back').click();
    await expect(page).toHaveURL(/#\/satellites$/);
  });

  test('the create tile has the prompt to copy', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/#/satellites');
    await page.getByRole('button', { name: 'Create your own' }).click();
    await expect(page.locator('#create-satellite')).toBeInViewport();
    await page.locator('#create-satellite .pd-btn').click();
    await expect(page.locator('#create-satellite .pd-btn')).toContainText('Copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Follow the build-satellite skill');
  });

  test('the old address of the skills map leads here', async ({ page }) => {
    await page.goto('/#/skills');
    await expect(page).toHaveURL(/#\/satellites$/);
    await expect(page.locator('.pd-sats')).toBeVisible();
  });
});

test.describe('switching a satellite', () => {
  // the switch writes only this person's file: take it away again
  test.afterEach(() => rmSync(join(import.meta.dirname, '../demo/.orbito/local/satellites.json'), { force: true }));

  test('takes effect in place: the page does not reload and the mode menu follows', async ({ page }) => {
    await page.goto('/#/satellites');
    await expect(page.locator('.pd-sats__list [data-satellite="rapid-prototyping"]')).toBeVisible();
    // a mark on the window: a reload would wipe it
    await page.evaluate(() => {
      (window as unknown as { pdKept?: boolean }).pdKept = true;
    });
    const row = page.locator('.pd-sats__list [data-satellite="rapid-prototyping"]');

    await row.getByRole('switch').click();
    await expect(row.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
    await expect.poll(() => page.evaluate(() => (window as unknown as { pdKept?: boolean }).pdKept)).toBe(true);
    await expect(page).toHaveURL(/#\/satellites$/);
    // the board's mode menu follows (a change of address, never a load)
    await page.evaluate(() => {
      location.hash = '#/';
    });
    await page.getByRole('button', { name: /^Mode/ }).click();
    await expect(page.getByRole('menuitemradio', { name: /^Rapid Prototype/ })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      location.hash = '#/satellites';
    });

    await row.getByRole('switch').click();
    await expect(row.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
    await page.evaluate(() => {
      location.hash = '#/';
    });
    await page.getByRole('button', { name: /^Mode/ }).click();
    await expect(page.getByRole('menuitemradio', { name: /^Rapid Prototype/ })).toHaveCount(1);
    expect(await page.evaluate(() => (window as unknown as { pdKept?: boolean }).pdKept)).toBe(true);
  });
});
