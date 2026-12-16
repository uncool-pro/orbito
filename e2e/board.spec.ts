import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { chooseMode, clearSettings, setSettings } from './settings-helpers.ts';

const DEMO = resolve(dirname(fileURLToPath(import.meta.url)), '../demo');

const STATUS_FILE = join(DEMO, '.orbito/status.json');

// the tests that set a name, a role or a switch leave the demo as it was
test.beforeEach(() => clearSettings(DEMO));
test.afterAll(() => clearSettings(DEMO));

const cardOf = (page: Page, id: string) => page.locator(`[data-pd-card][data-screen="${id}"]`).first();

/** The approved screens: on Latest a card of a screen a change replaces shows the screen of the change (e2e/changes.spec.ts). */
const approved = (page: Page) => page.addInitScript(() => localStorage.setItem('pd.changes.product', 'approved'));

const openBoard = async (page: Page, address = '#/board/plants') => {
  await page.goto(`/${address}`);
  await expect(cardOf(page, 'plant-list')).toBeVisible();
  // the arrows are drawn once the links are known, and the first view is fitted to them: from then on the board stays
  await expect(page.locator('.pd-edge').first()).toBeAttached();
  // the links of every screen may come in a little later and the first view is fitted again until the person touches
  // the board: wait until the card stands still
  let last = '';

  await expect
    .poll(
      async () => {
        const box = await cardOf(page, 'plant-list').boundingBox();
        const now = box ? `${box.x.toFixed(1)},${box.y.toFixed(1)},${box.width.toFixed(1)}` : '';
        const still = now !== '' && now === last;

        last = now;

        return still;
      },
      { intervals: [250] },
    )
    .toBe(true);
};

