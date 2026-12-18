// Orbito shows people's screens; it never changes how they look. An update of the tool must not restyle a design.
// These tests fail when a style of Orbito can reach an element inside a screen (or a component in the catalog), and
// when a screen on the board is drawn differently from the same screen in the prototype.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Puts one element of every common kind into each place that holds a project's own content (`data-pd-content`), then
 * asks every rule of Orbito's styles whether it matches one of them. States (`:hover`, `:focus-visible`) count as on.
 */
const reached = (page: Page) =>
  page.evaluate(() => {
    const TAGS =
      'div span p h1 h2 h3 h4 h5 h6 a button input select textarea label ul ol li dl dt dd section article header footer nav main aside figure figcaption small b i em strong code pre kbd summary details img table tr td th form hr'.split(
        ' ',
      );
    const SVG = 'g path text circle rect line'.split(' ');
    // what a rule like `figcaption small` or `li b` needs: every element also holds one of each of these
    const INSIDE = 'span small b i a p li code button'.split(' ');
    // the cards of a board sit under the same panels: one host for each different line of ancestors is enough
    const lineage = (el: Element) => {
      const classes: string[] = [];

      for (let up = el.parentElement; up; up = up.parentElement) classes.push(up.className.toString());

      return classes.join('<');
    };
    const hosts = [
      ...new Map([...document.querySelectorAll('[data-pd-content]')].map((h) => [lineage(h), h])).values(),
    ];
    const probes = hosts.map((host) => {
      const probe = document.createElement('div');
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

      probe.setAttribute('data-probe', '');
      for (const tag of TAGS) {
        const el = probe.appendChild(document.createElement(tag));

        for (const inner of INSIDE) el.appendChild(document.createElement(inner));
      }
      for (const tag of SVG) svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', tag));
      probe.appendChild(svg);
      host.appendChild(probe);

      return probe;
    });
    const selectors: string[] = [];
    const collect = (rules: CSSRuleList) => {
      for (const rule of rules) {
        if (rule instanceof CSSStyleRule) selectors.push(...rule.selectorText.split(/,(?![^(]*\))/));
        else if ('cssRules' in rule) collect((rule as CSSGroupingRule).cssRules);
      }
    };

    for (const sheet of document.styleSheets) {
      try {
        collect(sheet.cssRules);
      } catch {
        /* a sheet from another origin: not Orbito's */
      }
    }
    const found = new Set<string>();

    for (const selector of selectors.map((s) => s.trim()).filter((s) => s.includes('pd-'))) {
      // a state can be on, a pseudo-element belongs to its element: what is left is the element the rule styles
      const plain = selector
        .replace(/::[\w-]+/g, '')
        .replace(/:(hover|focus-visible|focus-within|focus|active|disabled|checked)/g, '')
        .replace(/\s*([>+~])\s*/g, '$1')
        .replace(/(^|[\s>+~])(?=$|[\s>+~])/g, '$1*');

      try {
        for (const el of document.querySelectorAll(plain))
          if (el.closest('[data-probe]') && !el.hasAttribute('data-probe')) found.add(selector);
      } catch {
        /* a selector this check cannot rewrite: skipped */
      }
    }
    for (const probe of probes) probe.remove();

    return { hosts: hosts.length, found: [...found].sort() };
  });

/** The zoom the island shows, in percent. */
const zoom = async (page: Page) =>
  Number(((await page.locator('.pd-island__zoom span').textContent()) ?? '').replace('%', ''));
/** One zoom step with the keyboard, done once the island shows the new zoom. */
const step = async (page: Page, key: '-' | '+') => {
  const before = await zoom(page);

  await page.keyboard.press(key);
  await expect.poll(() => zoom(page)).not.toBe(before);
};
/** Zooms in until the board draws its screens in full (a board often opens further out than that). */
const near = async (page: Page) => {
  while ((await zoom(page)) < 57) await step(page, '+');
  await expect(page.locator('.pd-world')).not.toHaveClass(/is-far/);
};

