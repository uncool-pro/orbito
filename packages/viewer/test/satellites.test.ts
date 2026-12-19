import { describe, expect, it } from 'vitest';

import { buildTeam } from '@uncool-pro/orbito-core';
import type { SatelliteItem, SatelliteView, Team } from '@uncool-pro/orbito-core';

import {
  countsLine,
  graphicSatellites,
  hueOf,
  itemTags,
  listRows,
  orbitStats,
  processesOf,
  profileOf,
  progressOf,
} from '../src/satellites/model';

const item = (name: string, extra: Partial<SatelliteItem> = {}): SatelliteItem => ({
  name,
  origin: 'official',
  scope: 'team',
  state: 'official',
  ...extra,
});

const view = (id: string, extra: Partial<SatelliteView> = {}): SatelliteView => {
  const skills = extra.skills ?? [];
  const agents = extra.agents ?? [];

  return {
    id,
    title: id,
    description: '',
    source: 'official',
    origin: 'official',
    scope: 'team',
    always: false,
    features: [],
    on: true,
    state: 'on',
    skills,
    agents,
    counts: {
      roles: agents.length,
      skills: skills.filter((s) => !s.name.startsWith('process-')).length,
      processes: skills.filter((s) => s.name.startsWith('process-')).length,
    },
    ...extra,
  };
};

const ba = item('researcher');
const ux = item('ux-designer');
const stories = item('user-stories');
const flows = item('user-flows');
const run = item('process-new-product');

const all: SatelliteView[] = [
  view('orbit', { always: true, skills: [run, item('orbito')], agents: [item('design-auditor')] }),
  view('research', { always: true, group: 'product-design', agents: [ba], skills: [stories] }),
  view('ux-design', { always: true, group: 'product-design', agents: [ux], skills: [flows, item('wireframes')] }),
  view('product-design', {
    always: true,
    members: ['research', 'ux-design'],
    agents: [ba, ux],
    skills: [stories, flows, item('wireframes')],
  }),
  view('qa', {
    origin: 'team',
    source: 'local',
    on: false,
    state: 'off',
    agents: [item('qa-tester', { origin: 'team' })],
    skills: [item('test-cases', { origin: 'team' })],
  }),
  view('dev', { skills: [item('dev-handoff')] }),
  view('ux-extra', {
    origin: 'team',
    source: 'local',
    extends: 'ux-design',
    skills: [item('ux-extra', { origin: 'team', from: 'ux-extra' })],
  }),
];

describe('orbitStats', () => {
  it('counts a group once and leaves out its moons, the extensions and the orbit itself', () => {
    const stats = orbitStats(all);

    // product design and dev are on; the qa satellite is off
    expect(stats.satellites).toBe(2);
  });

  it('adds up roles, skills and processes of what is on, the orbit included', () => {
    expect(orbitStats(all)).toEqual({ satellites: 2, roles: 3, skills: 5, processes: 1 });
  });

  it('counts nothing for a satellite that is off', () => {
    const on = all.map((s) => (s.id === 'qa' ? { ...s, on: true } : s));

    expect(orbitStats(on)).toEqual({ satellites: 3, roles: 4, skills: 6, processes: 1 });
  });
});

describe('listRows', () => {
  it('lists groups first, then the others, without the orbit, the moons and the extensions', () => {
    expect(listRows(all).map((s) => s.id)).toEqual(['product-design', 'qa', 'dev']);
  });
});

describe('graphicSatellites', () => {
  it('draws the satellites that are on, a group with its moons', () => {
    expect(graphicSatellites(all)).toEqual([
      { id: 'product-design', title: 'product-design', hue: 'cyan', moons: 2 },
      { id: 'dev', title: 'dev', hue: 'blue', moons: 0 },
    ]);
  });

  it('marks a satellite that is on but not installed yet as on its way', () => {
    const waiting = all.map((s) => (s.id === 'dev' ? { ...s, state: 'on-its-way' as const } : s));
    expect(graphicSatellites(waiting).find((s) => s.id === 'dev')).toMatchObject({ way: true });
    expect(graphicSatellites(all).find((s) => s.id === 'dev')).not.toHaveProperty('way');
  });
});

