import { expect, test } from '@playwright/test';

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

  test('a satellite that has just come on flies in on a thin line and lands with a halo; reduced motion skips it', async ({
    page,
  }) => {
    // the last picture this tab saw had only Product Design: as after switching the others on (a switch reloads)
    const before = () => sessionStorage.setItem('orbito:orbit-picture', JSON.stringify([['product-design', false]]));
    await page.goto('/#/satellites');
    await page.evaluate(before);
    await page.reload();
    await expect(page.locator('.pd-orbit__trail').first()).toBeAttached();
    await expect(page.locator('.pd-orbit__sat[data-satellite="dev"] .pd-orbit__halo')).toBeAttached();
    await expect(page.locator('.pd-orbit__trail')).toHaveCount(0, { timeout: 8000 });
    // each satellite in its own hue: the same orb on the orbit and in its row
    await expect(page.locator('.pd-orbit__sat[data-satellite="dev"] .pd-orb')).toHaveClass(/is-red/);
    await expect(page.locator('.pd-sats__list [data-satellite="dev"] .pd-orb')).toHaveClass(/is-red/);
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
