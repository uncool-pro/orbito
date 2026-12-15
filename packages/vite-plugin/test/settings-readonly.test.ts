import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// a project in Docker whose compose.yaml is older than this Orbito (the settings files not mounted writable): read-only
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>();
  const readOnly = () =>
    Object.assign(new Error("EROFS: read-only file system, open '/project/.orbito/local/x'"), { code: 'EROFS' });

  return {
    ...fs,
    writeFileSync: (file: string, ...rest: unknown[]) => {
      if (/settings|models/.test(String(file))) throw readOnly();

      return (fs.writeFileSync as (...a: unknown[]) => void)(file, ...rest);
    },
  };
});

const { saveSettings } = await import('../src/settings.ts');

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'orbito-readonly-'));
  mkdirSync(join(root, '.orbito'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('saving settings where the file is read-only (an older Docker setup)', () => {
  it('answers 409 with a plain message that names no container path', () => {
    for (const [scope, set] of [
      ['team', { workStatus: true }],
      ['local', { name: 'Ola' }],
      ['models', { models: 'high' }],
    ] as const) {
      let error: (Error & { code?: number }) | undefined;

      try {
        saveSettings(root, { scope, set });
      } catch (e) {
        error = e as Error & { code?: number };
      }
      expect(error?.code).toBe(409);
      expect(error?.message).toBe(
        'This file is read-only here. In Docker, run the update (docker compose run --rm admin update) and start the board again; see DOCKER.md',
      );
      expect(error?.message).not.toMatch(/\/project|EROFS/);
    }
  });
});
