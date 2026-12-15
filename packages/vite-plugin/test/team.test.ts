import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { readTeam } from '../src/team.ts';

let root: string;

const put = (path: string, text: string) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'orbito-team-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('the team the skills map reads from the project', () => {
  it('keeps the steps that run side by side (3a, 3b) of a process, and their loop', () => {
    put(
      join(root, '.claude/skills/process-team-review/SKILL.md'),
      [
        '---',
        'name: process-team-review',
        'description: Our review.',
        'orbito-kind: process',
        '---',
        '',
        '## Steps',
        '| # | Step | Role | Skill | Output | Gate |',
        '|---|---|---|---|---|---|',
        '| 1 | Draft | writer | drafting | draft | — |',
        '| 2a | Check facts | editor | fact-check | notes | — |',
        '| 2b | Check tone | editor | tone-check | notes | **editor approves** ↺ 1 |',
        '| 3 | Publish | writer | publishing | page | — |',
        '',
      ].join('\n'),
    );

    const steps = readTeam(root)?.processes.find((p) => p.name === 'process-team-review')?.steps ?? [];

    expect(steps.map((s) => s.n)).toEqual(['1', '2a', '2b', '3']);
    expect(steps[1]).toMatchObject({ step: 'Check facts', role: 'editor', skill: 'fact-check', parallelGroup: '2' });
    expect(steps[2]).toMatchObject({ gate: 'editor approves', loopTo: '1', parallelGroup: '2' });
  });
});
