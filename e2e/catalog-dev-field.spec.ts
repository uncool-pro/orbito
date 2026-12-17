// The design-system catalog (cover, grid of variants and states, swatches, specimen), the Dev panel and the field behind
// the screens of a feature on the board: what a person sees, in a real browser.
import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { chooseMode } from './settings-helpers.ts';

// the counts come from the demo's own tokens, so a new look of the demo does not break what this checks
const tokens = JSON.parse(
  readFileSync(new URL('../demo/design-system/tokens.json', import.meta.url), 'utf8'),
) as Record<string, { name: string; value: string }[]>;
const groups = Object.keys(tokens);
const colours = tokens.color ?? [];
const typeStyles = tokens.type ?? [];

test.describe('design-system catalog', () => {
  test('the cover shows the components biggest first, the foundations last, with the health beside the title', async ({
    page,
  }) => {
    await page.goto('/#/ds');
    await expect(page.getByRole('heading', { name: 'Design system', level: 1 })).toBeVisible();
    await expect(page.locator('.pd-healthpill')).toContainText('0 issues');
    // people judge the bigger blocks first: the levels run from the biggest down, the foundations come last
    const headings = await page.locator('.pd-ds h2').allTextContents();

    expect(headings.at(-1)).toBe('Foundations');
    expect(headings.indexOf('Organisms')).toBeGreaterThanOrEqual(0);
    expect(headings.indexOf('Organisms')).toBeLessThan(headings.indexOf('Molecules'));
    expect(headings.indexOf('Molecules')).toBeLessThan(headings.indexOf('Atoms'));
    await expect(page.locator('.pd-foundation')).toHaveCount(groups.length);
    await expect(page.locator('.pd-foundation').first()).toContainText(`${colours.length} tokens`);
    // each tile holds the component itself, inside the content marker, and leads to its page
    const tiles = page.locator('.pd-gallery__item');

    expect(await tiles.count()).toBeGreaterThanOrEqual(10);
    await expect(tiles.first().locator('[data-pd-content]')).toBeVisible();
    await tiles.filter({ hasText: 'Button' }).first().click();
    await expect(page).toHaveURL(/#\/ds\/Button$/);
  });

  test('a component with states shows variants as rows and states as columns, every cell live', async ({ page }) => {
    await page.goto('/#/ds/Field');
    await expect(page.getByRole('heading', { name: 'Variants × states' })).toBeVisible();
    await expect(page.locator('.pd-vgrid__col')).toHaveText(['Default', 'Empty', 'Focused', 'Filled']);
    await expect(page.locator('.pd-vgrid__row')).toHaveText([/Plain/, /Opens a picker/, /With hint/, /Error/]);
    expect(await page.locator('.pd-vgrid__cell [data-pd-content]').count()).toBeGreaterThanOrEqual(6);
    // do and don't are cards, one for each line
    await expect(page.locator('.pd-guidecol.is-do .pd-guide')).toHaveCount(3);
    await expect(page.locator('.pd-guidecol.is-dont .pd-guide')).toHaveCount(2);
  });

  test('a component without states keeps tiles, and the large one follows the switch', async ({ page }) => {
    await page.goto('/#/ds/Button');
    await expect(page.getByRole('heading', { name: 'Variants', exact: true })).toBeVisible();
    await expect(page.locator('.pd-vgrid')).toHaveCount(0);
    await expect(page.locator('.pd-variant')).toHaveCount(9);
    const hero = page.locator('.pd-hero__stage');

    await expect(hero).toContainText('Save plant');
    await page.locator('.pd-segmented').getByRole('button', { name: 'Secondary', exact: true }).click();
    await expect(hero).toContainText('Edit');
    // the old "used on screens" list is gone for good
    await expect(page.getByText(/used on screens/i)).toHaveCount(0);
  });

  test('colours are swatches with their value, usage and contrast; typography is a specimen', async ({ page }) => {
    await page.goto('/#/ds/tokens/color');
    const ink = page.locator('.pd-swatch', { hasText: 'color-ink-muted' }).first();

    await expect(page.locator('.pd-swatch')).toHaveCount(colours.length);
    await expect(ink).toContainText(colours.find((c) => c.name === 'color-ink-muted')?.value ?? '');
    await expect(ink.locator('.pd-contrast').first()).toContainText(/\d+\.\d:1 on color-bg · AA/);
    await page.goto('/#/ds/tokens/type');
    await expect(page.locator('.pd-specimen')).toContainText('Bricolage Grotesque');
    await expect(page.locator('.pd-typestyle')).toHaveCount(typeStyles.length);
    await expect(page.locator('.pd-typestyle').first()).toContainText('800 · 60');
  });
});

test.describe('Dev panel', () => {
  test('shows the file, what the screen is built with as chips by level, and what check:ds says about it', async ({
    page,
  }) => {
    await page.goto('/#/s/plant-list');
    await chooseMode(page, 'Dev');
    const panel = page.locator('.pd-inspector--code');

    await expect(panel).toBeVisible();
    await expect(panel.locator('.pd-insp__path code')).toHaveText('screens/plants/plant-list.screen.tsx');
    await expect(panel.getByRole('button', { name: 'Open in editor' })).toBeVisible();
    await expect(panel.getByRole('heading', { name: 'Built with' })).toBeVisible();
    await expect(panel.locator('.pd-dev__levelname')).toHaveText(['Atoms', 'Molecules', 'Organisms', 'Templates']);
    // every chip leads to its component in the catalog
    const chip = panel.locator('.pd-dev__level', { hasText: 'Atoms' }).locator('a.pd-mini-chip').first();
    const name = (await chip.textContent())?.trim() ?? '';

    expect(name).not.toBe('');
    await expect(chip).toHaveAttribute('href', `#/ds/${name}`);
    await expect(panel.locator('.pd-checkchip')).toContainText('check:ds · 0 issues on this screen');
    // the flows declare the empty list as a state of the list: the panel lists the step and its state
    await expect(panel.getByRole('heading', { name: /States/ })).toContainText('2 screens');
    await expect(panel.locator('.pd-dev__state')).toHaveCount(2);
    await expect(panel.locator('.pd-dev__state.is-on')).toContainText('PL-01');
    // the code still takes the rest of the panel
    await expect(panel.locator('.pd-code__text')).toContainText('defineScreen');
  });

  test('a chip leads to the component in the catalog', async ({ page }) => {
    await page.goto('/#/s/plant-list');
    await chooseMode(page, 'Dev');
    await page.locator('.pd-inspector--code a.pd-mini-chip', { hasText: 'AppBar' }).click();
    await expect(page).toHaveURL(/#\/ds\/AppBar$/);
  });
});

test.describe('the field behind the screens of a feature on the board', () => {
  test('is a light, cool grey-violet translucent fill from one token, with no blur', async ({ page }) => {
    await page.goto('/#/board/plants');
    await expect(page.locator('.pd-field').first()).toBeVisible();
    const token = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--pd-field').trim(),
    );
    const look = (selector: string) =>
      page
        .locator(selector)
        .first()
        .evaluate((el) => {
          const s = getComputedStyle(el);

          return { background: s.backgroundColor, blur: s.backdropFilter };
        });
    const field = await look('.pd-field');

    expect(token).toMatch(/^rgba\(/);
    // the token is what is painted: a plain colour with alpha, never a blur behind it
    expect(field.background.replace(/\s/g, '')).toBe(token.replace(/\s/g, ''));
    expect(field.blur).toBe('none');
  });
});
