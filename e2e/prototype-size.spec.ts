// In the prototype a screen is as wide as the size that is picked, as on the board. A screen whose root has no width of
// its own (a page embedded in an <iframe> at `width: 100%`) used to be a narrow column: the frame took its width from
// its content, so `100%` came to the iframe's default 300 px at every size, Desktop included.
import { rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const DEMO = resolve(dirname(fileURLToPath(import.meta.url)), '../demo');
const FILE = join(DEMO, 'screens/e2e-embedded-page.screen.tsx');

// no PageScreen, no DeviceScreen, no width: only a page embedded at the full width of whatever holds it
const SCREEN = `import { defineScreen } from '@uncool-pro/orbito-core';

export const meta = defineScreen({
  code: 'E2E-01',
  title: 'Embedded page',
  viewports: ['desktop', 'tablet-web', 'mobile-web'],
});

export default function EmbeddedPage() {
  return <iframe title="Embedded page" style={{ width: '100%', height: 400, border: 0 }} srcDoc="<p>embedded</p>" />;
}
`;

/** The width the frame has, before any zoom. */
const frameWidth = (page: Page) =>
  page.locator('.pd-stage__frame[data-pd-content]').evaluate((el) => (el as HTMLElement).offsetWidth);

test.describe('the size of a screen in the prototype', () => {
  test.beforeEach(() => writeFileSync(FILE, SCREEN));
  test.afterEach(() => rmSync(FILE, { force: true }));

  test('a screen without a width of its own is as wide as the size says, at every size', async ({ page }) => {
    await page.goto('/#/s/e2e-embedded-page');
    await expect(page.locator('.pd-stage__frame[data-pd-content]')).toBeVisible();
    await expect.poll(() => frameWidth(page)).toBe(1440);

    await page.getByRole('group', { name: /size/i }).getByRole('button', { name: 'Tablet' }).click();
    await expect.poll(() => frameWidth(page)).toBe(820);

    await page.getByRole('group', { name: /size/i }).getByRole('button', { name: 'Mobile' }).click();
    await expect.poll(() => frameWidth(page)).toBe(390);
  });

  test('a screen that has its own width keeps it', async ({ page }) => {
    await page.goto('/#/s/admin-dashboard');
    await expect(page.locator('.pd-stage__frame[data-pd-content]')).toBeVisible();
    await expect.poll(() => frameWidth(page)).toBe(1440);

    await page.goto('/#/s/plant-list');
    await expect(page.locator('.pd-stage__frame[data-pd-content]')).toBeVisible();
    // the phone it was drawn for
    await expect.poll(() => frameWidth(page)).toBe(390);
  });
});
