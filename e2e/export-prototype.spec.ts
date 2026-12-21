// The prototype exported as a zip (`orbito export --prototype`, the top bar's Export): static files that work from any
// host, from a subfolder and from the disk, with real clicks through the demo's links. And the button downloads one.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { unzip } from '../packages/cli/test/unzip.ts';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
};

/** The unzipped prototype, served as any static host would, from a subfolder. */
const serve = (dir: string, base: string) =>
  new Promise<Server>((done) => {
    const server = createServer((req, res) => {
      const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
      const file = normalize(join(dir, path.slice(base.length)));

      if (!path.startsWith(base) || (file !== dir && !file.startsWith(dir + sep))) return void res.writeHead(404).end();
      try {
        const target = statSync(file).isDirectory() ? join(file, 'index.html') : file;

        res.writeHead(200, { 'Content-Type': TYPES[extname(target)] ?? 'application/octet-stream' });
        res.end(readFileSync(target));
      } catch {
        res.writeHead(404).end();
      }
    }).listen(0, '127.0.0.1', () => done(server));
  });

/** The phone screen the prototype shows, by a text on it. */
const shows = (page: Page, text: string | RegExp) => expect(page.locator('.app__screen').getByText(text).first());

test.describe('the exported prototype', () => {
  let dir: string;
  let server: Server;
  let url: string;

  test.beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'orbito-e2e-prototype-'));
    // the command line, as a person runs it
    execFileSync(
      process.execPath,
      [
        join(REPO, 'packages/cli/src/bin.ts'),
        'export',
        '--prototype',
        '--version',
        'latest',
        '--root',
        join(REPO, 'demo'),
        '--out',
        join(dir, 'leafy.zip'),
      ],
      { stdio: 'pipe' },
    );
    for (const e of unzip(readFileSync(join(dir, 'leafy.zip')))) {
      mkdirSync(dirname(join(dir, 'site', e.name)), { recursive: true });
      writeFileSync(join(dir, 'site', e.name), e.data);
    }
  });
  test.beforeAll(async () => {
    server = await serve(join(dir, 'site'), '/shared/leafy/');
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/shared/leafy/`;
  });
  test.afterAll(() => {
    server?.close();
    rmSync(dir, { recursive: true, force: true });
  });

  test('opens on the first screen, follows two links and comes back, from a subfolder', async ({ page }) => {
    const errors: string[] = [];

    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url);
    // the first screen of the first flow of the first page: the week's schedule, at the address of screen 1
    await expect(page).toHaveURL(/#\/1$/);
    await shows(page, 'This week').toBeVisible();
    await page.getByText('Water Monstera').first().click();
    // Latest: the detail of the change waiting for approval, in the place of the approved one
    await shows(page, 'Mark as watered').toBeVisible();
    await expect(page).toHaveURL(/#\/\d+$/);
    const detail = page.url();

    await page.getByRole('button', { name: 'Mark as watered' }).click();
    await shows(page, 'Back to my plants').toBeVisible();
    // the browser's back, as on any site
    await page.goBack();
    await expect(page).toHaveURL(detail);
    await shows(page, 'Mark as watered').toBeVisible();
    // the screen's own back leads to its parent (meta.back): the list of plants
    await page.getByRole('button', { name: 'Back' }).first().click();
    await shows(page, 'My plants').toBeVisible();
    // addresses are numbers: no screen id in them
    expect(page.url()).not.toMatch(/plant|schedule|#\/s\//);
    expect(errors).toEqual([]);
  });

  test('a phone screen stands in the middle of a wide window at its own size, and fills a narrow one', async ({
    page,
  }) => {
    await page.goto(url);
    const frame = page.locator('.app__screen');

    await shows(page, 'This week').toBeVisible();
    const wide = (await frame.boundingBox())!;

    expect(Math.round(wide.width)).toBe(390);
    expect(Math.abs(wide.x + wide.width / 2 - 720)).toBeLessThan(2);
    await page.setViewportSize({ width: 375, height: 700 });
    await expect.poll(async () => (await frame.boundingBox())!.width).toBe(375);
    expect((await frame.boundingBox())!.height).toBe(700);
  });

  test('opens from the disk too, without a server', async ({ page }) => {
    await page.goto(pathToFileURL(join(dir, 'site', 'index.html')).href);
    await shows(page, 'This week').toBeVisible();
    await page.getByText('Water Monstera').first().click();
    await shows(page, 'Mark as watered').toBeVisible();
  });
});

test.describe('the Export menu', () => {
  test('sits right of the search, offers Latest and Approved, Esc closes it', async ({ page }) => {
    await page.goto('/#/board/plants');
    const button = page.getByRole('button', { name: 'Export prototype' });
    // the word, not only the icon: people looked for Export and did not see it
    await expect(button).toHaveText('Export');
    const box = await button.boundingBox();
    const search = await page.locator('.pd-search').boundingBox();

    expect(box!.x).toBeGreaterThanOrEqual(search!.x + search!.width);
    await button.click();
    const menu = page.getByRole('menu', { name: 'Export prototype' });

    await expect(menu.getByRole('menuitem')).toHaveText([/^Latest/, /^Approved/]);
    // the view the board shows has the focus
    await expect(menu.getByRole('menuitem', { name: /On the board/ })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(button).toBeFocused();
  });

  test('downloads the prototype of the view picked, as a zip', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/#/board/plants');
    const button = page.getByRole('button', { name: 'Export prototype' });

    await button.click();
    const view = 'approved';
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 90_000 }),
      page.getByRole('menuitem', { name: /^Approved/ }).click(),
    ]);

    expect(download.suggestedFilename()).toBe(`leafy-plant-care-prototype-${view}.zip`);
    const names = unzip(readFileSync((await download.path())!)).map((e) => e.name);

    expect(names).toContain('index.html');
    expect(names.some((n) => /^assets\/app-.*\.js$/.test(n))).toBe(true);
    expect(names.filter((n) => /\.map$|comments|\.orbito|requirements/.test(n))).toEqual([]);
    await expect(button).toBeEnabled();
  });
});
