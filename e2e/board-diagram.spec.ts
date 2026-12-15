import { expect, test } from '@playwright/test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Page } from '@playwright/test';

import { clearSettings, setSettings } from './settings-helpers.ts';

// The board is the flows diagram drawn with live screens (core/src/layout.ts, `layoutBoard`): one field per feature,
// states under their step, alternative and error flows as branches one row lower, ways into another feature as exit
// cards, arrows that start beside the element that triggers them. The left panel lists the same features.

const DEMO = resolve(dirname(fileURLToPath(import.meta.url)), '../demo');

type Box = { x: number; y: number; width: number; height: number };

const cardOf = (page: Page, id: string) => page.locator(`[data-pd-card][data-screen="${id}"]`).first();
const box = async (page: Page, id: string) => (await cardOf(page, id).boundingBox())!;

/** The approved screens, so the ids are the demo's plain ones. */
const approved = (page: Page) => page.addInitScript(() => localStorage.setItem('pd.changes.product', 'approved'));

const open = async (page: Page, address: string, first = 'plant-list') => {
  await page.goto(`/${address}`);
  await expect(cardOf(page, first)).toBeVisible();
  // the arrows are drawn once the links of the screens are known
  await expect(page.locator('.pd-edge').first()).toBeAttached();
};

test.describe('the board as a diagram', () => {
  test('hangs a state under its step', async ({ page }) => {
    await approved(page);
    await open(page, '#/board/plants');
    const step = await box(page, 'plant-list');
    const state = await box(page, 'plant-list-empty');

    expect(state.y).toBeGreaterThan(step.y + step.height);
    // under it: the two cards share their columns
    expect(state.x).toBeLessThan(step.x + step.width);
    expect(state.x + state.width).toBeGreaterThan(step.x);
  });

  test('draws an alternative flow as a branch, one row below the main path, in the same field', async ({ page }) => {
    await approved(page);
    await open(page, '#/board/plants');
    const main = await box(page, 'plant-detail');
    const branch = await box(page, 'schedule');

    // "Water from the weekly schedule" leaves the main path and joins it at the detail: below it, not in a row of its own
    expect(branch.y).toBeGreaterThan(main.y + main.height);
    // in the field of "Water a plant": one field per happy flow, the alternative and error flows in the one they leave
    await expect(page.locator('.pd-field')).toHaveCount(2);
    // in the board's own coordinates, so a camera that moves meanwhile does not matter
    const world = (sel: string) =>
      page.locator(sel).evaluateAll((els) =>
        els.map((el) => {
          const st = (el as HTMLElement).style;

          return {
            x: parseFloat(st.left),
            y: parseFloat(st.top),
            width: parseFloat(st.width),
            height: parseFloat(st.height),
          };
        }),
      );
    const fields = await world('.pd-field');
    const [m] = await world('[data-pd-card][data-screen="plant-detail"]');
    const [b] = await world('[data-pd-card][data-screen="schedule"]');
    const inside = (r: Box, f: Box) =>
      r.x >= f.x && r.y >= f.y && r.x + r.width <= f.x + f.width && r.y + r.height <= f.y + f.height;
    const home = fields.find((f) => inside(m!, f));

    expect(home).toBeTruthy();
    expect(inside(b!, home!)).toBe(true);
    // the main path stays in one row, its title rows on one line
    const row = await Promise.all(['plant-list', 'plant-detail', 'watered'].map((id) => box(page, id)));

    expect(new Set(row.map((r) => Math.round(r.y))).size).toBe(1);
  });

  test('leads into another feature through an exit card, which opens that feature', async ({ page }) => {
    await open(page, '#/board/account/A1', 'schedule');
    const exit = page.locator('.pd-dg-exit').first();

    await expect(exit).toBeVisible();
    const to = await exit.getAttribute('data-pd-exit');

    expect(to).toBeTruthy();
    await exit.click();
    await expect(page).toHaveURL(new RegExp(`#/board/account/${to}$`));
    await expect(page.locator('.pd-field')).toHaveCount(1);
  });

  test('starts an arrow beside the element that triggers it', async ({ page }) => {
    await approved(page);
    await open(page, '#/board/plants');
    const card = cardOf(page, 'plant-list');
    // the top-most element of the list that leads to the detail
    const triggers = await card.locator('[data-pd-to="plant-detail"]').evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();

        return { top: r.top, bottom: r.bottom };
      }),
    );
    const trigger = triggers.sort((a, b) => a.top - b.top)[0]!;
    const dot = (await page.locator('[data-pd-edge="plant-list>plant-detail"] .pd-dg-dot').boundingBox())!;
    const frame = (await card.locator('.pd-card__frame').boundingBox())!;
    const y = dot.y + dot.height / 2;

    expect(y).toBeGreaterThanOrEqual(trigger.top - 1);
    expect(y).toBeLessThanOrEqual(trigger.bottom + 1);
    // beside the screen, never over it
    expect(dot.x).toBeGreaterThanOrEqual(frame.x + frame.width - 1);
  });

  test('the left panel lists the features the board draws', async ({ page }) => {
    for (const [address, first] of [
      ['#/board/plants', 'plant-list'],
      ['#/board/account', 'schedule'],
    ] as const) {
      await open(page, address, first);
      const fields = await page.locator('.pd-field__head b').allTextContents();
      const tree = await page
        .locator('.pd-tree > .pd-tree__level > li > .pd-tree__line .pd-tree__name')
        .allTextContents();

      expect(tree).toEqual(fields);
      // the pages list counts features the same way
      const count = await page.locator('.pd-pages__page.is-on .pd-tree__code').textContent();

      expect(Number(count)).toBe(fields.length);
    }
  });

  test('draws a screen two features pass through once: a small card in the other takes you to it', async ({ page }) => {
    await approved(page);
    await open(page, '#/board/plants');
    // "Add a plant" starts at the list "Water a plant" draws
    await expect(page.locator('[data-pd-card][data-screen="plant-list"]')).toHaveCount(1);
    const ref = page.locator('.pd-dg-ref[data-pd-ref="plant-list"]');

    await expect(ref).toBeVisible();
    await expect(ref).toContainText('List');
    await expect(ref).toContainText('P1');
    // its arrow is drawn as if the screen were there
    await expect(page.locator('[data-pd-edge^="ref:"]').first()).toBeAttached();
    await ref.click();
    // selected, as a click on it would
    await expect(cardOf(page, 'plant-list')).toHaveClass(/pd-card--hl/);
    const root = (await page.locator('.pd-board').boundingBox())!;
    const live = await box(page, 'plant-list');

    expect(live.x).toBeGreaterThanOrEqual(root.x);
    expect(live.x + live.width).toBeLessThanOrEqual(root.x + root.width);
  });

  test('fits the page into the part of the board no panel, bar or island covers', async ({ page }) => {
    for (const [address, first] of [
      ['#/board/plants', 'plant-list'],
      ['#/board/account', 'schedule'],
    ] as const) {
      await open(page, address, first);
      const check = async () => {
        const root = (await page.locator('.pd-board').boundingBox())!;
        const island = (await page.locator('.pd-island').boundingBox())!;
        const fields = await Promise.all(
          (await page.locator('.pd-field').all()).map(async (f) => (await f.boundingBox())!),
        );

        for (const f of fields) {
          expect(f.x).toBeGreaterThanOrEqual(root.x - 1);
          expect(f.x + f.width).toBeLessThanOrEqual(root.x + root.width + 1);
          expect(f.y + f.height).toBeLessThanOrEqual(island.y + 1);
        }
      };

      // the first view
      if (address.endsWith('account')) await check();
      await page.keyboard.press('Shift+Digit1');
      await page.waitForTimeout(400);
      await check();
    }
  });

  test('the first view follows the panels: hidden with Ctrl+backslash, the page fits the wider board', async ({
    page,
  }) => {
    await open(page, '#/board/plants');
    const centred = async () => {
      const root = (await page.locator('.pd-board').boundingBox())!;
      const fields = await Promise.all(
        (await page.locator('.pd-field').all()).map(async (f) => (await f.boundingBox())!),
      );
      const left = Math.min(...fields.map((f) => f.x));
      const right = Math.max(...fields.map((f) => f.x + f.width));

      expect(left).toBeGreaterThanOrEqual(root.x - 1);
      expect(right).toBeLessThanOrEqual(root.x + root.width + 1);
      // in the middle of the board, as a fitted view is
      expect(Math.abs((left + right) / 2 - (root.x + root.width / 2))).toBeLessThan(40);
    };

    await centred();
    await page.keyboard.press('Control+Backslash');
    await expect(page.locator('.pd-shell')).toHaveClass(/no-drawer/);
    await expect
      .poll(async () => {
        try {
          await centred();

          return true;
        } catch {
          return false;
        }
      })
      .toBe(true);
  });

  test('keeps the status and stage of a feature inside its field, however narrow', async ({ page, request }) => {
    clearSettings(DEMO);
    await setSettings(request, 'team', { workStatus: true, handoverStages: true });
    try {
      for (const [address, first] of [
        ['#/board/plants', 'plant-list'],
        ['#/board/account', 'schedule'],
      ] as const) {
        await open(page, address, first);
        await expect(page.locator('.pd-field__head .pd-handover').first()).toBeVisible();
        const spill = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('.pd-field__head')].map((head, i) => {
            const field = document.querySelectorAll<HTMLElement>('.pd-field')[i]!.getBoundingClientRect();
            const pills = [...head.querySelectorAll('.pd-status')].map((p) => p.getBoundingClientRect().right);

            return Math.max(0, ...pills) - field.right;
          }),
        );

        for (const over of spill) expect(over).toBeLessThanOrEqual(0);
      }
    } finally {
      clearSettings(DEMO);
    }
  });

  test('keeps the ways into another feature quiet until a card, a field name or the arrow itself is pointed at', async ({
    page,
  }) => {
    await approved(page);
    await open(page, '#/board/plants');
    const way = page.locator('g[data-pd-edge="x:plant-list-empty>add-plant"]');
    const label = page.locator('.pd-dg-label[data-pd-edge="x:plant-list-empty>add-plant"]');
    const opacity = () => way.evaluate((el) => Number(getComputedStyle(el).opacity));
    const quiet = async () => {
      await expect.poll(opacity).toBeLessThan(0.3);
      await expect(label).toBeHidden();
    };
    const full = async () => {
      await expect.poll(opacity).toBe(1);
      await expect(label).toBeVisible();
    };
    const away = () => page.mouse.move(2, 600);

    await quiet();
    // the name card of the feature it leads into
    await page.locator('a[data-pd-feature="P2"]').hover();
    await full();
    await away();
    await quiet();
    // the card it starts from
    const from = await box(page, 'plant-list-empty');

    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await full();
    await away();
    await quiet();
    // the arrow itself
    await way.locator('.pd-dg-hit').dispatchEvent('pointerover');
    await full();
  });

  test('far away, the "In review" tag sits over the status bar of its screen, never over what the screen shows', async ({
    page,
  }) => {
    await open(page, '#/board/plants');
    await expect(page.locator('.pd-world')).toHaveClass(/is-far/);
    const card = page.locator('[data-pd-card]:has(.pd-card__review)').first();
    // both at once, so a camera that moves in between does not matter
    const [frame, tag] = await card.evaluate((el) =>
      ['.pd-card__frame', '.pd-card__review'].map((sel) => {
        const r = el.querySelector(sel)!.getBoundingClientRect();

        return { x: r.x, y: r.y, width: r.width, height: r.height };
      }),
    );

    // its foot within the top 7% of the frame, from the left edge; above that it may reach into the title row
    expect(tag!.y + tag!.height).toBeLessThanOrEqual(frame!.y + frame!.height * 0.07 + 1);
    expect(tag!.y + tag!.height).toBeGreaterThan(frame!.y);
    expect(tag!.x).toBeGreaterThanOrEqual(frame!.x);
    expect(tag!.x + tag!.width).toBeLessThanOrEqual(frame!.x + frame!.width);
  });

  test('far away, the "In review" tag grows by the step the board sets on the world', async ({ page }) => {
    // the step is an attribute of the world that only the tag's rules name (a custom property there would restyle
    // every screen on the board at each step of a zoom): the tag must still pick it up
    await open(page, '#/board/plants');
    await expect(page.locator('.pd-world')).toHaveClass(/is-far/);
    const step = Number(await page.locator('.pd-world').getAttribute('data-far-k'));
    const tag = page.locator('.pd-card__review').first();

    expect(step).toBeGreaterThan(1);
    expect(Number(await tag.evaluate((el) => getComputedStyle(el).getPropertyValue('--pd-far-k')))).toBe(step);
    expect(await tag.evaluate((el) => getComputedStyle(el).transform)).not.toBe('none');
  });
});

test('the parts the pointer lights stand straight in the world, where the light looks for them', async ({ page }) => {
  // notation/light.ts indexes only the world's direct children and the arrow layer's: a part drawn inside a wrapper of
  // its own would never light up, without an error
  const loose = () =>
    page.locator('.pd-world').evaluate((world) =>
      [...world.querySelectorAll('[data-pd-edge], [data-pd-card], [data-pd-ref]')]
        .filter((el) => !el.closest('[data-pd-content]'))
        .filter((el) => {
          const up = el.parentElement;

          return !(up === world || (up?.classList.contains('pd-svg') && up.parentElement === world));
        })
        .map((el) => el.outerHTML.slice(0, 80)),
    );

  await approved(page);
  await open(page, '#/board/plants');
  expect(await page.locator('.pd-world [data-pd-ref]').count()).toBeGreaterThan(0);
  expect(await loose()).toEqual([]);
  await page.goto('/#/flows/plants');
  await expect(page.locator('.pd-world .pd-dg-card').first()).toBeVisible();
  await expect(page.locator('.pd-world [data-pd-edge]').first()).toBeAttached();
  expect(await loose()).toEqual([]);
});
