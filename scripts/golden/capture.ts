// Captures what the board and the Flows view draw in the Chrome on this computer, to compare a refactor with what came
// before it (the layout engine's own output is compared by `snapshot.ts`).
//
//   node scripts/golden/capture.ts --out <folder> --label before --project demo=demo [--project qa=<path>] [--port 5410]
//
// For every project it starts a dev server, opens each page on the board (Approved and Latest) and in the Flows view (the
// page and each feature) and saves, under `<out>/<label>/`:
// - `fixtures/<project>.json`: the pages, the screens and the links the probe found, what `snapshot.ts` lays out;
// - `dom/<project>.json`: Orbito's own elements in the world (every card, field, arrow and label with its classes and
//   place; never what is inside a screen), the camera (the world's transform), what the pointer lights over each of
//   them, and on the board two harder cases: the pointer on a card before the links are known (held back until then),
//   then after they come in, and the same light after the board renders again (a click that selects, then Esc);
// - `shots/<project>/*.png`: the first view of each, for a person to look at.
//
// `--compare <label>` compares the DOM files with a tolerance: the same elements, attributes, text and light, and every
// number within half a pixel (the camera's zoom within 0.0005). The probe reads the links at slightly different
// sub-pixel places from one load to the next (a font or a picture comes in a moment later), so an exact compare would
// fail on unchanged code; the tolerance absorbs that and nothing a person could see. Screenshots are information only:
// the compare counts pixels more than 8 levels apart in a channel, and never fails on them.
//
// A project's path may be outside this repository: the results go to `--out`, never into the repository.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { chromium } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const { values } = parseArgs({
  options: {
    out: { type: 'string' },
    label: { type: 'string', default: 'run' },
    project: { type: 'string', multiple: true, default: [] },
    port: { type: 'string', default: '5410' },
    // pages only (no screenshots, no hover): quicker, for the fixtures
    quick: { type: 'boolean', default: false },
    // a label captured before: every DOM file and screenshot must be the same
    compare: { type: 'string' },
  },
});
if (!values.out) throw new Error('--out <folder> is required');
const out = resolve(values.out, values.label);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const startServer = async (root: string, port: number) => {
  const vite = join(repo, 'node_modules/vite/bin/vite.js');
  const server = spawn(process.execPath, [vite, root, '--port', String(port), '--strictPort'], {
    cwd: root,
    stdio: 'ignore',
    detached: process.platform !== 'win32',
  });

  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`http://localhost:${port}`)).ok) return server;
    } catch {
      /* not up yet */
    }
    await sleep(500);
  }
  throw new Error(`the dev server did not start on ${port}`);
};

const stopServer = (server: ReturnType<typeof spawn>) => {
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(server.pid), '/t', '/f'], { stdio: 'ignore' });
  else if (server.pid) process.kill(-server.pid);
};

type Fixture = { pages: { key: string; flows: { key: string; screens: string[] }[] }[] };

/** Holds the probe back until `__pdRelease()`: it waits on a zero-delay timer before its first screen, so no links come in. */
const HOLD_PROBE = `(() => {
  const later = window.setTimeout.bind(window);
  const held = [];
  window.__pdHeld = true;
  window.setTimeout = (fn, ms, ...args) => {
    if (window.__pdHeld && !ms) { held.push(() => fn(...args)); return 0; }
    return later(fn, ms, ...args);
  };
  window.__pdRelease = () => { window.__pdHeld = false; for (const f of held.splice(0)) later(f, 0); };
})()`;

/** The camera: the world's transform (a paused animation moves it, so the computed style is the only place to read it). */
const readCamera = (page: Page) =>
  page.evaluate(() => {
    const world = document.querySelector<HTMLElement>('.pd-world');
    const m = world ? new DOMMatrixReadOnly(getComputedStyle(world).transform) : null;

    // the zoom in thousandths, so the compare's half-unit tolerance is 0.0005 of zoom
    return m && { k1000: m.a * 1000, x: m.e, y: m.f };
  });

/** What is lit in the world now: its focus and every one of Orbito's elements marked `is-on`. */
const readLit = (page: Page) =>
  page.evaluate(() => {
    const world = document.querySelector<HTMLElement>('.pd-world');
    const name = (el: Element) =>
      [
        el.tagName.toLowerCase(),
        ...[...el.attributes]
          .filter((a) => a.name.startsWith('data-'))
          .map((a) => `${a.name}=${a.value}`)
          .sort(),
      ].join(' ');

    return {
      focus: !!world?.classList.contains('has-focus'),
      on: [...(world?.querySelectorAll('.is-on') ?? [])]
        .filter((el) => !el.closest('[data-pd-content]') && !el.closest('[data-pd-ui]'))
        .map(name)
        .sort(),
    };
  });