test.describe('Orbito never restyles a screen', () => {
  test('on the board and in the screen details', async ({ page }) => {
    await page.goto('/#/board/plants');
    const card = page.locator('[data-pd-card][data-screen="plant-list"]').first();

    await expect(card.locator('[data-pd-content]')).toBeVisible();
    await card.click();
    await expect(page.locator('.pd-insp__preview [data-pd-content]')).toBeVisible();
    await near(page);
    const { hosts, found } = await reached(page);

    expect(hosts).toBeGreaterThan(1);
    expect(found).toEqual([]);
  });

  test('a screen of its own data-card, data-edge, data-ref and data-pd-comment keeps its classes, and a click on it selects the screen', async ({
    page,
  }) => {
    await page.addInitScript(() => localStorage.setItem('pd.changes.product', 'approved'));
    await page.goto('/#/board/plants');
    const card = (id: string) => page.locator(`[data-pd-card][data-screen="${id}"]`).first();

    await expect(card('plant-list').locator('[data-pd-content]')).toBeVisible();
    await expect(page.locator('.pd-edge').first()).toBeAttached();
    // what a project may well have: a selectable card of its design system, its own references, a chart's edges
    await card('plant-list')
      .locator('[data-pd-content]')
      .evaluate((content) => {
        const own = (attrs: Record<string, string>, cls: string) => {
          const el = document.createElement('div');

          for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
          el.className = cls;
          el.style.cssText = 'position:absolute;inset:0;z-index:5';
          content.appendChild(el);
        };

        // named like the board's own: a card of a screen the hover lights, an arrow, a small card
        own({ 'data-card': '', 'data-screen': 'plant-detail', 'data-edge': 'plant-list>plant-detail' }, 'mine-a');
        own({ 'data-card': '', 'data-screen': 'nothing', 'data-ref': 'hero', 'data-node': 'hero' }, 'mine-b is-on');
        // and the board's comment button: a click on it must not open another screen's comments (the screen is inert on
        // the board, and the board reads its own elements from the edge of a screen outwards, so this holds twice)
        own({ 'data-pd-comment': 'plant-detail' }, 'mine-c');
      });
    const classes = () =>
      card('plant-list')
        .locator('[data-pd-content] .mine-a, [data-pd-content] .mine-b, [data-pd-content] .mine-c')
        .evaluateAll((els) => els.map((el) => el.className));
    const plain = ['mine-a', 'mine-b is-on', 'mine-c'];

    // the pointer over another screen, then over this one: the board lights its own cards and arrows, nothing inside
    const other = (await card('plant-detail').boundingBox())!;

    await page.mouse.move(other.x + other.width / 2, other.y + other.height / 2);
    await expect(card('plant-detail')).toHaveClass(/is-on/);
    expect(await classes()).toEqual(plain);
    const box = (await card('plant-list').boundingBox())!;

    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(card('plant-list')).toHaveClass(/is-on/);
    expect(await classes()).toEqual(plain);
    // a click inside selects the screen, as anywhere on a screen
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(card('plant-list')).toHaveClass(/pd-card--hl/);
    await expect(page.locator('.pd-bubble')).toHaveCount(0);
    expect(await classes()).toEqual(plain);
  });

  test('in the prototype', async ({ page }) => {
    await page.goto('/#/s/plant-list');
    await expect(page.locator('.pd-stage__frame[data-pd-content]')).toBeVisible();
    const { hosts, found } = await reached(page);

    expect(hosts).toBe(1);
    expect(found).toEqual([]);
  });

  // the cover (tiles), a component with variants only (tiles), the large one with do / don't beside it, and the grid of
  // variants and states: every place the catalog draws a component
  for (const address of ['#/ds', '#/ds/ListItem', '#/ds/Button', '#/ds/Field'])
    test(`in the catalog of the design system: ${address}`, async ({ page }) => {
      await page.goto(`/${address}`);
      await expect(page.locator('[data-pd-content]').first()).toBeVisible();
      const { hosts, found } = await reached(page);

      expect(hosts).toBeGreaterThan(0);
      expect(found).toEqual([]);
    });

  // the review of a change puts the approved screen and the new one side by side
  test('in the review of a change', async ({ page }) => {
    await page.goto('/#/review/change%3Aux-audit');
    await expect(page.locator('.pd-review [data-pd-content]').first()).toBeVisible();
    const { hosts, found } = await reached(page);

    expect(hosts).toBeGreaterThan(0);
    expect(found).toEqual([]);
  });
});