const centre = async (page: Page, id: string) => {
  const box = await cardOf(page, id).boundingBox();

  if (!box) throw new Error(`card ${id} is not on the board`);

  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test.describe('board', () => {
  test('a click on a card selects the screen and shows its details, without leaving the board', async ({ page }) => {
    await openBoard(page);
    const { x, y } = await centre(page, 'plant-list');

    await page.mouse.click(x, y);
    await expect(page).toHaveURL(/#\/board\/plants$/);
    await expect(page.locator('.pd-insp__head')).toContainText('List');
  });

  test('▶ above a card and a double click start the prototype on that screen', async ({ page }) => {
    await openBoard(page);
    await cardOf(page, 'plant-list').locator('.pd-card__play').click();
    await expect(page).toHaveURL(/#\/s\/plant-list$/);
    await openBoard(page);
    const { x, y } = await centre(page, 'plant-detail-v2');

    await page.mouse.dblclick(x, y);
    // the board opens on Latest, where the UX audit has a newer detail screen: the prototype follows it (e2e/changes.spec.ts)
    await expect(page).toHaveURL(/#\/s\/plant-detail-v2$/);
  });

  test('dev mode measures a screen on the board and shows its code on the right', async ({ page }) => {
    await openBoard(page);
    await chooseMode(page, 'Dev');
    const { x, y } = await centre(page, 'plant-list');

    await page.mouse.move(x, y);
    await expect(page.locator('.pd-measure__box')).toBeVisible();
    await page.mouse.click(x, y);
    await expect(page.locator('.pd-code__text')).toContainText('defineScreen');
  });

  test('the wheel scrolls a clicked screen, and moves the board again after Esc', async ({ page }) => {
    await openBoard(page);
    const card = cardOf(page, 'plant-list');
    const scroller = card.locator('[data-pd-scroll]').first();
    const { x, y } = await centre(page, 'plant-list');

    await page.mouse.click(x, y);
    await expect(card).toHaveClass(/pd-card--active/);
    await page.mouse.wheel(0, 200);
    await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    // the board stayed where it was
    expect(Math.round((await centre(page, 'plant-list')).y)).toBe(Math.round(y));
    await page.keyboard.press('Escape');
    await expect(card).not.toHaveClass(/pd-card--active/);
    await page.mouse.wheel(0, 120);
    await expect.poll(async () => Math.round((await centre(page, 'plant-list')).y)).toBeLessThan(Math.round(y));
  });

  test('no ways-out stubs under the cards, and no arrows to a lane of versions (there is none)', async ({ page }) => {
    await openBoard(page);
    await expect(page.locator('.pd-stub, [data-stub]')).toHaveCount(0);
    await expect(page.locator('.pd-edge--outer, .pd-tie')).toHaveCount(0);
    await expect(page.locator('.pd-edge').first()).toBeAttached();
  });

  test('an arrow ends in an open chevron that keeps its size when the line is highlighted', async ({ page }) => {
    await openBoard(page);
    const edge = page.locator('.pd-edge').first();
    const look = () =>
      edge.evaluate((g) => {
        const line = getComputedStyle(g.querySelector('.pd-dg-line')!);
        const tip = g.querySelector<SVGPolylineElement>('.pd-dg-tip')!;
        const box = tip.getBBox();
        const t = getComputedStyle(tip);

        return {
          line: { stroke: line.stroke, width: line.strokeWidth },
          tip: { stroke: t.stroke, width: t.strokeWidth, fill: t.fill },
          size: Math.round(Math.max(box.width, box.height) * 10) / 10,
        };
      });
    const before = await look();

    // two strokes, never filled, the colour and width of its line; a dot marks where the arrow starts
    expect(before.tip).toMatchObject({ fill: 'none', stroke: before.line.stroke, width: before.line.width });
    await expect(edge.locator('.pd-dg-dot')).toHaveCount(1);
    // hover the arrow itself: a point on the line, in screen pixels
    const at = await edge.locator('.pd-dg-hit').evaluate((el) => {
      const p = el as unknown as SVGGeometryElement;
      const pt = p.getPointAtLength(p.getTotalLength() / 2);
      const m = p.getScreenCTM()!;

      return { x: m.a * pt.x + m.c * pt.y + m.e, y: m.b * pt.x + m.d * pt.y + m.f };
    });

    await page.mouse.move(at.x, at.y);
    await expect(edge).toHaveClass(/is-on/);
    const on = await look();

    expect(on.line.width).toBe('2px');
    // the head follows the line's stroke but keeps its size: it never swells with the line
    expect(on.tip).toMatchObject({ fill: 'none', stroke: on.line.stroke, width: on.line.width });
    expect(on.size).toBe(before.size);
  });

  test('the comment button above a card opens the comments in a bubble next to it; Esc closes only the bubble', async ({
    page,
  }) => {
    await approved(page);
    await openBoard(page);
    await cardOf(page, 'plant-detail').locator('.pd-card__comment').click();
    const bubble = page.getByRole('dialog', { name: 'Comments on Detail' });

    await expect(bubble).toBeVisible();
    await expect(bubble.locator('textarea')).toBeFocused();
    // next to the screen, not over it
    const card = (await cardOf(page, 'plant-detail').locator('.pd-card__frame').boundingBox())!;
    const box = (await bubble.boundingBox())!;

    expect(box.x >= card.x + card.width || box.x + box.width <= card.x).toBe(true);
    await page.keyboard.press('Escape');
    await expect(bubble).toHaveCount(0);
    await expect(page.locator('.pd-insp__head')).toContainText('Detail');
  });

  test('a sideways swipe on a trackpad never becomes the browser’s Back', async ({ page }) => {
    await page.goto('/#/board/plants');
    await expect(cardOf(page, 'plant-list')).toBeVisible();
    // on a Mac, a two-finger swipe the page does not use goes Back: one page of the project per swipe
    const overscroll = await page.evaluate(() =>
      [document.documentElement, document.body].map((el) => getComputedStyle(el).overscrollBehaviorX),
    );

    expect(overscroll).toEqual(['none', 'none']);
  });

  test('a page whose flows file cannot load for a moment keeps its address and comes back by itself', async ({
    page,
  }) => {
    const file = join(DEMO, 'flows/plants.flow.ts');
    const before = readFileSync(file, 'utf8');

    await page.goto('/#/board/plants');
    await expect(cardOf(page, 'plant-list')).toBeVisible();
    try {
      // Claude in the middle of writing the file: it does not load, and the page is not in the project for a moment
      writeFileSync(file, `${before}\nexport const broken = (;\n`);
      await expect(page.locator('.pd-missing')).toContainText('This page cannot be shown right now');
      await expect(page).toHaveURL(/#\/board\/plants$/);
    } finally {
      writeFileSync(file, before);
    }
    // the file loads again: the same page, never another one
    await expect(cardOf(page, 'plant-list')).toBeVisible();
    await expect(page).toHaveURL(/#\/board\/plants$/);
    await page.reload();
    await expect(cardOf(page, 'plant-list')).toBeVisible();
  });

  test('a comment Claude writes into comments/ shows on the board, also after a reload', async ({ page }) => {
    await approved(page);
    const folder = join(DEMO, 'comments/watered');
    const bubble = page.getByRole('dialog', { name: /^Comments on/ });

    expect(existsSync(folder)).toBe(false);
    await openBoard(page);
    try {
      mkdirSync(folder);
      writeFileSync(
        join(folder, 'e2e-claude.md'),
        '---\nstatus: doing\nauthor: Claude\ncreated: 2026-11-04T10:00:00Z\n---\nThe name field comes first\n',
      );
      const button = cardOf(page, 'watered').locator('.pd-card__comment');

      await expect(button).toHaveText('1');
      await page.reload();
      await button.click();
      await expect(bubble).toContainText('The name field comes first');
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  test('the Design system tab opens the catalog, and Project leads back to the board', async ({ page }) => {
    await openBoard(page);
    await page.getByRole('tab', { name: 'Design system' }).click();
    await expect(page).toHaveURL(/#\/ds$/);
    await page.getByRole('tab', { name: 'Project' }).click();
    await expect(page).toHaveURL(/#\/board\/plants$/);
  });

  test('dragging over a card moves the board and opens nothing', async ({ page }) => {
    await openBoard(page);
    const before = await centre(page, 'plant-list');

    await page.mouse.move(before.x, before.y);
    await page.mouse.down();
    await page.mouse.move(before.x + 120, before.y + 60, { steps: 6 });
    await page.mouse.up();
    const after = await centre(page, 'plant-list');

    await expect(page).toHaveURL(/#\/board\/plants$/);
    expect(Math.round(after.x - before.x)).toBe(120);
    expect(Math.round(after.y - before.y)).toBe(60);
  });

  test('the island switches views and keeps the page', async ({ page }) => {
    await openBoard(page);
    const island = page.getByRole('toolbar');

    await island.locator('a').nth(1).click();
    await expect(page).toHaveURL(/#\/flows\/plants$/);
    await island.locator('a').nth(0).click();
    await expect(page).toHaveURL(/#\/board\/plants$/);
    await island.locator('a').nth(2).click();
    await expect(page).toHaveURL(/#\/s\//);
  });

  test('a flow in the left panel opens by its address', async ({ page }) => {
    await openBoard(page);
    await page.locator('.pd-tree__flow', { hasText: 'Add a plant' }).click();
    await expect(page).toHaveURL(/#\/board\/plants\/P2$/);
  });

  test('a second click on the open feature shows the whole page again', async ({ page }) => {
    await openBoard(page, '#/board/plants/P2');
    await page.locator('.pd-tree__flow', { hasText: 'Add a plant' }).click();
    await expect(page).toHaveURL(/#\/board\/plants$/);
  });

  test('the left panel highlights one thing at a time: the open feature, or the screen selected in it', async ({
    page,
  }) => {
    await openBoard(page, '#/board/plants/P1');
    // the flow's own row (its feature, "Water a plant", has a row of its own above its flows)
    const feature = page.locator('.pd-tree__flow', { hasText: 'P1' });

    await expect(feature).toHaveClass(/is-on/);
    const { x, y } = await centre(page, 'plant-list');

    await page.mouse.click(x, y);
    await expect(page.locator('.pd-tree__screen.is-on')).toHaveCount(1);
    await expect(feature).not.toHaveClass(/is-on/);
    await page.keyboard.press('Escape');
    await expect(feature).toHaveClass(/is-on/);
  });

  test('the comment and play buttons above a card keep one colour, selected or not', async ({ page }) => {
    await openBoard(page);
    const colour = (sel: string) =>
      cardOf(page, 'plant-list')
        .locator(sel)
        .evaluate((el) => getComputedStyle(el).color);
    const before = [await colour('.pd-card__comment'), await colour('.pd-card__play')];
    const { x, y } = await centre(page, 'plant-list');

    expect(before[0]).toBe(before[1]);
    await page.mouse.click(x, y);
    expect([await colour('.pd-card__comment'), await colour('.pd-card__play')]).toEqual(before);
  });

  test('search selects a screen on its own page, without opening the prototype', async ({ page }) => {
    await openBoard(page);
    const search = page.locator('.pd-search__input');

    await search.fill('profile');
    await search.press('Enter');
    await expect(page).toHaveURL(/#\/board\/account$/);
    await expect(page.locator('.pd-insp__open')).toHaveAttribute('href', /#\/s\/profile$/);
  });
});

test.describe('prototype', () => {
  test('a link in a mockup leads to the next screen, and back returns', async ({ page }) => {
    // the prototype follows the Latest view, where a link may lead to the newer screen of a change: this one follows the approved screens
    await page.addInitScript(() => localStorage.setItem('pd.changes.product', 'approved'));
    await page.goto('/#/s/plant-list');
    const link = page.locator('[data-pd-to]').first();

    await expect(link).toBeVisible();
    const target = await link.getAttribute('data-pd-to');

    await link.click();
    await expect(page).toHaveURL(new RegExp(`#/s/${target}$`));
    await page.goBack();
    await expect(page).toHaveURL(/#\/s\/plant-list$/);
  });

  test('a mockup with a high z-index stays under the size switch and the island, which keep working', async ({
    page,
  }) => {
    await page.goto('/#/s/plant-list');
    const frame = page.locator('.pd-stage__frame');

    await expect(frame).toBeVisible();
    // a layer inside the mockup over the whole window, above everything it knows (a fixed header or tab bar does this)
    await frame.evaluate((el) => {
      const bar = document.createElement('div');

      bar.style.cssText = 'position:fixed;inset:0;z-index:9999';
      el.appendChild(bar);
    });
    await page.locator('.pd-sizes button').first().click();
    await expect(page.locator('.pd-sizes button').first()).toHaveAttribute('aria-pressed', 'true');
    await page.locator('.pd-island__modes a').first().click();
    await expect(page).toHaveURL(/#\/board/);
  });

  test('an unknown screen shows a way back instead of an empty page', async ({ page }) => {
    // the person was on a page's board, then followed an address of a screen the project does not have
    await page.goto('/#/board/account');
    await expect(page.locator('[data-pd-card]').first()).toBeVisible();
    await page.goto('/#/s/nope');
    const missing = page.locator('.pd-missing');

    await expect(missing.getByRole('heading', { name: 'No such screen' })).toBeVisible();
    await expect(missing).toContainText('“nope”');
    // inside the shell: the top bar (on the page the person was on) and the island stay
    await expect(page.locator('.pd-top')).toBeVisible();
    await expect(page.locator('.pd-crumbs')).toContainText('Schedule & profile');
    await expect(page.locator('.pd-island')).toBeVisible();
    // there is no screen to zoom: the island offers no zoom
    await expect(page.locator('.pd-island__zoom')).toHaveCount(0);
    // one way back: the board of that page
    await expect(missing.getByRole('link')).toHaveCount(1);
    await missing.getByRole('link', { name: 'Back to board' }).click();
    await expect(page).toHaveURL(/#\/board\/account$/);
    await expect(page.locator('.pd-missing')).toHaveCount(0);
  });
});

test.describe('settings, stages and signed comments', () => {
  const before = readFileSync(STATUS_FILE, 'utf8');

  test.afterEach(() => writeFileSync(STATUS_FILE, before));

  test('your name and role are set in Settings and sign the next comment', async ({ page }) => {
    await approved(page);
    const folder = join(DEMO, 'comments/watered');

    expect(existsSync(folder)).toBe(false);
    await openBoard(page);
    await page.getByRole('link', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/#\/settings$/);
    await page.getByLabel('Name', { exact: true }).fill('Ola');
    await page.getByLabel('Name', { exact: true }).press('Enter');
    await page.getByRole('radio', { name: 'UX', exact: true }).click();
    await expect(page.getByRole('radio', { name: 'UX', exact: true })).toHaveAttribute('aria-checked', 'true');
    await expect
      .poll(() => readFileSync(join(DEMO, '.orbito/local/settings.json'), 'utf8'))
      .toMatch(/"name": "Ola"[\s\S]*"role": "ux"|"role": "ux"[\s\S]*"name": "Ola"/);
    // the personal file stays out of git, and the team's file is untouched
    expect(existsSync(join(DEMO, '.orbito/settings.json'))).toBe(false);
    await page.goto('/#/s/watered');
    await page.locator('.pd-commentstoggle').click();
    const bubble = page.getByRole('dialog', { name: /^Comments on/ });

    await expect(bubble).toContainText('Signed as Ola · UX');
    await bubble.getByPlaceholder('What should change on this screen?').fill('Signed');
    await bubble.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(bubble.locator('.pd-comment', { hasText: 'Signed' })).toContainText('Ola · UX');
    const file = join(folder, readdirSync(folder)[0]!);

    expect(readFileSync(file, 'utf8')).toContain('author: Ola\nrole: ux\n');
    await bubble.locator('.pd-comment').getByRole('button', { name: 'Remove this comment' }).click();
    await expect.poll(() => existsSync(folder)).toBe(false);
  });

  test('a comment box without a name offers to set it, and keeps it in your settings', async ({ page }) => {
    await approved(page);
    await page.goto('/#/s/watered');
    await page.locator('.pd-commentstoggle').click();
    const bubble = page.getByRole('dialog', { name: /^Comments on/ });
    const name = bubble.getByPlaceholder('Your name');

    await expect(async () => {
      await name.fill('Kasia');
      await expect(name).toHaveValue('Kasia', { timeout: 500 });
    }).toPass();
    await bubble.getByPlaceholder('What should change on this screen?').fill('Named here');
    await bubble.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(bubble.locator('.pd-comment', { hasText: 'Named here' })).toContainText('Kasia');
    expect(readFileSync(join(DEMO, '.orbito/local/settings.json'), 'utf8')).toContain('"name": "Kasia"');
    await bubble.locator('.pd-comment').getByRole('button', { name: 'Remove this comment' }).click();
  });

  test('with both switches off a feature shows no status and no stage; each switch brings its pill back', async ({
    page,
    request,
  }) => {
    await openBoard(page);
    await expect(page.getByLabel('Status', { exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Stage', { exact: true })).toHaveCount(0);
    await page.getByRole('link', { name: 'Settings' }).click();
    await page.getByRole('switch', { name: 'Work status' }).click();
    await expect(page.getByRole('switch', { name: 'Work status' })).toHaveAttribute('aria-checked', 'true');
    await expect.poll(() => readFileSync(join(DEMO, '.orbito/settings.json'), 'utf8')).toContain('"workStatus": true');
    await page.keyboard.press('Escape');
    await expect(cardOf(page, 'plant-list')).toBeVisible();
    // no default "In progress": a feature nobody set shows a quiet "No status"
    const status = page.getByLabel('Status', { exact: true }).first();

    await expect(status).toHaveValue('');
    await expect(page.getByLabel('Stage', { exact: true })).toHaveCount(0);
    await setSettings(request, 'team', { handoverStages: true });
    const stage = page.getByLabel('Stage', { exact: true }).first();

    await expect(stage).toBeVisible();
    await stage.selectOption('ux');
    await expect
      .poll(() => Object.values(JSON.parse(readFileSync(STATUS_FILE, 'utf8')) as Record<string, { stage?: string }>))
      .toContainEqual(expect.objectContaining({ stage: 'ux' }));
    // the stage is a Product mode thing; the Feature section of the right panel carries it too
    await cardOf(page, 'plant-list').click();
    await expect(page.locator('.pd-inspector')).toContainText('UX');
    await chooseMode(page, 'Dev');
    await expect(page.getByLabel('Stage', { exact: true })).toHaveCount(0);
  });
});

test.describe('screen details', () => {
  test('a comment is an open change in a file of its own, moved along and removed', async ({ page, request }) => {
    await approved(page);
    const folder = join(DEMO, 'comments/watered');
    const bubble = page.getByRole('dialog', { name: /^Comments on/ });
    const comment = bubble.locator('.pd-comment', { hasText: 'Say how much water' });
    const only = () => join(folder, readdirSync(folder)[0]!);

    expect(existsSync(folder)).toBe(false);
    // the name and role come from the person's own settings, not from the comment box
    await setSettings(request, 'local', { name: 'Test', role: 'ui' });
    await page.goto('/#/s/watered');
    await page.locator('.pd-commentstoggle').click();
    await expect(bubble).toContainText('Signed as Test · UI');
    await bubble.getByPlaceholder('What should change on this screen?').fill('Say how much water');
    await bubble.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(comment).toBeVisible();
    await expect(comment).toContainText('Test · UI');
    expect(readdirSync(folder)).toHaveLength(1);
    expect(readFileSync(only(), 'utf8')).toMatch(
      /^---\nstatus: open\nauthor: Test\nrole: ui\ncreated: \d{4}-\d{2}-\d{2}T[\d:]+Z\n---\nSay how much water\n$/,
    );
    // the screen in the prototype shows it waits
    await expect(page.locator('.pd-commentstoggle .pd-count')).toHaveText('1');
    await comment.locator('select').selectOption('done');
    await expect.poll(() => readFileSync(only(), 'utf8')).toContain('status: done');
    await bubble.locator('.pd-bubble__more', { hasText: '1 done' }).click();
    await comment.getByRole('button', { name: 'Remove this comment' }).click();
    await expect(comment).toHaveCount(0);
    expect(existsSync(folder)).toBe(false);
  });

  test('the product panel lists no connections, requirements or path marks; the dev panel names what the screen is built with', async ({
    page,
  }) => {
    await page.goto('/#/s/plant-detail');
    const panel = page.locator('.pd-inspector');

    await expect(panel.locator('.pd-insp__head')).toContainText('Detail');
    await expect(panel.getByRole('heading', { name: /Leads to|Comes from|Requirements|Built with/ })).toHaveCount(0);
    await expect(page.locator('.pd-req, .pd-pathmark')).toHaveCount(0);
    await chooseMode(page, 'Dev');
    await expect(page.getByRole('heading', { name: 'Built with' })).toBeVisible();
    await expect(page.locator('.pd-insp__chips a.pd-mini-chip').first()).toHaveAttribute('href', /#\/ds\//);
  });
});

test.describe('prototype sizes and dev mode', () => {
  test('a phone screen shows on a small, a standard and a large phone', async ({ page }) => {
    await page.goto('/#/s/plant-list');
    const frame = page.locator('.pd-stage__frame > *').first();

    await page.locator('.pd-sizes button', { hasText: 'SE' }).click();
    await expect.poll(async () => await frame.evaluate((el) => (el as HTMLElement).offsetWidth)).toBe(375);
    await page.locator('.pd-sizes button', { hasText: 'Pro Max' }).click();
    await expect.poll(async () => await frame.evaluate((el) => (el as HTMLElement).offsetWidth)).toBe(430);
  });

  test('the Mode menu on the island works from the keyboard and is remembered', async ({ page }) => {
    await page.goto('/#/s/plant-list');
    const button = page.getByRole('button', { name: /^Mode/ });

    await expect(button).toContainText('Product');
    await expect(page.locator('.pd-devpath')).toHaveCount(0);
    await button.click();
    const menu = page.getByRole('menu', { name: 'Mode' });

    await expect(menu).toContainText('Mode · how you work in the project');
    await expect(menu).toContainText('Design: screens, flows and comments.');
    await expect(menu).toContainText('Your choice stays on this computer.');
    await expect(page.getByRole('menuitemradio', { name: /^Product/ })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitemradio', { name: /^Dev/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(button).toContainText('Dev');
    await expect(page.locator('.pd-devpath')).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: /^Mode/ })).toContainText('Dev');
    await chooseMode(page, 'Product');
    await expect(page.locator('.pd-devpath')).toHaveCount(0);
  });

  test('dev mode shows the path, the code and measures without leaving the screen', async ({ page }) => {
    await page.goto('/#/s/plant-list');
    await chooseMode(page, 'Dev');
    await expect(page.locator('.pd-devpath code')).toHaveText('screens/plants/plant-list.screen.tsx');
    await expect(page.locator('.pd-code__text')).toContainText('defineScreen');
    const item = page.locator('.pd-stage__frame [data-pd-to]').first();
    const box = (await item.boundingBox())!;

    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.locator('.pd-measure__box')).toBeVisible();
    // a click picks the element to measure from, it does not navigate
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page).toHaveURL(/#\/s\/plant-list$/);
  });
});

test.describe('the flows diagram', () => {
  test('draws the page as features, with nothing to check in the demo', async ({ page }) => {
    await page.goto('/#/flows/plants');
    const view = page.locator('.pd-flows');

    await expect(page.locator('.pd-dg-field').first()).toBeVisible();
    await expect(page.locator('.pd-dg-head').first()).toContainText('Water a plant');
    await expect(page.locator('[data-step="plant-list"]').first()).toBeVisible();
    // the empty list hangs under its step with its tag
    await expect(page.locator('[data-step="plant-list-empty"] em')).toHaveText('Empty');
    await expect(view).toHaveAttribute('data-problems', '0');
  });

  test('the Show bar sits at the left edge, with no title box, and the key to the notation hides behind a help button', async ({
    page,
  }) => {
    await page.goto('/#/flows/plants');
    const filter = page.locator('.pd-dg-filter');
    const help = page.locator('.pd-dg-filter [data-help]');

    await expect(filter).toBeVisible();
    await expect(page.locator('.pd-dg-title')).toHaveCount(0);
    const view = await page.locator('.pd-flows').boundingBox();
    const bar = await filter.boundingBox();
    expect(bar!.x - view!.x).toBeLessThan(24);
    // closed at first; the button opens the key under the bar, Esc closes it, so does a click anywhere else
    await expect(page.locator('.pd-dg-legend')).toHaveCount(0);
    await help.click();
    await expect(page.locator('.pd-dg-legend')).toBeVisible();
    await expect(page.locator('.pd-dg-legend')).toContainText('Next step in a feature');
    await page.keyboard.press('Escape');
    await expect(page.locator('.pd-dg-legend')).toHaveCount(0);
    await help.click();
    await expect(page.locator('.pd-dg-legend')).toBeVisible();
    await page.mouse.click(view!.x + view!.width / 2, view!.y + view!.height - 120);
    await expect(page.locator('.pd-dg-legend')).toHaveCount(0);
  });

  test('the checks in the right panel are short: one line when all is well, the rest folded', async ({
    page,
  }) => {
    await page.goto('/#/flows/plants');
    const checks = page.locator('.pd-findings');

    await expect(checks).toContainText('Diagram checks');
    await expect(checks).toContainText('Matches the screens, reads cleanly');
    // no sentence per link the diagram leaves out: at most a folded line with their number
    await expect(checks).not.toContainText('no flow goes from one to the other');
    // whether the prototype can be clicked through is one folded line, apart from the diagram's checks
    const proto = checks.locator('details.pd-proto');
    await expect(proto.locator('summary')).toContainText('Clicking through');
    await expect(proto).not.toHaveAttribute('open', /.*/);
    await proto.locator('summary').click();
    await expect(proto).toContainText('every screen can be reached');
    // whatever is in the panel stays inside it
    const panel = await checks.boundingBox();
    for (const el of await checks.locator('p, button').all()) {
      const box = await el.boundingBox();
      if (box) expect(box.x + box.width).toBeLessThanOrEqual(panel!.x + panel!.width + 1);
    }
  });

  test('hovering a card fades the rest at once, and leaving brings it back', async ({ page }) => {
    await page.goto('/#/flows/plants/P1');
    const focus = page.locator('.pd-flows .has-focus');
    const card = page.locator('[data-step="plant-detail"]').first();

    await expect(card).toBeVisible();
    await card.hover();
    await expect(focus).toHaveCount(1);
    await expect(page.locator('[data-pd-edge].is-on').first()).toBeAttached();
    await page.mouse.move(2, 2);
    await expect(focus).toHaveCount(0);
  });

  test('the light follows the pointer, not the board moving under a still pointer', async ({ page }) => {
    await openBoard(page);
    const world = page.locator('.pd-main .pd-world');
    const card = cardOf(page, 'plant-list');
    const box = (await card.boundingBox())!;
    const x = Math.round(box.x + box.width / 2);
    const y = Math.round(box.y + box.height / 2);

    await page.mouse.move(x, y);
    await expect(world).toHaveClass(/has-focus/);
    await expect(card).toHaveClass(/is-on/);
    // a wheel pans the whole drawing away from under the pointer: the browser says the pointer is now over the empty
    // board, but lighting every card the pointer crosses would repaint the board on each (Jakub, 10.12.2026)
    for (let i = 0; i < 60; i++) {
      await page.mouse.wheel(60, 0);
      await page.waitForTimeout(16);
    }
    await expect.poll(async () => ((await card.boundingBox())?.x ?? 0) + 1000 < box.x).toBe(true);
    // what the browser sends when the board has moved under the pointer and it looks again at what is there (it does
    // so after a change on the page, e.g. a screen starting as it comes into view): an over at the same point
    await page.evaluate(
      ({ px, py }) =>
        document
          .elementFromPoint(px, py)
          ?.dispatchEvent(
            new PointerEvent('pointerover', { bubbles: true, clientX: px, clientY: py, pointerType: 'mouse' }),
          ),
      { px: x, py: y },
    );
    await page.waitForTimeout(300);
    await expect(world).toHaveClass(/has-focus/);
    // the pointer moves: the light is what it is over now, at once
    await page.mouse.move(x + 3, y + 3);
    await expect(world).not.toHaveClass(/has-focus/);
  });

  test('the Show filter hides and shows a kind and keeps its count', async ({ page }) => {
    await page.goto('/#/flows/plants');
    const loops = page.locator('[data-filter="loops"]');

    await expect(loops).toHaveAttribute('aria-pressed', 'false');
    await expect(loops).toContainText(/\d/);
    await loops.click();
    await expect(loops).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.pd-dg-edge.is-loop').first()).toBeVisible();
    await loops.click();
    await expect(page.locator('.pd-dg-edge.is-loop')).toHaveCount(0);
  });

  test('a way out leads to the other feature', async ({ page }) => {
    await page.goto('/#/flows/account/A2');
    const exit = page.locator('.pd-dg-exit').first();

    await expect(exit).toContainText('Another feature');
    await exit.click();
    await expect(page).toHaveURL(/#\/flows\/account\/A[134]$/);
    await expect(page).not.toHaveURL(/A2$/);
  });
});

test.describe('pages of their own', () => {
  test('the catalog opens from the health pill and leads back to where you were', async ({ page }) => {
    await page.goto('/#/flows/plants');
    await page.locator('.pd-health-pill').click();
    await expect(page).toHaveURL(/#\/ds\/health$/);
    await page.locator('.pd-backbar__link').click();
    await expect(page).toHaveURL(/#\/flows\/plants$/);
  });

  test('Esc leaves the satellites page', async ({ page }) => {
    await openBoard(page);
    await page.locator('.pd-topnav').click();
    await expect(page).toHaveURL(/#\/satellites$/);
    // the address changes before the page has drawn and started listening for Esc
    await expect(page.locator('.pd-sats')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/#\/board\/plants$/);
  });

  test('the satellites are a screen of their own: no board around them, a way back, Esc from a profile to the list', async ({
    page,
  }) => {
    await openBoard(page);
    await page.locator('.pd-topnav').click();
    await expect(page.locator('.pd-sats')).toBeVisible();
    // not a panel of the board: no top bar, no drawers, no island
    await expect(page.locator('.pd-shell')).toHaveCount(0);
    const box = await page.locator('.pd-sats').boundingBox();
    const view = page.viewportSize();
    expect(box && view && Math.round(box.width) === view.width && Math.round(box.height) === view.height).toBe(true);

    await page.locator('[data-satellite="dev"] .pd-sat__main').click();
    await expect(page).toHaveURL(/#\/satellites\/dev$/);
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/#\/satellites$/);

    await page.locator('.pd-sats__home').click();
    await expect(page).toHaveURL(/#\/board\/plants$/);
    await expect(page.locator('.pd-shell')).toBeVisible();
  });
});

test('the whole tour runs without an error in the console', async ({ page }) => {
  const errors: string[] = [];

  page.on('pageerror', (e) => errors.push(String(e)));
  // a failed request is reported with its address below, so the console line without one is skipped
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text());
  });
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) errors.push(`${r.status()} ${r.url()}`);
  });
  await page.goto('/#/flows/plants');
  await expect(page.locator('.pd-dg-field').first()).toBeVisible();
  for (const address of [
    '#/board/plants',
    '#/flows/plants',
    '#/s/plant-list',
    '#/ds',
    '#/ds/health',
    '#/skills',
    '#/satellites',
    '#/satellites/product-design',
  ]) {
    await page.goto(`/${address}`);
    // the satellites are a screen of their own, without the board's top bar
    await expect(page.locator(/^#\/(satellites|skills)/.test(address) ? '.pd-sats' : '.pd-top')).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test.describe('the first time', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('says how Orbito works, asks for a name once and signs comments with it', async ({ page }) => {
    await page.goto('/#/board/plants');
    const welcome = page.getByRole('dialog', { name: 'Welcome to Orbito' });

    await expect(welcome).toContainText('agent first');
    // git's name may arrive as a suggestion at the very moment the name is typed: type until the field holds the name
    const name = welcome.getByRole('textbox');

    await expect(async () => {
      await name.fill('Ola');
      await expect(name).toHaveValue('Ola', { timeout: 500 });
    }).toPass();
    await welcome.getByRole('button', { name: 'Start' }).click();
    await expect(welcome).toHaveCount(0);
    await page.reload();
    await expect(page.locator('.pd-top')).toBeVisible();
    await expect(welcome).toHaveCount(0);
    await page.goto('/#/s/plant-list');
    await page.locator('.pd-commentstoggle').click();
    await expect(page.getByRole('dialog', { name: /^Comments on/ })).toContainText('Signed as Ola');
  });
});

test('the pages list shows five and a half pages, as in Figma, and scrolls for more', async ({ page }) => {
  await openBoard(page);
  const list = page.locator('.pd-pages__list');

  // the demo has three pages: add copies of a row to stand for a project with many
  await list.evaluate((ul) => {
    for (let i = 0; i < 6; i++) ul.appendChild(ul.firstElementChild!.cloneNode(true));
  });
  const { shown, full, row } = await list.evaluate((ul) => ({
    shown: ul.clientHeight,
    full: ul.scrollHeight,
    row: (ul.firstElementChild as HTMLElement).offsetHeight,
  }));

  expect(shown).toBe(5.5 * row + 5);
  expect(full).toBeGreaterThan(shown);
});

test('the pages and the features scroll on their own: scrolling a long feature list keeps the pages in view', async ({
  page,
}) => {
  await openBoard(page);
  const tree = page.locator('.pd-drawer__body--project > .pd-tree');

  // the demo has a few features: add copies of its rows to stand for a project with many
  await tree.evaluate((nav) => {
    const level = nav.querySelector('ul')!;

    for (let i = 0; i < 40; i++) level.appendChild(level.firstElementChild!.cloneNode(true));
  });
  await tree.hover();
  await page.mouse.wheel(0, 4000);
  await expect.poll(() => tree.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  // the panel itself did not move: the pages are where they were, in view
  expect(await page.locator('.pd-drawer__body').evaluate((el) => el.scrollTop)).toBe(0);
  await expect(page.locator('.pd-pages')).toBeInViewport();
});

test('the pages list grows and shrinks by its bottom edge, and keeps its height', async ({ page }) => {
  await openBoard(page);
  const list = page.locator('.pd-pages__list');
  const grip = page.locator('.pd-pages__grip');
  const height = () => list.evaluate((ul) => Math.round(ul.getBoundingClientRect().height));
  const before = await height();

  // the demo has three pages: drag the edge up to two rows
  await page.locator('.pd-pages').hover();
  const box = (await grip.boundingBox())!;

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y - 60, { steps: 5 });
  await page.mouse.up();
  const two = await height();

  expect(two).toBeLessThan(before);
  expect(two).toBe(65);
  await page.reload();
  await expect.poll(height).toBe(65);
  // the keyboard does the same, one row at a time, up to all the pages
  await grip.focus();
  await page.keyboard.press('ArrowDown');
  await expect.poll(height).toBe(await list.evaluate((ul) => ul.scrollHeight));
  await page.evaluate(() => localStorage.removeItem('pd.pagesHeight'));
});

test.describe('a narrow board', () => {
  test('the island and the first screen stay clear: the island fits the board, the changes bar covers no card', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await openBoard(page);
    const main = await page.locator('.pd-main').boundingBox();
    const island = await page.locator('.pd-island').boundingBox();

    expect(main && island).toBeTruthy();
    if (!main || !island) return;
    expect(island.x).toBeGreaterThanOrEqual(main.x);
    expect(island.x + island.width).toBeLessThanOrEqual(main.x + main.width);
    // the camera starts under the Approved / Latest bar and its list of changes
    const bar = await page.locator('.pd-changes').boundingBox();
    const card = await page.locator('[data-pd-card]').first().boundingBox();

    expect(bar && card).toBeTruthy();
    if (bar && card) expect(card.y).toBeGreaterThan(bar.y + bar.height);
  });
});