/** Orbito's own elements in the world, in order, with what places them; the inside of a screen is left out. */
const readWorld = (page: Page) =>
  page.evaluate(() => {
    const world = document.querySelector<HTMLElement>('.pd-world');

    if (!world) return null;
    const read = (el: Element): unknown => {
      const attrs: Record<string, string> = {};

      for (const a of el.attributes) attrs[a.name] = a.value;
      const inside = el.hasAttribute('data-pd-content');

      return {
        tag: el.tagName.toLowerCase(),
        attrs,
        ...(inside
          ? {}
          : el.children.length
            ? { kids: [...el.children].map((k) => read(k)) }
            : { text: el.textContent ?? '' }),
      };
    };

    return read(world);
  });

/** What the pointer lights over each of Orbito's elements: the world's focus and every element marked `is-on`. */
const readHover = (page: Page) =>
  page.evaluate(() => {
    const world = document.querySelector<HTMLElement>('.pd-world');
    const root = document.querySelector<HTMLElement>('.pd-board');

    if (!world || !root) return [];
    const name = (el: Element) =>
      [
        el.tagName.toLowerCase(),
        ...[...el.attributes]
          .filter((a) => a.name.startsWith('data-'))
          .map((a) => `${a.name}=${a.value}`)
          .sort(),
      ].join(' ');
    const targets = [
      ...world.querySelectorAll(
        ':scope > [data-pd-card], :scope > [data-pd-ref], :scope > [data-pd-node], :scope > * > a[data-pd-feature], :scope > a[data-pd-feature], :scope > div[data-pd-feature], :scope > .pd-svg > [data-pd-edge], :scope > [data-pd-edge]',
      ),
    ];
    const lit = () => ({
      focus: world.classList.contains('has-focus'),
      on: [...world.querySelectorAll('.is-on')]
        .filter((el) => !el.closest('[data-pd-content]') && !el.closest('[data-pd-ui]'))
        .map(name)
        .sort(),
    });

    return targets.map((el) => {
      el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));

      return { over: name(el), ...lit() };
    });
  });

const settle = async (page: Page) => {
  // a few frames for the layout effects, then the images of the screens
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 50)))),
  );
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.evaluate(() => document.fonts.ready);
  await sleep(400);
};