/**
 * Whether two drawings of a screen are the same, with the rounding of a scaled screen taken out. The browser works out
 * the lengths of a screen scaled with CSS `zoom` from the scaled size and back, which leaves hairs: 168.019px for 168px,
 * -66.2969px for -66.3px, an automatic margin 0.16px longer, and `0px 0.028px` where `0px` was. Lengths match when they
 * are less than half a pixel apart (a restyle moves things by whole pixels) and every other value must be equal, so any
 * real change of a style still fails.
 */
const expectSameDrawing = (got: string[], want: string[]) => {
  // a box shorthand ("0px 0.03px") written as four sides, so two ways of writing the same box compare side by side
  const sides = (value: string) => {
    const parts = value.split(' ');
    if (parts.length < 1 || parts.length > 4 || !parts.every((p) => /^-?[\d.]+px$/.test(p))) return null;
    const [t = 0, r = t, b = t, l = r] = parts.map((p) => Number.parseFloat(p));
    return [t, r, b, l];
  };
  const same = (a: string, b: string) => {
    if (a === b) return true;
    const x = sides(a);
    const y = sides(b);
    if (x && y) return x.every((n, i) => Math.abs(n - y[i]!) < 0.5);
    // lengths inside any other value (a shadow, a filter): the text around them equal, the numbers close
    const num = /-?\d+(?:\.\d+)?px/g;
    if (a.replace(num, '#') !== b.replace(num, '#')) return false;
    const na = a.match(num) ?? [];
    const nb = b.match(num) ?? [];
    return (
      na.length === nb.length && na.every((n, i) => Math.abs(Number.parseFloat(n) - Number.parseFloat(nb[i]!)) < 0.5)
    );
  };
  const differing = got
    .map((line, i) => [line, want[i] ?? ''] as const)
    .filter(([a, b]) => {
      const pa = a.split(' | ');
      const pb = b.split(' | ');
      return pa.length !== pb.length || pa.some((v, j) => !same(v, pb[j]!));
    });

  expect(got.length).toBe(want.length);
  expect(differing).toEqual([]);
};

/** How every element of the screen in `host` is drawn: the properties a restyling would change. */
const drawn = (page: Page, host: string) =>
  page
    .locator(host)
    .first()
    .evaluate((el) =>
      [...el.querySelectorAll('*')].map((node) => {
        const s = getComputedStyle(node);

        return [
          node.tagName.toLowerCase(),
          s.display,
          s.visibility,
          s.opacity,
          s.color,
          s.backgroundColor,
          s.backgroundImage,
          s.backdropFilter,
          s.filter,
          s.mixBlendMode,
          s.boxShadow,
          s.borderRadius,
          s.fontFamily,
          s.fontSize,
          s.fontWeight,
          s.lineHeight,
          s.letterSpacing,
          s.textTransform,
          s.margin,
          s.padding,
        ].join(' | ');
      }),
    );

test('a screen is drawn the same on the board, in the screen details and in the prototype', async ({ page }) => {
  // a screen with frosted glass, gradients and shadows: the effects a shortcut would be tempted to drop
  const id = 'plant-detail';

  // the prototype follows the Latest view, where this screen has a newer one waiting: compare the approved screen
  await page.addInitScript(() => localStorage.setItem('pd.changes.product', 'approved'));
  await page.goto(`/#/s/${id}`);
  await expect(page.locator('.pd-stage__frame[data-pd-content]')).toBeVisible();
  const prototype = await drawn(page, '.pd-stage__frame[data-pd-content]');

  expect(prototype.some((line) => line.includes('blur('))).toBe(true);
  await page.goto('/#/board/plants');
  const card = page.locator(`[data-pd-card][data-screen="${id}"]`).first();

  await expect(card.locator('[data-pd-content]')).toBeVisible();
  await card.click();
  await expect(page.locator('.pd-insp__preview [data-pd-content]')).toBeVisible();
  // the details always show a screen in full; the board does from half the real size up
  expect(await drawn(page, '.pd-insp__preview [data-pd-content]')).toEqual(prototype);
  await near(page);
  expect(await drawn(page, `[data-pd-card][data-screen="${id}"] [data-pd-content]`)).toEqual(prototype);
});

test('the approved screen is drawn the same in the review of a change as in the prototype', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pd.changes.product', 'approved'));
  await page.goto('/#/s/plant-detail');
  await expect(page.locator('.pd-stage__frame[data-pd-content]')).toBeVisible();
  const prototype = await drawn(page, '.pd-stage__frame[data-pd-content]');

  await page.goto('/#/review/change%3Aux-audit');
  // the side without `is-latest` is the approved screen the change replaces
  const approved = '.pd-review__side:not(.is-latest) [data-pd-content]';

  await expect(page.locator(approved).first()).toBeVisible();
  expect(await drawn(page, approved)).toEqual(prototype);
});

