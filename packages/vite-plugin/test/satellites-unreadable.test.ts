// An item whose files cannot be read (a broken link inside a skill folder) is a problem on the board, never a failed load.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installTeam } from '@uncool-pro/orbito-cli/install';

// the walk of a skill folder throws for the folder that is "broken", as a dangling link inside it would
vi.mock('@uncool-pro/orbito-cli/manifest', async (original) => {
  const real = await original<typeof import('@uncool-pro/orbito-cli/manifest')>();

  return {
    ...real,
    fingerprint: (path: string) => {
      if (path.includes('broken-skill') && path.includes('project')) throw new Error('ENOENT: dangling link');

      return real.fingerprint(path);
    },
  };
});

const { readSatelliteViews } = await import('../src/satellites.ts');

let base: string;
let tool: string;
let root: string;
const put = (path: string, text: string) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'orbito-sat-broken-'));
  tool = join(base, 'orbito');
  root = join(base, 'project');
  put(join(tool, 'package.json'), '{ "version": "1.0.0" }');
  put(join(tool, 'satellites/orbit/satellite.json'), JSON.stringify({ id: 'orbit', title: 'orbit', always: true }));
  put(join(tool, 'satellites/orbit/models.json'), '{}');
  put(join(tool, 'satellites/orbit/skills/broken-skill/SKILL.md'), 'skill');
  put(join(tool, 'satellites/orbit/skills/fine-skill/SKILL.md'), 'skill');
  put(join(root, 'package.json'), '{}');
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe('a skill folder that cannot be read', () => {
  it('becomes a problem on the board and the rest of the satellites still load', () => {
    installTeam({ root, tool });
    const { satellites, problems } = readSatelliteViews(root, tool);

    expect(satellites.map((s) => s.id)).toContain('orbit');
    expect(problems).toEqual([
      expect.objectContaining({
        level: 'warning',
        file: '.claude/skills/broken-skill',
        message: expect.stringContaining('cannot be read'),
      }),
    ]);
  });
});