const capture = async (browser: Browser, name: string, port: number) => {
  const base = `http://localhost:${port}`;
  const open = async (hash: string, changes: 'latest' | 'approved' = 'latest', hold = false) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      storageState: {
        cookies: [],
        origins: [
          {
            origin: base,
            localStorage: [
              { name: 'pd.welcomed', value: '1' },
              { name: 'pd.changes.product', value: changes },
              { name: 'pd.changes.dev', value: changes },
            ],
          },
        ],
      },
    });
    const page = await context.newPage();

    if (hold) await page.addInitScript(HOLD_PROBE);
    await page.goto(`${base}/${hash}`);
    if (!hold) {
      await page.waitForFunction(() => '__orbito' in window, null, { timeout: 120_000 });
      await settle(page);
    }

    return { page, close: () => context.close() };
  };

  // the fixtures: what the probe found, read where the board leaves it for agents
  const first = await open('#/board');
  const fixture = (await first.page.evaluate(() => (window as unknown as { __orbito: unknown }).__orbito)) as Fixture;

  await first.close();
  mkdirSync(join(out, 'fixtures'), { recursive: true });
  writeFileSync(join(out, 'fixtures', `${name}.json`), JSON.stringify(fixture, null, 1));
  if (values.quick) return;

  const dom: Record<string, unknown> = {};
  /**
   * The board's two hard cases for the light. The pointer comes to rest on the first card while the links are held back
   * (a screen lights nothing until they are known), then they come in and the light follows without a move (c5ea68b);
   * then the board renders again under the still pointer (a click selects the card, Esc clears it) and the light stays.
   */
  const lateAndAgain = async (hash: string, changes: 'latest' | 'approved') => {
    const { page, close } = await open(hash, changes, true);
    const card = page.locator('.pd-world > [data-pd-card]').first();

    await card.waitFor({ state: 'visible', timeout: 120_000 });
    await settle(page);
    // the first card whose middle is on the board and not under a panel or a bar (its screen is inert, so the pointer
    // there is on the board's card)
    const at = await page.evaluate(() => {
      for (const el of document.querySelectorAll('.pd-world > [data-pd-card]')) {
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;

        if (document.elementFromPoint(x, y)?.closest('[data-pd-card]') === el) return { x, y };
      }

      return null;
    });

    if (!at) throw new Error(`${hash}: no card in view to point at`);
    await page.mouse.move(at.x, at.y);
    await settle(page);
    const before = await readLit(page);
    const linksKnown = await page.evaluate(() => '__orbito' in window);

    await page.evaluate(() => (window as unknown as { __pdRelease: () => void }).__pdRelease());
    await page.waitForFunction(() => '__orbito' in window, null, { timeout: 120_000 });
    await settle(page);
    const after = await readLit(page);
    // the first view follows the board when the links come in, so the card may have moved from under the pointer: what
    // is there now is part of the record
    const under = await page.evaluate(
      ([x, y]) => {
        const el = document.elementFromPoint(x, y);
        const mine = el?.closest('[data-pd-content]') ?? el;
        const own = mine?.closest('[data-pd-card], [data-pd-ref], [data-pd-edge], [data-pd-feature], [data-pd-node]');

        return own
          ? [...own.attributes]
              .filter((a) => a.name.startsWith('data-pd'))
              .map((a) => `${a.name}=${a.value}`)
              .sort()
              .join(' ')
          : String(mine?.className ?? '');
      },
      [at.x, at.y] as const,
    );

    await page.mouse.down();
    await page.mouse.up();
    await settle(page);
    const selected = await readLit(page);

    await page.keyboard.press('Escape');
    await settle(page);
    const cleared = await readLit(page);

    await close();
    if (linksKnown)
      console.log(`\n  ${hash}: the links were known before the pointer came (the late case not exercised)`);

    return { linksKnown, before, under, after, selected, cleared };
  };
  const shots = join(out, 'shots', name);

  mkdirSync(shots, { recursive: true });
  const views: [string, string, 'latest' | 'approved'][] = [];

  for (const p of fixture.pages) {
    for (const v of ['latest', 'approved'] as const) views.push([`board-${v}-${p.key}`, `#/board/${p.key}`, v]);
    views.push([`flows-${p.key}`, `#/flows/${p.key}`, 'latest']);
    for (const f of p.flows) {
      views.push([`board-latest-${p.key}-${f.key}`, `#/board/${p.key}/${f.key}`, 'latest']);
      views.push([`flows-${p.key}-${f.key}`, `#/flows/${p.key}/${f.key}`, 'latest']);
    }
  }
  for (const [key, hash, changes] of views) {
    const { page, close } = await open(hash, changes);

    await page.screenshot({ path: join(shots, `${key}.png`) });
    const camera = await readCamera(page);
    const world = await readWorld(page);
    const hover = await readHover(page);

    dom[key] = { camera, world, hover };
    await close();
    if (key.startsWith('board-') && !hash.split('/')[3]) dom[`${key}/late`] = await lateAndAgain(hash, changes);
    process.stdout.write('.');
  }
  process.stdout.write('\n');
  mkdirSync(join(out, 'dom'), { recursive: true });
  writeFileSync(join(out, 'dom', `${name}.json`), JSON.stringify(dom, null, 1));
};

const main = async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  let port = Number(values.port);

  try {
    for (const spec of values.project) {
      const [name, path] = spec.split('=') as [string, string];
      const root = resolve(repo, path);
      const server = await startServer(root, port);

      try {
        console.log(`${name}: ${root}`);
        await capture(browser, name, port);
      } finally {
        stopServer(server);
      }
      port++;
    }
  } finally {
    await browser.close();
  }
  console.log(`saved in ${out}`);
  if (values.compare) await compare(resolve(values.out!, values.compare));
};

/**
 * Two values the same but for numbers a fraction apart: the same keys, the same text around the numbers in a string,
 * and each number within `TOLERANCE`. Returns where they first differ, or nothing.
 */