test('the approved web screen is drawn the same in the big compare at 100% as in the prototype', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pd.changes.product', 'approved'));
  await page.goto('/#/s/admin-catalog');
  await expect(page.locator('.pd-stage__frame[data-pd-content]')).toBeVisible();
  const prototype = await drawn(page, '.pd-stage__frame[data-pd-content]');

  await page.goto('/#/review/change%3Adense-catalogue/admin-catalog-v2');
  await page.getByRole('button', { name: '100%', exact: true }).click();
  await page.getByRole('button', { name: 'Before', exact: true }).click();
  const approved = '.pd-review__side:not(.is-latest) [data-pd-content]';

  await expect(page.locator(approved).first()).toBeVisible();
  // at 100% nothing scales the screen at all; at any zoom the scaling is outside, on the container
  expect(
    await page
      .locator(approved)
      .first()
      .evaluate((el) => getComputedStyle(el).transform),
  ).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
  // the prototype scales the screen to fit the window, which leaves a hair of rounding in computed lengths
  expectSameDrawing(await drawn(page, approved), prototype);
  const { hosts, found } = await reached(page);

  expect(hosts).toBeGreaterThan(0);
  expect(found).toEqual([]);
});

test('a screen starts from the same plain text wherever it is shown, never from the panel around it', async ({
  page,
}) => {
  // what an element inherits when the design sets nothing itself
  const inherited = (host: string) =>
    page
      .locator(host)
      .first()
      .evaluate((el) => {
        const s = getComputedStyle(el);

        return [
          s.color,
          s.fontFamily,
          s.fontSize,
          s.fontWeight,
          s.fontStyle,
          s.lineHeight,
          s.letterSpacing,
          s.wordSpacing,
          s.textTransform,
          s.textAlign,
          s.textIndent,
          s.textShadow,
          s.whiteSpace,
          s.wordBreak,
          s.overflowWrap,
        ].join(' | ');
      });

  await page.goto('/#/s/plant-list');
  await expect(page.locator('.pd-stage__frame[data-pd-content]')).toBeVisible();
  const prototype = await inherited('.pd-stage__frame[data-pd-content]');

  await page.goto('/#/board/plants');
  const card = page.locator('[data-pd-card][data-screen="plant-list"]').first();

  await expect(card.locator('[data-pd-content]')).toBeVisible();
  expect(await inherited('[data-pd-card] [data-pd-content]')).toBe(prototype);
  await card.click();
  await expect(page.locator('.pd-insp__preview [data-pd-content]')).toBeVisible();
  expect(await inherited('.pd-insp__preview [data-pd-content]')).toBe(prototype);
  await page.goto('/#/ds/ListItem');
  await expect(page.locator('[data-pd-content]').first()).toBeVisible();
  expect(await inherited('[data-pd-content]')).toBe(prototype);
});

