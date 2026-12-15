import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { MIGRATIONS_IN_TOOL, migrationNote, migrationsSince } from '../src/migrations.ts';

const toolWith = (...names: string[]) => {
  const tool = mkdtempSync(join(tmpdir(), 'orbito-migrations-'));
  const dir = join(tool, MIGRATIONS_IN_TOOL);
  mkdirSync(dir, { recursive: true });
  for (const n of names) writeFileSync(join(dir, n), '# guide\n');
  return tool;
};

const path = (v: string) => `.claude/skills/orbito-workspace/migrations/${v}.md`;

describe('migration guides', () => {
  it('lists the guides after the version that last updated the project, up to this Orbito, oldest first', () => {
    const tool = toolWith('0.9.90.md', '0.9.80.md', '1.0.0.md', 'README.md');

    expect(migrationsSince(tool, '0.9.70', '0.9.90')).toEqual([path('0.9.80'), path('0.9.90')]);
    expect(migrationsSince(tool, '0.9.80', '0.9.90')).toEqual([path('0.9.90')]);
    expect(migrationsSince(tool, '0.9.90', '0.9.90')).toEqual([]);
  });

  it('counts a pre-release as its version: from a beta or alpha of 0.9.71, the guide for 0.9.80 applies', () => {
    const tool = toolWith('0.9.80.md');

    expect(migrationsSince(tool, '0.9.70-beta.3', '0.9.80')).toEqual([path('0.9.80')]);
    expect(migrationsSince(tool, '0.9.71-alpha.1', '0.9.80-alpha.2')).toEqual([path('0.9.80')]);
    expect(migrationsSince(tool, '0.9.80-alpha.1', '0.9.80-alpha.2')).toEqual([]);
  });

  it('gives every guide up to this Orbito to a project with no record of its version (made before 0.9.71)', () => {
    const tool = toolWith('0.9.80.md', '0.9.90.md');

    expect(migrationsSince(tool, undefined, '0.9.80')).toEqual([path('0.9.80')]);
  });

  it('is quiet when Orbito has no guides', () => {
    expect(migrationsSince(mkdtempSync(join(tmpdir(), 'orbito-none-')), '0.9.70', '0.9.80')).toEqual([]);
  });

  it('names the files to go through, in order', () => {
    expect(migrationNote([path('0.9.80'), path('0.9.90')])).toContain(`${path('0.9.80')}, then ${path('0.9.90')}`);
  });
});

describe("Orbito's own guides", () => {
  it('ship in the orbito-workspace skill, one file per version', async () => {
    const { readdirSync } = await import('node:fs');
    const root = join(import.meta.dirname, '../../..');
    const names = readdirSync(join(root, MIGRATIONS_IN_TOOL));

    expect(names).toContain('0.9.80.md');
    for (const n of names) expect(n).toMatch(/^\d+\.\d+\.\d+\.md$/);
  });
});