describe('hueOf', () => {
  const sat = (id: string, more: Partial<SatelliteView> = {}) => ({ id, origin: 'team' as const, ...more });

  it("gives Orbito's own satellites their fixed hues", () => {
    expect(hueOf(sat('product-design'))).toBe('cyan');
    expect(hueOf(sat('rapid-prototyping'))).toBe('red');
    expect(hueOf(sat('dev'))).toBe('blue');
    expect(hueOf(sat('research'))).toBe('lavender');
  });

  it("gives a team's satellite a team hue from its id: always the same one, never one of Orbito's own", () => {
    const hues = ['qa-checks', 'team-legal', 'brand', 'analytics', 'a', 'zz-top'].map((id) => hueOf(sat(id)));
    for (const h of hues) expect(['orange', 'amber', 'rose', 'sky', 'green']).toContain(h);
    expect(hueOf(sat('qa-checks'))).toBe(hueOf(sat('qa-checks')));
    expect(new Set(hues).size).toBeGreaterThan(1);
  });

  it('colours a moon and an extension like the satellite they belong to', () => {
    expect(hueOf(sat('ux-design', { group: 'product-design' }))).toBe('cyan');
    expect(hueOf(sat('dev-extras', { extends: 'dev' }))).toBe('blue');
  });

  it('keeps the satellite being looked at even when it is off, marked off', () => {
    expect(graphicSatellites(all, 'qa').find((s) => s.id === 'qa')).toMatchObject({ off: true });
  });
});

describe('countsLine', () => {
  const say = { roles: (n: number) => `${n}r`, skills: (n: number) => `${n}s`, processes: (n: number) => `${n}p` };

  it('leaves out what is zero', () => {
    expect(countsLine({ roles: 3, skills: 13, processes: 0 }, say)).toBe('3r · 13s');
    expect(countsLine({ roles: 0, skills: 1, processes: 1 }, say)).toBe('1s · 1p');
    expect(countsLine({ roles: 0, skills: 0, processes: 0 }, say)).toBe('');
  });
});

describe('itemTags', () => {
  it("calls Orbito's own item official, and your team's rules once the team has any", () => {
    expect(itemTags(item('a')).map((t) => t.tag)).toEqual(['official']);
    expect(itemTags(item('a', { rules: true })).map((t) => t.tag)).toEqual(['rules']);
    expect(itemTags(item('a', { state: 'customised' })).map((t) => t.tag)).toEqual(['rules']);
  });

  it('says when a newer version waits', () => {
    expect(itemTags(item('a', { state: 'update-available' })).map((t) => t.tag)).toEqual(['update']);
    expect(itemTags(item('a', { state: 'update-available', rules: true })).map((t) => t.tag)).toEqual([
      'rules',
      'update',
    ]);
  });

  it("marks the team's own items, with the extension they come from, and the local ones", () => {
    expect(itemTags(item('a', { origin: 'team', state: undefined, from: 'x' }))).toEqual([{ tag: 'team', from: 'x' }]);
    expect(itemTags(item('a', { origin: 'team', state: undefined, scope: 'local' })).map((t) => t.tag)).toEqual([
      'team',
      'local',
    ]);
  });
});

const team = {
  lead: { skills: [] },
  processes: [
    {
      name: 'process-new-product',
      description: 'Builds a new product.',
      steps: [
        { n: '1', step: 'Stories', role: 'researcher', skill: 'user-stories', output: '', gate: '' },
        { n: '2', step: 'Audit', role: 'design-auditor', skill: 'ux-audit', output: '', gate: '' },
        { n: '3', step: 'Flows', role: 'orbito', skill: 'user-flows', output: '', gate: '' },
      ],
    },
    {
      name: 'process-other',
      description: 'Another.',
      steps: [{ n: '1', step: 'Audit', role: 'design-auditor', skill: 'ux-audit', output: '', gate: '' }],
    },
  ],
  agents: [
    {
      name: 'researcher',
      description: 'Checks stories. Use when asked.',
      model: 'opus',
      effort: 'medium',
      skills: ['user-stories'],
    },
    { name: 'ux-designer', description: 'Designs flows.', skills: ['user-flows'] },
  ],
  skills: [
    { name: 'user-stories', description: 'Epics and stories. Use when needed.' },
    { name: 'user-flows', description: 'Flows of the product.' },
  ],
} as Team;

