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

  test('the left panel lists the pages like a design library: components by group and name first, templates apart, foundations folded last', async ({
    page,
  }) => {
    await page.goto('/#/ds');
    const tree = page.locator('.pd-tree');
    const section = (name: string) =>
      tree.locator('.pd-tree__section', { has: page.locator('.pd-tree__heading', { hasText: name }) });

    await expect(tree.locator('.pd-tree__heading')).toHaveText([/^Components/, /^Templates/, /^Foundations/]);
    const components = await section('Components').locator('.pd-tree__item').allTextContents();
    const sorted = (list: string[]) => [...list].sort((a, b) => a.localeCompare(b, 'en'));

    expect(components.length).toBeGreaterThanOrEqual(10);
    // the demo's docs give groups (`group: 'Buttons'`): groups by name, the components without one under Other, last
    const groups = section('Components').locator('.pd-tree__group');
    const heads = await groups.locator('.pd-tree__grouphead').allTextContents();

    expect(heads.at(-1)).toBe('Other');
    expect(heads.slice(0, -1)).toEqual(sorted(heads.slice(0, -1)));
    await expect(groups.filter({ hasText: 'Buttons' }).locator('.pd-tree__item')).toHaveText(['Button', 'IconButton']);
    for (const g of await groups.all()) {
      const names = await g.locator('.pd-tree__item').allTextContents();

      expect(names).toEqual(sorted(names));
    }
    await expect(section('Templates').locator('.pd-tree__item')).toHaveText(['AdminPage', 'PhoneScreen']);
    // foundations start folded and open with a click; a foundation's own page opens them
    const fnd = tree.locator('.pd-tree__heading', { hasText: 'Foundations' });
    await expect(fnd).toHaveAttribute('aria-expanded', 'false');
    await fnd.click();
    await expect(fnd).toHaveAttribute('aria-expanded', 'true');
    await expect(section('Foundations').locator('.pd-tree__item').first()).toContainText('Colour');
    // on a foundation's own page the section is open, and a click still folds it
    await section('Foundations').locator('.pd-tree__item').first().click();
    await expect(page).toHaveURL(/#\/ds\/tokens\//);
    await expect(fnd).toHaveAttribute('aria-expanded', 'true');
    await fnd.click();
    await expect(fnd).toHaveAttribute('aria-expanded', 'false');
  });

  test('a component is a board: its documentation beside every variant in every state, live', async ({ page }) => {
    await page.goto('/#/ds/Field');
    const board = page.locator('.pd-dsb');

    await expect(board.locator('.pd-dsb__title')).toHaveText('Field');
    // the properties as pills: the variants and the states
    await expect(board.locator('.pd-dsb__props dd').nth(1).locator('.pd-dsb__pill')).toHaveText([
      'Default',
      'Empty',
      'Focused',
      'Filled',
    ]);
    await expect(board.locator('.pd-dsb__col')).toHaveText(['Default', 'Empty', 'Focused', 'Filled']);
    await expect(board.locator('.pd-dsb__grid .pd-dsb__row')).toHaveText([
      /Plain/,
      /Opens a picker/,
      /With hint/,
      /Error/,
    ]);
    expect(await board.locator('.pd-dsb__cell [data-pd-content]').count()).toBeGreaterThanOrEqual(6);
    await expect(board.locator('.pd-dsb__guide.is-do')).toHaveCount(3);
    await expect(board.locator('.pd-dsb__guide.is-dont')).toHaveCount(2);
    // it pans and zooms like the board of screens, from the island
    await expect(page.locator('.pd-island')).toContainText('Fit');
  });

  test('a click on a part of a component inspects it with its tokens; hovering another measures; Esc lets go', async ({
    page,
  }) => {
    await page.goto('/#/ds/Field');
    const live = page.locator('.pd-dsb__cell[data-variant="Opens a picker"] .pd-dsb__live').first();

    await expect(live).toBeVisible();
    // it opens at a readable size, so part of the set can sit under the right panel: fit the whole component first,
    // then wait until the camera has stopped and the middle of the field is really the field (not a panel over it).
    // Shift+1 again while it is not: on a cold start the key can come before the board listens to it.
    let box = (await live.boundingBox())!;
    let stillFor = 0;

    await page.keyboard.press('Shift+Digit1');
    await expect
      .poll(
        async () => {
          const now = (await live.boundingBox())!;
          const still =
            Math.abs(now.x - box.x) < 0.5 && Math.abs(now.y - box.y) < 0.5 && Math.abs(now.width - box.width) < 0.5;
          const onIt = await live.evaluate(
            (el, [x, y]) => {
              const hit = document.elementFromPoint(x, y)?.closest('[data-pd-dscell]');

              return hit === el.closest('[data-pd-dscell]');
            },
            [now.x + now.width / 2, now.y + now.height / 2] as const,
          );

          if (!onIt && still) await page.keyboard.press('Shift+Digit1');
          stillFor = still && onIt ? stillFor + 1 : 0;
          box = now;

          return stillFor >= 3;
        },
        { intervals: [100] },
      )
      .toBe(true);

    // a real click in the middle of the field (the component is inert: the click inspects, it presses nothing)
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const panel = page.locator('.pd-dsb-panel');

    await expect(panel.locator('h4')).toHaveText('Inspect');
    await expect(panel).toContainText('Opens a picker');
    await expect(panel.locator('.pd-dsb-inspect__row').first()).toContainText('Size');
    // at least one value is named by the token that holds it
    expect(await panel.locator('.pd-dsb-inspect__token').count()).toBeGreaterThan(0);
    // hovering another part draws the distance from the picked one
    await page.mouse.move(box.x + 4, box.y + 4);
    await expect(page.locator('.pd-measure__picked')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel.locator('h4')).not.toHaveText('Inspect');
  });

  test('from a component board, Esc and the island lead back to the page you came from', async ({ page }) => {
    await page.goto('/#/flows/plants');
    await expect(page.locator('.pd-flows')).toBeVisible();
    await page.goto('/#/ds/Field');
    await expect(page.locator('.pd-dsb__title')).toHaveText('Field');
    // Board in the island goes to the page you left, not the first one
    await expect(page.locator('.pd-island a', { hasText: 'Board' })).toHaveAttribute('href', '#/board/plants');
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/#\/flows\/plants$/);
  });

  test('an address of a component that is not there is a page with its way back, not an empty board', async ({
    page,
  }) => {
    await page.goto('/#/ds/NoSuchThing');
    await expect(page.locator('.pd-dsb')).toHaveCount(0);
    await expect(page.locator('.pd-backbar__link')).toBeVisible();
  });

  test('a component without states lays its variants out as tiles', async ({ page }) => {
    await page.goto('/#/ds/Button');
    await expect(page.locator('.pd-dsb__grid.is-tiles .pd-dsb__tile')).toHaveCount(9);
    await expect(page.locator('.pd-dsb__col')).toHaveCount(0);
    await expect(page.locator('.pd-dsb__tile').first()).toContainText('Save plant');
  });

  test('a foundation is a board: colours grouped by role with contrast pairs, a token click lights where it is used', async ({
    page,
  }) => {
    await page.goto('/#/ds/tokens/color');
    const ink = page.locator('.pd-swatch', { hasText: 'color-ink-muted' }).first();

    await expect(page.locator('.pd-swatch')).toHaveCount(colours.length);
    await expect(ink).toContainText(colours.find((c) => c.name === 'color-ink-muted')?.value ?? '');
    // a see-through colour is shown half on white, half over the grid
    const veil = colours.find((c) => /rgba\(.*,\s*0?\.\d+\)/.test(c.value));
    if (veil) {
      const chip = page.locator('.pd-swatch', { hasText: veil.name }).first().locator('.pd-swatch__chip');
      await expect(chip).toHaveClass(/is-see-through/);
      expect(await chip.evaluate((el) => getComputedStyle(el).backgroundImage)).toMatch(
        /linear-gradient.*conic-gradient/,
      );
    }
    const pair = page
      .locator('.pd-fnd__pair', { hasText: 'color-ink-muted' })
      .filter({ hasText: 'on color-bg ·' })
      .first();
    await expect(pair).toContainText(/on color-bg · \d+\.\d+:1/);
    await expect(pair).toContainText(/AA/);
    // a click on a token picks it, and every place the token is drawn lights up
    await page.locator('.pd-swatch', { hasText: 'color-danger-soft' }).first().click();
    await expect(page.locator('.pd-swatch.is-picked')).toHaveCount(1);
    // a foundation is a board: the right panel reads the picked token, the island zooms
    await expect(page.locator('.pd-inspector')).toContainText('color-danger-soft');
    await expect(page.locator('.pd-island')).toBeVisible();
    // the first Esc lets the token go and stays on the page; the next one leads back
    await page.keyboard.press('Escape');
    await expect(page.locator('.is-picked')).toHaveCount(0);
    await expect(page).toHaveURL(/#\/ds\/tokens\/color$/);
    await page.keyboard.press('Escape');
    await expect(page).not.toHaveURL(/#\/ds\/tokens\//);
    await page.goto('/#/ds/tokens/type');
    await expect(page.locator('.pd-specimen')).toContainText('Bricolage Grotesque');
    await expect(page.locator('.pd-typestyle')).toHaveCount(typeStyles.length);
    await expect(page.locator('.pd-typestyle').first()).toContainText('Weight 800');
    await expect(page.locator('.pd-typestyle').first()).toContainText('Size 60px');
  });
});

test.describe('Dev panel', () => {
  test('shows the file, what the screen is built with as one list by name, and what check:ds says about it', async ({
    page,
  }) => {
    await page.goto('/#/s/plant-list');
    await chooseMode(page, 'Dev Handoff');
    const panel = page.locator('.pd-inspector--code');

    await expect(panel).toBeVisible();
    await expect(panel.locator('.pd-insp__path code')).toHaveText('screens/plants/plant-list.screen.tsx');
    await expect(panel.getByRole('button', { name: 'Open in editor' })).toBeVisible();
    await expect(panel.getByRole('heading', { name: 'Built with' })).toBeVisible();
    // one list by name, no atomic levels
    const chips = panel.locator('.pd-dev__built a.pd-mini-chip');
    const names = (await chips.allTextContents()).map((x) => x.trim());

    expect(names.length).toBeGreaterThan(3);
    expect(names).toEqual([...names].sort((x, y) => x.localeCompare(y, 'en')));
    await expect(panel.getByText('Atoms', { exact: true })).toHaveCount(0);
    // every chip leads to its component in the catalog
    const chip = chips.first();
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
    await chooseMode(page, 'Dev Handoff');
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