const TOLERANCE = 0.5;
const NUMBER = /-?\d+(?:\.\d+)?(?:e-?\d+)?/g;
const near = (a: unknown, b: unknown, at = ''): string | undefined => {
  if (typeof a === 'number' && typeof b === 'number')
    return Math.abs(a - b) <= TOLERANCE ? undefined : `${at}: ${a} / ${b}`;
  if (typeof a === 'string' && typeof b === 'string') {
    if (a === b) return undefined;
    const na = a.match(NUMBER) ?? [];
    const nb = b.match(NUMBER) ?? [];

    if (a.replace(NUMBER, '#') !== b.replace(NUMBER, '#') || na.length !== nb.length)
      return `${at}: "${a.slice(0, 120)}" / "${b.slice(0, 120)}"`;
    const i = na.findIndex((x, j) => Math.abs(Number(x) - Number(nb[j])) > TOLERANCE);

    return i < 0 ? undefined : `${at}: ${na[i]} / ${nb[i]} in "${a.slice(0, 120)}"`;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return `${at}: ${a.length} / ${b.length} items`;
    for (let i = 0; i < a.length; i++) {
      const d = near(a[i], b[i], `${at}[${i}]`);

      if (d) return d;
    }
    return undefined;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a).sort();
    const kb = Object.keys(b).sort();

    if (ka.join() !== kb.join()) return `${at}: keys ${ka.join()} / ${kb.join()}`;
    for (const k of ka) {
      const d = near((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${at}.${k}`);

      if (d) return d;
    }
    return undefined;
  }
  return a === b ? undefined : `${at}: ${String(a)} / ${String(b)}`;
};

/** Pixels more than `LEVELS` apart in any channel between two screenshots, counted in the browser. */
const LEVELS = 8;
const pixelsApart = async (page: Page, a: Buffer, b: Buffer) =>
  page.evaluate(
    async ([x, y, levels]) => {
      const load = async (src: string) => {
        const img = new Image();

        img.src = src;
        await img.decode();
        const c = document.createElement('canvas');

        c.width = img.width;
        c.height = img.height;
        const g = c.getContext('2d')!;

        g.drawImage(img, 0, 0);

        return g.getImageData(0, 0, c.width, c.height).data;
      };
      const [p, q] = await Promise.all([load(x as string), load(y as string)]);

      if (p.length !== q.length) return -1;
      let n = 0;

      for (let i = 0; i < p.length; i += 4)
        if (
          Math.abs(p[i]! - q[i]!) > (levels as number) ||
          Math.abs(p[i + 1]! - q[i + 1]!) > (levels as number) ||
          Math.abs(p[i + 2]! - q[i + 2]!) > (levels as number)
        )
          n++;

      return n;
    },
    [`data:image/png;base64,${a.toString('base64')}`, `data:image/png;base64,${b.toString('base64')}`, LEVELS] as const,
  );

/** An earlier capture against this one: the DOM files with the tolerance above; the screenshots for information. */
const compare = async (was: string) => {
  let differ = 0;
  let same = 0;
  let viewsCompared = 0;
  const walk = (dir: string): string[] =>
    readdirSync(join(was, dir), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
    );
  const shots: string[] = [];

  for (const file of walk('.')) {
    const now = join(out, file);
    const parts = file.split(/[\\/]/).filter((x) => x && x !== '.');

    if (values.quick && parts[0] !== 'fixtures') continue;
    if (parts[0] === 'shots') {
      shots.push(file);
      continue;
    }
    if (!existsSync(now)) {
      console.log(`missing: ${file}`);
      differ++;
      continue;
    }
    const p = JSON.parse(readFileSync(join(was, file), 'utf8')) as Record<string, unknown>;
    const q = JSON.parse(readFileSync(now, 'utf8')) as Record<string, unknown>;
    const views = parts[0] === 'dom' ? [...new Set([...Object.keys(p), ...Object.keys(q)])] : [''];
    viewsCompared += views.filter(Boolean).length;
    const off = views
      .map((v) => [v, v ? near(p[v], q[v]) : near(p, q)] as const)
      .filter((x): x is readonly [string, string] => !!x[1]);

    if (!off.length) {
      same++;
      continue;
    }
    differ++;
    console.log(`differs: ${file}: ${off.length} view(s)`);
    for (const [v, where] of off.slice(0, 6)) console.log(`  ${v || '(file)'} ${where}`);
  }
  // the screenshots, for a person: how many pixels moved beyond a few levels, never a failure
  if (shots.length) {
    const browser = await chromium.launch({ channel: 'chrome' });
    const page = await browser.newPage();
    const apart: string[] = [];

    try {
      for (const file of shots) {
        const now = join(out, file);

        if (!existsSync(now)) continue;
        const n = await pixelsApart(page, readFileSync(join(was, file)), readFileSync(now));

        if (n) apart.push(`${file} (${n < 0 ? 'another size' : `${n} px`})`);
      }
    } finally {
      await browser.close();
    }
    console.log(
      apart.length
        ? `screenshots, information only: ${apart.length} of ${shots.length} have pixels more than ${LEVELS} levels apart: ${apart.slice(0, 8).join(', ')}`
        : `screenshots: all ${shots.length} within ${LEVELS} levels`,
    );
  }
  console.log(
    differ
      ? `${differ} differ, ${same} the same`
      : `all ${same} the same as ${was} (${viewsCompared} views, within ${TOLERANCE} px)`,
  );
  if (differ) process.exitCode = 1;
};

await main();
