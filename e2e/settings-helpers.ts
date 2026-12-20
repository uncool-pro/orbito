// Shared by the specs that touch the modes or the settings: choosing a mode in the island's menu, and putting a project's
// two settings files back the way they were. (Not a test file: Playwright runs only *.spec.ts.)
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import type { APIRequestContext, Page } from '@playwright/test';

/** The Mode menu on the island: open it and pick one of its modes ("Product" or "Dev"). */
export const chooseMode = async (page: Page, mode: 'Product Design' | 'Dev Handoff' | 'Rapid Prototype') => {
  const menu = page.getByRole('button', { name: /^Mode/ });

  if ((await menu.getAttribute('aria-expanded')) !== 'true') await menu.click();
  await page.getByRole('menuitemradio', { name: new RegExp(`^${mode}`) }).click();
};

/**
 * A person's and a team's settings as a project starts: no personal file, no team file, no model mode of one's own. The
 * personal folder stays with its own .gitignore, which is committed.
 */
export const clearSettings = (project: string) => {
  const folder = join(project, '.orbito/local');

  if (existsSync(folder))
    for (const f of readdirSync(folder))
      if (f !== '.gitignore') rmSync(join(folder, f), { recursive: true, force: true });
  rmSync(join(project, '.orbito/settings.json'), { force: true });
  rmSync(join(project, '.orbito/settings.local.json'), { force: true });
};

/** Sets a field of the team's or the person's settings through the board's own endpoint. */
export const setSettings = async (
  request: APIRequestContext,
  scope: 'team' | 'local',
  set: Record<string, unknown>,
) => {
  const r = await request.post('/__orbito/settings', { data: { scope, set } });

  if (!r.ok()) throw new Error(`settings: ${r.status()} ${await r.text()}`);
};
