// ALPHA ONLY (see ALPHA-ONLY.md): the measuring page `#/perf` plays its route and gives numbers only.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from '@playwright/test';

const DEMO = resolve(dirname(fileURLToPath(import.meta.url)), '../demo');

const filesIn = (dir: string, end: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? filesIn(join(dir, e.name), end) : e.name.endsWith(end) ? [join(dir, e.name)] : [],
  );

/** What names the demo's content: screen ids, codes and titles, page and flow keys and names. */
const demoContent = () => {
  const words = new Set<string>();

  for (const file of filesIn(join(DEMO, 'screens'), '.screen.tsx')) {
    words.add(file.replace(/^.*[\\/]/, '').replace(/\.screen\.tsx$/, ''));
    const text = readFileSync(file, 'utf8');

    for (const m of text.matchAll(/\b(?:title|code): '([^']+)'/g)) words.add(m[1]!);
  }
  for (const file of filesIn(join(DEMO, 'flows'), '.flow.ts'))
    for (const m of readFileSync(file, 'utf8').matchAll(/\b(?:key|name): '([^']+)'/g)) words.add(m[1]!);

  return [...words];
};

/** Every string value in a JSON value (keys left out: they are the result's own field names). */
const stringsOf = (v: unknown): string[] =>
  typeof v === 'string'
    ? [v]
    : Array.isArray(v)
      ? v.flatMap(stringsOf)
      : v && typeof v === 'object'
        ? Object.values(v).flatMap(stringsOf)
        : [];

test('the measuring page plays its route and copies numbers that name nothing of the project', async ({
  page,
  context,
}) => {
  test.setTimeout(240_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/#/perf');
  const panel = page.locator('.pd-perf');
  const start = panel.getByRole('button', { name: 'Start measuring' });

  await expect(start).toBeEnabled({ timeout: 30_000 });
  await start.click();
  await expect(panel.getByRole('status')).toContainText('Phase');
  const copy = panel.getByRole('button', { name: 'Copy result' });

  await expect(copy).toBeVisible({ timeout: 200_000 });
  // the card: one row per phase
  await expect(panel.locator('.pd-perf__table tbody tr')).toHaveText([
    /^Fit page/,
    /^Fast zoom in/,
    /^Fast zoom out/,
    /^Jumps/,
    /^Pan at 50%/,
    /^Pan at fit/,
    /^Slow zoom in/,
  ]);
  await copy.click();
  await expect(panel.getByRole('button', { name: 'Copied' })).toBeVisible();
  const result = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));

  expect(Object.keys(result)).toEqual(['v', 'env', 'project', 'screens', 'phases', 'totalMs']);
  expect(result.v).toBe(1);
  expect(result.phases).toHaveLength(7);
  for (const p of result.phases) expect(p.frames).toBeGreaterThan(1);
  expect(result.project.screensOnPage).toBeGreaterThan(0);
  expect(result.screens.sampled).toBeGreaterThan(0);

  // nothing of the content: no id, code, title or name of the demo in any value, nor in the card
  const words = demoContent();
  const values = stringsOf(result);
  const card = (await panel.textContent()) ?? '';
  const hit = (text: string) =>
    words.filter((w) => new RegExp(`(^|[^\\w-])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\w-])`).test(text));

  expect(words.length).toBeGreaterThan(20);
  expect(values.flatMap(hit)).toEqual([]);
  // the card's text runs its cells together: any occurrence counts
  expect(words.filter((w) => card.includes(w))).toEqual([]);
});
