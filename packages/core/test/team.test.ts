import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { buildTeam, kindOf, listOf, parseFrontmatter, parseSteps, purposeOf, SKILL_KINDS } from '../src';

describe('team', () => {
  it('reads front matter, YAML lists and the body', () => {
    const { data, body } = parseFrontmatter(
      '---\nname: ux-designer\ndescription: Designs flows. Use for flows.\nmodel: opus\nskills:\n  - user-flows\n  - wireframes\n---\n\nUse `user-flows`.\n',
    );

    expect(data).toEqual({
      name: 'ux-designer',
      description: 'Designs flows. Use for flows.',
      model: 'opus',
      skills: 'user-flows, wireframes',
    });
    expect(listOf(data.skills)).toEqual(['user-flows', 'wireframes']);
    expect(body.trim()).toBe('Use `user-flows`.');
  });

  it('keeps the purpose of a description without its triggers', () => {
    expect(purposeOf('Writes stories with criteria. Use when stories are missing.')).toBe(
      'Writes stories with criteria.',
    );
    expect(purposeOf('No trigger list')).toBe('No trigger list.');
  });

  it('takes a skill name with characters that mean something in a pattern', () => {
    const skills = ['c++', 'a(b', 'user-flows'].map((name) => ({ name, description: '' }));
    const team = buildTeam(skills, [{ name: 'dev', description: 'Works only through the c++ skill.', body: '' }]);

    expect(team.agents[0]!.skills).toEqual(['c++']);
  });

  it('reads the steps of a process', () => {
    const steps = parseSteps(
      '# P\n\n## Steps\n| # | Step | Role | Skill | Output | Gate |\n|---|---|---|---|---|---|\n| 1 | Paths | ux-designer | user-flows | `flows/` | **person approves** |\n| 2 | Look | ui-designer | look-and-feel | variants | — |\n\n## Notes\n| 9 | not a step |',
    );

    expect(steps).toEqual([
      { n: '1', step: 'Paths', role: 'ux-designer', skill: 'user-flows', output: 'flows/', gate: 'person approves' },
      { n: '2', step: 'Look', role: 'ui-designer', skill: 'look-and-feel', output: 'variants', gate: '' },
    ]);
  });

  it('keeps the steps that run side by side (3a, 3b) and the loop of a gate', () => {
    const table = [
      '## Steps',
      '| # | Step | Role | Skill | Output | Gate |',
      '|---|---|---|---|---|---|',
      '| 1 | Paths | ux-designer | user-flows | flows | — |',
      '| 2a | Look | ui-designer | look-and-feel | variants | **person picks** |',
      '| 2b | Copy | ux-writer | microcopy | texts | — |',
      '| 3 | Check | ux-designer | review | notes | audit clean ↺ 1 |',
    ].join('\n');
    const steps = parseSteps(table);

    expect(steps.map((s) => s.n)).toEqual(['1', '2a', '2b', '3']);
    expect(steps[1]).toEqual({
      n: '2a',
      step: 'Look',
      role: 'ui-designer',
      skill: 'look-and-feel',
      output: 'variants',
      gate: 'person picks',
      parallelGroup: '2',
    });
    expect(steps[3]).toMatchObject({ n: '3', gate: 'audit clean', loopTo: '1' });
    expect(steps[0]).not.toHaveProperty('parallelGroup');
  });

  it('shows the sub-steps of a process in the team the skills map is built from', () => {
    const team = buildTeam(
      [
        {
          name: 'process-x',
          description: 'x.',
          kind: 'process',
          body: '## Steps\n| # | Step | Role | Skill | Output | Gate |\n|---|---|---|---|---|---|\n| 1 | A | r | s | o | — |\n| 2a | B | r | s | o | — |\n| 2b | C | r | s | o | — |\n',
        },
      ],
      [],
    );

    expect(team.processes[0]?.steps.map((s) => s.n)).toEqual(['1', '2a', '2b']);
  });

  it('gives agents their own skills list, falls back to the names in their text, and keeps processes apart', () => {
    const skills = [
      'orbito',
      'orbito-workspace',
      'user-flows',
      'wireframes',
      'design-system',
      'sales-copy',
      'synthetic-usability',
      'process-new-product',
    ].map((name) => ({
      name,
      description: `${name}.`,
      body:
        name === 'process-new-product'
          ? '## Steps\n| # | Step | Role | Skill | Output | Gate |\n|---|---|---|---|---|---|\n| 1 | Paths | ux-designer | user-flows | flows | — |\n'
          : '',
    }));
    const team = buildTeam(skills, [
      {
        name: 'ux-designer',
        description: 'UX.',
        model: 'opus',
        skills: ['user-flows', 'wireframes', 'orbito-workspace'],
        body: 'Also mentions `design-system`.',
      },
      {
        name: 'prototyper',
        description: 'Builds.',
        model: 'sonnet',
        body: 'Use `wireframes`, `design-system`; run `npm run check:ds`.',
      },
      {
        name: 'persona',
        description: 'One persona. Use only through the synthetic-usability skill.',
        model: 'haiku',
        body: 'Stay in role.',
      },
    ]);

    expect(team.agents.map((a) => [a.name, a.skills])).toEqual([
      ['persona', ['synthetic-usability']],
      ['prototyper', ['wireframes', 'design-system']],
      ['ux-designer', ['user-flows', 'wireframes']],
    ]);
    expect(team.lead.skills).toEqual(['orbito', 'orbito-workspace', 'sales-copy']);
    expect(team.processes).toEqual([
      {
        name: 'process-new-product',
        description: 'process-new-product.',
        steps: [{ n: '1', step: 'Paths', role: 'ux-designer', skill: 'user-flows', output: 'flows', gate: '' }],
      },
    ]);
  });

  it("keeps the project's own skills and agents apart from Orbito's team", () => {
    const team = buildTeam(
      [
        { name: 'orbito', description: 'orbito.' },
        { name: 'wireframes', description: 'wireframes.' },
        { name: 'team-brand-rules', description: 'our brand.', own: true },
      ],
      [
        { name: 'ux-designer', description: 'ux.', skills: ['wireframes'], body: '' },
        { name: 'team-reviewer', description: 'ours.', skills: ['team-brand-rules'], body: '', own: true },
      ],
    );

    expect(team.lead.skills).toEqual(['orbito']);
    expect(team.agents.map((a) => a.name)).toEqual(['ux-designer']);
    expect(team.own).toEqual({
      skills: ['team-brand-rules'],
      agents: [expect.objectContaining({ name: 'team-reviewer', skills: ['team-brand-rules'] })],
    });
  });

  it("shows a team's own process with Orbito's, marked as its own, and still hides its other skills", () => {
    const team = buildTeam(
      [
        { name: 'orbito', description: 'orbito.' },
        { name: 'process-new-product', description: 'Orbito.', kind: 'process' },
        {
          name: 'team-release-review',
          description: 'Our review before a release.',
          kind: 'process',
          own: true,
          body: '## Steps\n| # | Step | Role | Skill | Output | Gate |\n|---|---|---|---|---|---|\n| 1 | Check | team-reviewer | team-brand-rules | notes | **we decide** |\n',
        },
        { name: 'team-brand-rules', description: 'our brand.', own: true },
      ],
      [],
    );

    expect(team.processes.map((p) => [p.name, p.own])).toEqual([
      ['process-new-product', undefined],
      ['team-release-review', true],
    ]);
    expect(team.processes[1]!.steps).toEqual([
      { n: '1', step: 'Check', role: 'team-reviewer', skill: 'team-brand-rules', output: 'notes', gate: 'we decide' },
    ]);
    expect(team.lead.skills).toEqual(['orbito']);
    expect(team.own?.skills).toEqual(['team-brand-rules', 'team-release-review']);
  });

  it('reads orbito-kind first: a skill says itself whether it is the lead, a process or a competence', () => {
    // names that would be taken the other way by the old rules
    const team = buildTeam(
      [
        { name: 'house-rules', description: 'x.', kind: 'lead' },
        { name: 'our-way', description: 'x.', kind: 'process' },
        { name: 'orbito', description: 'x.', kind: 'competence' },
        { name: 'process-odd', description: 'x.', kind: 'competence' },
      ],
      [{ name: 'dev', description: 'x.', skills: ['orbito', 'process-odd', 'house-rules'], body: '' }],
    );

    expect(team.lead.skills).toEqual(['house-rules']);
    expect(team.processes.map((p) => p.name)).toEqual(['our-way']);
    expect(team.agents[0]!.skills).toEqual(['orbito', 'process-odd']);
  });

  it('works as before for a skill without the key, or with one it does not know', () => {
    expect(kindOf({ name: 'orbito-workspace' })).toBe('lead');
    expect(kindOf({ name: 'process-redesign' })).toBe('process');
    expect(kindOf({ name: 'wireframes' })).toBe('competence');
    expect(kindOf({ name: 'wireframes', kind: 'banana' })).toBe('competence');
    expect(kindOf({ name: 'process-redesign', kind: ' Competence ' })).toBe('competence');
    expect(kindOf({ name: 'orbito', kind: '' })).toBe('lead');
  });

  it('gives every skill Orbito ships an orbito-kind that agrees with the old rules, so nothing moves', () => {
    const satellites = fileURLToPath(new URL('../../../satellites/', import.meta.url));
    const seen: string[] = [];

    for (const id of readdirSync(satellites, { withFileTypes: true }).filter((d) => d.isDirectory())) {
      const skills = join(satellites, id.name, 'skills');

      if (!existsSync(skills)) continue;

      for (const name of readdirSync(skills, { withFileTypes: true }).filter((d) => d.isDirectory())) {
        const { data } = parseFrontmatter(readFileSync(join(skills, name.name, 'SKILL.md'), 'utf8'));

        expect(SKILL_KINDS, name.name).toContain(data['orbito-kind']);
        expect(data['orbito-kind'], name.name).toBe(kindOf({ name: data.name || name.name }));
        seen.push(name.name);
      }
    }
    expect(seen.length).toBeGreaterThan(20);
  });
});
