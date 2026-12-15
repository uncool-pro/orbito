// The dev server compiles a project's screens as it starts: the board loads every one of them when it opens, and a
// big project compiled on that first request took seconds to show its first card.
import { globSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { UserConfig } from 'vite';
import { describe, expect, it } from 'vitest';

import orbito from '../src/index.ts';

const demo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../demo');
type Hook = (c: UserConfig, env: { command: 'serve' | 'build'; mode: string }) => UserConfig;
const config = (command: 'serve' | 'build' = 'serve', user: UserConfig = {}) =>
  (orbito().config as Hook)({ root: demo, ...user }, { command, mode: 'development' });

describe('warming up the dev server', () => {
  it('compiles the entry, every screen, every flow and every component doc before anyone asks', () => {
    const files = config().server?.warmup?.clientFiles ?? [];
    const found = (pattern: string) => globSync(pattern, { cwd: demo }).map((f) => f.replace(/\\/g, '/'));
    const warmed = new Set(files.flatMap(found));
    const loaded = ['screens/**/*.screen.tsx', 'flows/**/*.flow.ts', 'design-system/**/*.docs.tsx'].flatMap(found);

    expect(loaded.length).toBeGreaterThan(19);
    expect(loaded.filter((f) => !warmed.has(f))).toEqual([]);
    expect(warmed.has('src/main.tsx')).toBe(true);
  });

  it('warms up only a dev server people open: not a build, not orbito export (middleware mode)', () => {
    expect(config('build').server?.warmup).toBeUndefined();
    expect(config('serve', { server: { middlewareMode: true } }).server?.warmup).toBeUndefined();
  });
});