// The one exception, and its limits: far away (under half the real size, where a board is for moving around) the board
// leaves out the blur behind frosted glass, the costliest thing to draw. Nothing else, nowhere else.
test.describe('far away, the board leaves out only the blur behind glass', () => {
  const id = 'plant-detail';
  // its card: one per screen, in the field of its feature
  const host = `[data-pd-card][data-screen="${id}"] [data-pd-content]`;
  // the same lines as `drawn`, without the one property the far board may change
  const withoutBlur = (lines: string[]) =>
    lines.map((line) =>
      line
        .split(' | ')
        .map((value, i) => (i === 7 ? '' : value))
        .join(' | '),
    );

  test('from half the real size up, a screen on the board is drawn in full', async ({ page }) => {
    // the approved screens: on Latest this card shows the screen of a change
    await page.addInitScript(() => localStorage.setItem('pd.changes.product', 'approved'));
    await page.goto('/#/board/plants');
    await expect(page.locator(host).first()).toBeVisible();
    await near(page);
    // down to the last step above half (a step is a fifth): still in full
    while ((await zoom(page)) * 0.8 >= 52) await step(page, '-');
    expect(await zoom(page)).toBeGreaterThanOrEqual(52);
    await expect(page.locator('.pd-world')).not.toHaveClass(/is-far/);
    expect((await drawn(page, host)).some((line) => line.includes('blur('))).toBe(true);
  });

  test('below it only the blur is left out, and it comes back when you zoom in', async ({ page }) => {
    // the prototype follows the Latest view, where this screen has a newer one waiting: compare the approved screen
    await page.addInitScript(() => localStorage.setItem('pd.changes.product', 'approved'));
    await page.goto(`/#/s/${id}`);
    await expect(page.locator('.pd-stage__frame[data-pd-content]')).toBeVisible();
    const prototype = await drawn(page, '.pd-stage__frame[data-pd-content]');

    await page.goto('/#/board/plants');
    await expect(page.locator(host).first()).toBeVisible();
    while ((await zoom(page)) >= 49) await step(page, '-');
    await expect(page.locator('.pd-world')).toHaveClass(/is-far/);
    const far = await drawn(page, host);

    expect(far.some((line) => line.includes('blur('))).toBe(false);
    expect(withoutBlur(far)).toEqual(withoutBlur(prototype));
    // no other rule of Orbito reaches into a screen, far or near
    expect((await reached(page)).found).toEqual(['.pd-world.is-far [data-pd-content] *']);
    await near(page);
    expect(await drawn(page, host)).toEqual(prototype);
  });
});

// The prototype zooms the screen from outside. Zoomed in, a screen is drawn the same as at Fit, and no rule of Orbito reaches into it.
test('a screen in the prototype is drawn the same zoomed in (150% and more) as at Fit', async ({ page }) => {
  // a screen with frosted glass, gradients and shadows; the prototype follows the Latest view, which has a newer one of it waiting
  await page.addInitScript(() => localStorage.setItem('pd.changes.product', 'approved'));
  await page.goto('/#/s/plant-detail');
  await expect(page.locator('.pd-stage__frame[data-pd-content]')).toBeVisible();
  const fit = await drawn(page, '.pd-stage__frame[data-pd-content]');
  const inherits = await page
    .locator('.pd-stage__frame[data-pd-content]')
    .evaluate((el) => getComputedStyle(el).fontSize);

  expect(fit.some((line) => line.includes('blur('))).toBe(true);
  // from 100%: 125%, 156%, 195%
  for (const level of [125, 156, 195]) {
    await page.keyboard.press('Control+=');
    await expect.poll(() => zoom(page)).toBeGreaterThanOrEqual(level - 1);
    const host = '.pd-stage__frame[data-pd-content]';
    const scale = await page
      .locator(host)
      .evaluate((el) => el.getBoundingClientRect().width / (el as HTMLElement).offsetWidth);

    expect(Math.abs(scale - (await zoom(page)) / 100)).toBeLessThan(0.02);
    expectSameDrawing(await drawn(page, host), fit);
    expect(await page.locator(host).evaluate((el) => getComputedStyle(el).fontSize)).toBe(inherits);
    expect((await reached(page)).found).toEqual([]);
  }
});

test('a screen is drawn the same while the hints show over it', async ({ page }) => {
  await page.goto('/#/s/plant-list');
  await expect(page.locator('.pd-stage__frame[data-pd-content]')).toBeVisible();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const before = await drawn(page, '.pd-stage__frame[data-pd-content]');
  const size = () =>
    page.locator('.pd-stage__frame[data-pd-content]').evaluate((el) => el.innerHTML.length + el.outerHTML.length);
  const html = await size();

  // a click on an empty spot of the screen: every link is lit, in a layer of the viewer's own
  const spot = await page.locator('.pd-stage__frame[data-pd-content]').evaluate((el) => {
    const r = el.getBoundingClientRect();

    for (let y = r.top + 8; y < r.bottom - 8; y += 12)
      for (let x = r.left + 4; x < r.right - 4; x += 12) {
        const hit = document.elementFromPoint(x, y);

        if (hit && el.contains(hit) && !hit.closest('[data-pd-to], [data-pd-back], [data-pd-href]')) return { x, y };
      }

    throw new Error('no empty spot');
  });

  await page.mouse.click(spot.x, spot.y);
  await expect(page.locator('.pd-hints__box').first()).toBeVisible();
  expectSameDrawing(await drawn(page, '.pd-stage__frame[data-pd-content]'), before);
  expect(await size()).toBe(html);
});
