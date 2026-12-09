// Captures what the board and the Flows view draw in the Chrome on this computer, to compare a refactor with what came
// before it (the layout engine's own output is compared by `snapshot.ts`).
//
//   node scripts/golden/capture.ts --out <folder> --label before --project demo=demo [--project qa=<path>] [--port 5410]
//
// For every project it starts a dev server, opens each page on the board (Approved and Latest) and in the Flows view (the
// page and each feature) and saves, under `<out>/<label>/`:
// - `fixtures/<project>.json`: the pages, the screens and the links the probe found, what `snapshot.ts` lays out;
// - `dom/<project>.json`: Orbito's own elements in the world (every card, field, arrow and label with its classes and
//   place; never what is inside a screen), and what the pointer lights over each of them;
// - `shots/<project>/*.png`: the first view of each, to compare pixel by pixel.
//
// A project's path may be outside this repository: the results go to `--out`, never into the repository.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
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
  const open = async (hash: string, changes: 'latest' | 'approved' = 'latest') => {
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

    await page.goto(`${base}/${hash}`);
    await page.waitForFunction(() => '__orbito' in window, null, { timeout: 120_000 });
    await settle(page);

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
    const world = await readWorld(page);
    const hover = await readHover(page);
    // the probe reads the links on every load, and an element may stand a fraction of a pixel elsewhere when a font or a
    // picture comes in later: a view whose links differ between two captures is not compared
    const links = await page.evaluate(() =>
      JSON.stringify((window as unknown as { __orbito: { links: unknown } }).__orbito.links),
    );

    dom[key] = { links: createHash('sha1').update(links).digest('hex'), world, hover };
    await close();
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
  if (values.compare) compare(resolve(values.out!, values.compare));
};

/** Every file of an earlier capture against this one, byte for byte; a DOM file that differs names its views that do. */
const compare = (was: string) => {
  let differ = 0;
  let same = 0;
  let probe = 0;
  const linksOf = (root: string, project: string) => {
    const file = join(root, 'dom', `${project}.json`);

    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, { links: string }>) : {};
  };
  /** The two captures of a view read different links (see above). */
  const noisy = (project: string, view: string) =>
    linksOf(was, project)[view]?.links !== linksOf(out, project)[view]?.links;
  const walk = (dir: string): string[] =>
    readdirSync(join(was, dir), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
    );

  for (const file of walk('.')) {
    const now = join(out, file);

    if (values.quick && !file.startsWith('fixtures')) continue;
    if (!existsSync(now)) {
      console.log(`missing: ${file}`);
      differ++;
      continue;
    }
    const a = readFileSync(join(was, file));
    const b = readFileSync(now);

    if (a.equals(b)) {
      same++;
      continue;
    }
    const parts = file.split(/[\\/]/).filter((x) => x && x !== '.');

    if (parts[0] === 'dom') {
      const project = parts[1]!.replace(/\.json$/, '');
      const p = JSON.parse(a.toString()) as Record<string, unknown>;
      const q = JSON.parse(b.toString()) as Record<string, unknown>;
      const views = Object.keys(p).filter((k) => JSON.stringify(p[k]) !== JSON.stringify(q[k]));
      const real = views.filter((v) => !noisy(project, v));

      probe += views.length - real.length;
      if (!real.length) {
        same++;
        continue;
      }
      differ++;
      console.log(`differs: ${file}: ${real.length} views (${real.slice(0, 6).join(', ')})`);
    } else if (parts[0] === 'shots' && noisy(parts[1]!, parts[2]!.replace(/\.png$/, ''))) {
      probe++;
      same++;
    } else {
      differ++;
      console.log(`differs: ${file}`);
    }
  }
  if (probe) console.log(`${probe} views not compared: the probe read their links differently`);
  console.log(differ ? `${differ} differ, ${same} the same` : `all ${same} the same as ${was}`);
  if (differ) process.exitCode = 1;
};

await main();
