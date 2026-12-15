import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { installTeam } from '@uncool-pro/orbito-cli/install';
import { kindOf, parseFrontmatter } from '@uncool-pro/orbito-core';

import { readSatelliteViews } from '../src/satellites.ts';

// The demo shows people what a team's own satellite looks like on the board, so it has to stay valid as Orbito grows:
// a name Orbito takes later, or a field it reads differently, must fail here before it reaches anyone's board.
const tool = fileURLToPath(new URL('../../../', import.meta.url));
const demo = join(tool, 'demo');
const own = join(demo, 'satellites');

describe("the demo's team satellites", () => {
  it("are read without a problem and shown as the team's, on for everyone", () => {
    const { satellites, problems } = readSatelliteViews(demo, tool);
    const team = satellites.filter((s) => s.origin === 'team');

    expect(problems).toEqual([]);
    expect(team.map((s) => s.id)).toEqual(readdirSync(own).sort());
    for (const s of team) {
      expect(s, s.id).toMatchObject({ on: true, scope: 'team', features: [] });
      expect(s.skills.length + s.agents.length, s.id).toBeGreaterThan(0);
    }
  });

  it('have skills and agents whose front matter names them and says when to use them', () => {
    for (const id of readdirSync(own)) {
      const skills = join(own, id, 'skills');
      const agents = join(own, id, 'agents');

      for (const name of existsSync(skills) ? readdirSync(skills) : []) {
        const { data } = parseFrontmatter(readFileSync(join(skills, name, 'SKILL.md'), 'utf8'));

        expect(data.name, name).toBe(name);
        expect(data.description, name).toMatch(/Use when/);
        expect(data['orbito-kind'], name).toBe(kindOf({ name }));
      }
      for (const file of existsSync(agents) ? readdirSync(agents) : []) {
        const { data } = parseFrontmatter(readFileSync(join(agents, file), 'utf8'));

        expect(data.name, file).toBe(file.replace(/\.md$/, ''));
        expect(data.description, file).toMatch(/Use for/);
      }
    }
  });

  it("install with Orbito's own, with no name taken twice", () => {
    const root = mkdtempSync(join(tmpdir(), 'orbito-demo-sat-'));

    try {
      writeFileSync(join(root, 'package.json'), '{}');
      cpSync(own, join(root, 'satellites'), { recursive: true });
      const r = installTeam({ root, tool });

      expect(r.conflicts).toEqual([]);
      expect(r.warnings).toEqual([]);
      expect(r.satellites).toEqual(expect.arrayContaining(readdirSync(own)));
      expect(existsSync(join(root, '.claude/skills/leafy-care-tips/SKILL.md'))).toBe(true);
      expect(existsSync(join(root, '.claude/agents/leafy-content-writer.md'))).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