describe('profileOf', () => {
  it('is null for a satellite that does not exist', () => {
    expect(profileOf('nope', all, team)).toBeNull();
  });

  it('gives a group one section per moon, with the roles and the skills they own', () => {
    const profile = profileOf('product-design', all, team);

    expect(profile?.group).toBe(true);
    expect(profile?.sections.map((s) => s.id)).toEqual(['research', 'ux-design']);
    const [req, uxs] = profile?.sections ?? [];

    expect(req?.roles[0]).toMatchObject({ description: 'Checks stories.', model: 'opus', effort: 'medium' });
    expect(req?.roles[0]?.skills.map((s) => s.item.name)).toEqual(['user-stories']);
    expect(req?.roles[0]?.skills[0]?.purpose).toBe('Epics and stories.');
    // a skill no role owns stays in the section
    expect(uxs?.roles[0]?.skills.map((s) => s.item.name)).toEqual(['user-flows']);
    expect(uxs?.skills.map((s) => s.item.name)).toEqual(['wireframes']);
  });

  it('gives a plain satellite one section, and keeps processes out of the skills', () => {
    const profile = profileOf('orbit', all, team);

    expect(profile?.group).toBe(false);
    expect(profile?.sections).toHaveLength(1);
    expect(profile?.sections[0]?.skills.map((s) => s.item.name)).toEqual(['orbito']);
  });
});

describe('processesOf', () => {
  it('lists the steps where a role or a skill of the satellite works', () => {
    const p = processesOf(all.find((s) => s.id === 'product-design') as SatelliteView, team.processes);

    expect(p).toHaveLength(1);
    expect(p[0]?.name).toBe('process-new-product');
    // the audit step belongs to someone else
    expect(p[0]?.steps.map((s) => s.n)).toEqual(['1', '3']);
  });

  it('takes all the steps of a process the satellite brings itself', () => {
    const p = processesOf(all.find((s) => s.id === 'orbit') as SatelliteView, team.processes);

    expect(p.find((x) => x.name === 'process-new-product')?.steps).toHaveLength(3);
    // and the steps its role (the design auditor) works in the other one
    expect(p.find((x) => x.name === 'process-other')?.steps).toHaveLength(1);
  });

  it('leaves out a process the satellite has no part in', () => {
    expect(processesOf(all.find((s) => s.id === 'dev') as SatelliteView, team.processes)).toEqual([]);
  });
});

describe('progressOf', () => {
  const step = (n: string) => ({
    n,
    step: `Step ${n}`,
    role: 'ux-designer',
    skill: 'wireframes',
    output: '',
    gate: '',
  });
  const p = { name: 'process-rapid-prototype', description: '', steps: ['1', '2', '3'].map(step) };
  const state = (name: string) =>
    `# Process\n\n## Process progress\nProcess: ${name}\n- 1: done — approved by Anna, 2026-12-01\n- 2: current\n`;

  it('gives each step its status on the process the project follows', () => {
    expect(progressOf(p, state('process-rapid-prototype'))).toEqual({ 1: 'done', 2: 'current', 3: 'todo' });
  });

  it('shows nothing on another process, without a progress section, or without the file', () => {
    expect(progressOf(p, state('process-new-product'))).toBeNull();
    expect(progressOf(p, '# Process\n\nNothing chosen yet.\n')).toBeNull();
    expect(progressOf(p, null)).toBeNull();
  });

  it('shows the progress of steps that run side by side, read from the Steps table (3a, 3b)', () => {
    const body = [
      '## Steps',
      '| # | Step | Role | Skill | Output | Gate |',
      '|---|---|---|---|---|---|',
      '| 1 | Draft | writer | drafting | draft | — |',
      '| 2a | Facts | editor | fact-check | notes | — |',
      '| 2b | Tone | editor | tone-check | notes | — |',
      '| 3 | Publish | writer | publishing | page | — |',
    ].join('\n');
    const [process] = buildTeam([{ name: 'process-x', description: 'x.', kind: 'process', body }], []).processes;
    const state = '## Process progress\nProcess: process-x\n- 1: done\n- 2a: done\n- 2b: current\n';

    expect(progressOf(process!, state)).toEqual({ 1: 'done', '2a': 'done', '2b': 'current', 3: 'todo' });
  });
});
