import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { activeFeatures, readSatellite, resolveSatellites, satelliteViews } from '../src/satellites.ts';
import type { Satellite } from '../src/satellites.ts';

const sat = (id: string, more: Partial<Satellite> = {}): Satellite => ({
  id,
  title: id,
  description: '',
  source: 'official',
  ...more,
});
const official = [sat('orbit', { always: true }), sat('research'), sat('ux-design'), sat('ui-design')];
const ids = (on: Satellite[]) => on.map((s) => s.id);

describe('readSatellite', () => {
  it('reads a manifest and keeps only what it knows', () => {
    const r = readSatellite(
      { id: 'ux-design', title: ' UX Design ', description: 'x', extra: 1 },
      'ux-design',
      'official',
    );

    expect(r.satellite).toEqual({ id: 'ux-design', title: 'UX Design', description: 'x', source: 'official' });
  });

  it('refuses an id that is not the folder name, or not a plain id', () => {
    expect(readSatellite({ id: 'other', title: 'x' }, 'ux-design', 'official').error).toMatch(/must match/);
    expect(readSatellite({ id: '../x', title: 'x' }, '../x', 'local').error).toMatch(/lowercase/);
    expect(readSatellite([], 'x', 'local').error).toMatch(/not an object/);
    expect(readSatellite({ id: 'x' }, 'x', 'local').error).toMatch(/title/);
    expect(readSatellite({ id: 'x', title: 'x', requires: 'y' }, 'x', 'local').error).toMatch(/requires/);
  });

  it('refuses a satellite made for a newer Orbito instead of installing half of it', () => {
    expect(readSatellite({ schema: 1, id: 'x', title: 'x' }, 'x', 'local').satellite?.id).toBe('x');
    expect(readSatellite({ schema: 3, id: 'x', title: 'x' }, 'x', 'local').error).toMatch(/newer Orbito/);
    expect(readSatellite({ schema: '1', id: 'x', title: 'x' }, 'x', 'local').error).toMatch(/schema/);
  });
});

describe('resolveSatellites', () => {
  it('without a choice, every satellite is on: a project from before satellites works as it did', () => {
    const r = resolveSatellites({ official, local: [sat('team-banking', { source: 'local' })] });

    expect(ids(r.on)).toEqual(['orbit', 'research', 'ui-design', 'ux-design', 'team-banking']);
    expect(r.errors).toEqual([]);
  });

  it('with a choice, the orbit and the chosen ones are on', () => {
    const r = resolveSatellites({ official, choice: { satellites: ['ux-design'] } });

    expect(ids(r.on)).toEqual(['orbit', 'ux-design']);
  });

  it('an empty choice leaves only the orbit', () => {
    expect(ids(resolveSatellites({ official, choice: { satellites: [] } }).on)).toEqual(['orbit']);
  });

  it('says when the choice names a satellite that does not exist', () => {
    const r = resolveSatellites({ official, choice: { satellites: ['ux-desing'] } });

    expect(r.errors).toEqual(['.orbito/satellites.json names ux-desing, but there is no satellite with that id']);
  });

  it('says when a satellite needs one that is off, and how to fix it', () => {
    const r = resolveSatellites({
      official: [...official, sat('research', { requires: ['ux-design'] })],
      choice: { satellites: ['research'] },
    });

    expect(r.errors).toEqual(['satellite research needs ux-design: add "ux-design" to .orbito/satellites.json']);
  });

  it("refuses a project's satellite with the id of one of Orbito's", () => {
    const r = resolveSatellites({ official, local: [sat('ux-design', { source: 'local' })] });

    expect(r.errors[0]).toMatch(/id of one of Orbito's/);
    expect(r.on.filter((s) => s.id === 'ux-design')).toEqual([official[2]]);
  });
});

describe("Orbito's own satellites", () => {
  const root = join(import.meta.dirname, '../../../satellites');
  const shipped = readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) =>
      readSatellite(JSON.parse(readFileSync(join(root, d.name, 'satellite.json'), 'utf8')), d.name, 'official'),
    )
    .map((r) => r.satellite as Satellite);

  it('add up: Product Design is one group of two, always on, and Dev and Rapid Prototyping switch on a feature each', () => {
    const r = resolveSatellites({ official: shipped, choice: { satellites: [] } });

    expect(r.errors).toEqual([]);
    expect(r.groups).toEqual([{ id: 'product-design', members: ['ux-design', 'ui-design'], on: true }]);
    expect(r.features).toEqual([]);
    expect(resolveSatellites({ official: shipped }).features).toEqual(['dev-mode', 'rapid-mode']);
    expect(shipped.find((s) => s.id === 'dev')?.always).toBeUndefined();
  });

  it('keep the orbit and Product Design on, whatever the project picks: every interface needs both roles', () => {
    expect(ids(resolveSatellites({ official: shipped, choice: { satellites: [] } }).on)).toEqual(
      expect.arrayContaining(['orbit', 'product-design', 'ux-design', 'ui-design']),
    );
  });

  it('never use the team- prefix, which COMPATIBILITY.md leaves to teams', () => {
    const names = readdirSync(root, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .flatMap((d) => [
        d.name,
        ...['skills', 'agents'].flatMap((kind) => {
          try {
            return readdirSync(join(root, d.name, kind)).map((n) => n.replace(/\.md$/, ''));
          } catch {
            return [];
          }
        }),
      ]);

    expect(names.length).toBeGreaterThan(5);
    expect(names.filter((n) => n.startsWith('team-'))).toEqual([]);
  });
});

describe('group satellites', () => {
  const pd = sat('product-design', { always: true, members: ['research', 'ux-design', 'ui-design'] });
  const withGroup = [
    sat('orbit', { always: true }),
    pd,
    sat('research'),
    sat('ux-design'),
    sat('ui-design'),
    sat('dev'),
  ];

  it('reads members and refuses bad ones', () => {
    expect(readSatellite({ id: 'g', title: 'G', members: ['a', 'b'] }, 'g', 'official').satellite?.members).toEqual([
      'a',
      'b',
    ]);
    expect(readSatellite({ id: 'g', title: 'G', members: ['g'] }, 'g', 'official').error).toMatch(/itself/);
    expect(readSatellite({ id: 'g', title: 'G', members: ['a', 'a'] }, 'g', 'official').error).toMatch(/twice/);
    expect(readSatellite({ id: 'g', title: 'G', members: ['A b'] }, 'g', 'official').error).toMatch(/members/);
    expect(readSatellite({ id: 'g', title: 'G', members: [] }, 'g', 'official').satellite?.members).toBeUndefined();
  });

  it('an always-on group keeps its members on, and reports itself on', () => {
    const r = resolveSatellites({ official: withGroup, choice: { satellites: [] } });

    expect(ids(r.on)).toEqual(['orbit', 'product-design', 'research', 'ui-design', 'ux-design']);
    expect(r.groups).toEqual([{ id: 'product-design', members: ['research', 'ux-design', 'ui-design'], on: true }]);
  });

  it('a group that is not always follows its members, and choosing it chooses them', () => {
    const g = sat('trio', { members: ['research', 'ux-design'] });
    const base = [sat('orbit', { always: true }), g, sat('research'), sat('ux-design')];

    expect(ids(resolveSatellites({ official: base, choice: { satellites: ['trio'] } }).on)).toEqual([
      'orbit',
      'research',
      'trio',
      'ux-design',
    ]);
    const half = resolveSatellites({ official: base, choice: { satellites: ['ux-design'] } });

    expect(ids(half.on)).toEqual(['orbit', 'ux-design']);
    expect(half.groups[0]?.on).toBe(false);
  });

  it('refuses a missing member, a group inside a group and a member in two groups', () => {
    const r = resolveSatellites({
      official: [
        sat('a', { members: ['ghost'] }),
        sat('b', { members: ['a', 'c'] }),
        sat('d', { members: ['c'] }),
        sat('c'),
      ],
    });

    expect(r.errors).toEqual([
      'satellite a names ghost as a member, but there is no satellite with that id',
      'satellite b names a as a member, but a is a group itself',
      'satellite c is a member of two groups, b and d',
    ]);
  });
});

describe('features', () => {
  it("are kept for Orbito's satellites and ignored, with a warning, for a team's", () => {
    const own = readSatellite({ id: 'dev', title: 'Dev', features: ['dev-mode', 'nope'] }, 'dev', 'official');

    expect(own.satellite?.features).toEqual(['dev-mode']);
    expect(own.warnings?.[0]).toMatch(/nope/);
    const team = readSatellite({ id: 'dev', title: 'Dev', features: ['dev-mode'] }, 'dev', 'local');

    expect(team.satellite?.features).toBeUndefined();
    expect(team.warnings?.[0]).toMatch(/ignored/);
    expect(readSatellite({ id: 'x', title: 'x', features: 'dev-mode' }, 'x', 'local').error).toMatch(/features/);
  });

  it('switch on only while their satellite is on', () => {
    const dev = sat('dev', { features: ['dev-mode'] });
    const base = [sat('orbit', { always: true }), dev];

    expect(resolveSatellites({ official: base, choice: { satellites: [] } }).features).toEqual([]);
    expect(resolveSatellites({ official: base, choice: { satellites: ['dev'] } }).features).toEqual(['dev-mode']);
    expect(resolveSatellites({ official: base }).features).toEqual(['dev-mode']);
  });
});

describe('personal launch', () => {
  const choice = { satellites: ['ux-design'] };

  it('adds satellites for one person and says which are on only because of the file', () => {
    const r = resolveSatellites({ official, choice, personal: { satellites: ['ui-design', 'ux-design'] } });

    expect(ids(r.on)).toEqual(['orbit', 'ui-design', 'ux-design']);
    expect(r.personal).toEqual({ on: ['ui-design'], off: [] });
  });

  it('turns off a satellite the team chose, but never an always-on one', () => {
    const r = resolveSatellites({ official, choice, personal: { off: ['ux-design', 'orbit'] } });

    expect(ids(r.on)).toEqual(['orbit']);
    expect(r.personal).toEqual({ on: [], off: ['ux-design'] });
    expect(r.warnings).toEqual(['.orbito/local/satellites.json turns off orbit, which is always on: ignored']);
  });

  it('can turn off one that is on only because the team has no file', () => {
    const r = resolveSatellites({ official, personal: { off: ['ui-design'] } });

    expect(ids(r.on)).not.toContain('ui-design');
    expect(r.personal.off).toEqual(['ui-design']);
  });

  it('a stale id in the personal file is a warning, not an error', () => {
    const r = resolveSatellites({ official, choice, personal: { satellites: ['gone'], off: ['gone2'] } });

    expect(r.errors).toEqual([]);
    expect(r.warnings).toHaveLength(2);
  });

  it('turning off what another satellite needs is an error that names the personal file', () => {
    const r = resolveSatellites({
      official: [...official, sat('research', { requires: ['ux-design'] })],
      choice: { satellites: ['ux-design', 'research'] },
      personal: { off: ['ux-design'] },
    });

    expect(r.errors[0]).toMatch(/turned off in \.orbito\/local\/satellites\.json/);
  });

  it('turns a group on or off with its members, keeping always-on members', () => {
    const g = sat('trio', { members: ['research', 'ux-design'] });
    const base = [sat('orbit', { always: true }), g, sat('research'), sat('ux-design')];

    expect(
      ids(resolveSatellites({ official: base, choice: { satellites: [] }, personal: { satellites: ['trio'] } }).on),
    ).toEqual(['orbit', 'research', 'trio', 'ux-design']);
    expect(ids(resolveSatellites({ official: base, personal: { off: ['trio'] } }).on)).toEqual(['orbit']);
  });
});

describe('scope and extensions', () => {
  it('reads scope and extends, and a local scope needs schema 2 so an older Orbito never commits it', () => {
    const base = { id: 'mine', title: 'Mine' };

    expect(readSatellite({ ...base, schema: 2, scope: 'local' }, 'mine', 'local').satellite?.scope).toBe('local');
    expect(readSatellite({ ...base, scope: 'local' }, 'mine', 'local').error).toMatch(/needs "schema": 2/);
    expect(readSatellite({ ...base, schema: 1, scope: 'team' }, 'mine', 'local').satellite?.scope).toBeUndefined();
    expect(readSatellite({ ...base, scope: 'nobody' }, 'mine', 'local').error).toMatch(/"scope" must be/);
    expect(readSatellite({ ...base, schema: 3 }, 'mine', 'local').error).toMatch(/newer Orbito/);
    expect(readSatellite({ ...base, extends: 'ux-design' }, 'mine', 'local').satellite?.extends).toBe('ux-design');
  });

  it('refuses an extension that is a group, extends itself, or is one of Orbito', () => {
    const base = { id: 'mine', title: 'Mine' };

    expect(readSatellite({ ...base, extends: 'mine' }, 'mine', 'local').error).toMatch(/itself/);
    expect(readSatellite({ ...base, extends: 'ux', members: ['a'] }, 'mine', 'local').error).toMatch(/group/);
    expect(readSatellite({ ...base, extends: 'ux' }, 'mine', 'official').error).toMatch(/only a team's/);
  });

  const parent = [sat('orbit', { always: true }), sat('ux-design')];
  const ext = sat('ux-team', { source: 'local', extends: 'ux-design' });

  it('an extension is on exactly when its parent is', () => {
    expect(ids(resolveSatellites({ official: parent, local: [ext] }).on)).toEqual(['orbit', 'ux-design', 'ux-team']);
    expect(ids(resolveSatellites({ official: parent, local: [ext], choice: { satellites: [] } }).on)).toEqual([
      'orbit',
    ]);
    expect(ids(resolveSatellites({ official: parent, local: [ext], personal: { off: ['ux-design'] } }).on)).toEqual([
      'orbit',
    ]);
  });

  it('refuses an extension of something that is missing, not official, an extension or a group', () => {
    const errors = (local: Satellite[], official = parent) => resolveSatellites({ official, local }).errors;

    expect(errors([sat('e', { source: 'local', extends: 'ghost' })])[0]).toMatch(/no satellite with that id/);
    expect(errors([sat('a', { source: 'local' }), sat('e', { source: 'local', extends: 'a' })])[0]).toMatch(
      /only Orbito's satellites can be extended/,
    );
    expect(errors([ext, sat('e2', { source: 'local', extends: 'ux-team' })])[0]).toMatch(/not one of Orbito's/);
    const group = sat('trio', { members: ['ux-design'] });

    expect(errors([sat('e', { source: 'local', extends: 'trio' })], [...parent, group])[0]).toMatch(/is a group/);
  });

  it('a local-scope satellite is on for this person only, and a personal file can still turn it off', () => {
    const mine = sat('my-notes', { source: 'local', scope: 'local' });
    const r = resolveSatellites({ official: parent, local: [mine], choice: { satellites: ['ux-design'] } });

    expect(ids(r.on)).toEqual(['orbit', 'ux-design', 'my-notes']);
    expect(r.personal.on).toEqual(['my-notes']);
    expect(ids(resolveSatellites({ official: parent, local: [mine], personal: { off: ['my-notes'] } }).on)).toEqual([
      'orbit',
      'ux-design',
    ]);
  });

  it('an extension of a satellite that is on only for this person is personal too', () => {
    const r = resolveSatellites({
      official: parent,
      local: [ext],
      choice: { satellites: [] },
      personal: { satellites: ['ux-design'] },
    });

    expect(r.personal.on).toEqual(['ux-design', 'ux-team']);
  });
});

describe("the team's own version of one of Orbito's satellites (replaces)", () => {
  const base = { id: 'team-ux', title: 'Our UX', schema: 2 };

  it('reads replaces only on a team satellite, with schema 2, never with extends, members or a local scope', () => {
    expect(readSatellite({ ...base, replaces: ['ux-design'] }, 'team-ux', 'local').satellite?.replaces).toEqual([
      'ux-design',
    ]);
    expect(readSatellite({ ...base, schema: 1, replaces: ['ux-design'] }, 'team-ux', 'local').error).toMatch(
      /needs "schema": 2/,
    );
    expect(readSatellite({ ...base, replaces: ['ux-design'] }, 'team-ux', 'official').error).toMatch(/only a team's/);
    expect(readSatellite({ ...base, replaces: [] }, 'team-ux', 'local').error).toMatch(/"replaces" must be/);
    expect(readSatellite({ ...base, replaces: ['team-ux'] }, 'team-ux', 'local').error).toMatch(/itself/);
    expect(readSatellite({ ...base, replaces: ['ux-design'], extends: 'ux-design' }, 'team-ux', 'local').error).toMatch(
      /not both/,
    );
    expect(readSatellite({ ...base, replaces: ['ux-design'], members: ['a'] }, 'team-ux', 'local').error).toMatch(
      /group/,
    );
    expect(readSatellite({ ...base, replaces: ['ux-design'], scope: 'local' }, 'team-ux', 'local').error).toMatch(
      /cannot be local/,
    );
  });

  const trio = [
    sat('orbit', { always: true }),
    sat('product-design', { always: true, members: ['research', 'ux-design', 'ui-design'] }),
    sat('research', { always: true }),
    sat('ux-design', { always: true }),
    sat('ui-design', { always: true }),
    sat('dev', { features: ['dev-mode'] }),
  ];
  const mine = sat('team-ux', { source: 'local', replaces: ['ux-design'] });

  it("takes the place of Orbito's satellite while the team has it on: the role stays, the group stays on", () => {
    const r = resolveSatellites({ official: trio, local: [mine] });

    expect(r.replaced).toEqual({ 'ux-design': 'team-ux' });
    expect(ids(r.on)).not.toContain('ux-design');
    expect(ids(r.on)).toContain('team-ux');
    expect(r.groups.find((g) => g.id === 'product-design')?.on).toBe(true);
    // Orbito's is not "turned off for you": it is not installed at all
    expect(r.personal.off).toEqual([]);
    expect(r.errors).toEqual([]);
  });

  it("brings Orbito's back by itself when the team turns its own version off", () => {
    const r = resolveSatellites({ official: trio, local: [mine], choice: { satellites: [] } });

    expect(r.replaced).toEqual({});
    expect(ids(r.on)).toContain('ux-design');
    expect(ids(r.on)).not.toContain('team-ux');
  });

  it("is the team's choice: on only for one person it is ignored, and one person cannot turn it off", () => {
    const only = resolveSatellites({
      official: trio,
      local: [mine],
      choice: { satellites: [] },
      personal: { satellites: ['team-ux'] },
    });

    expect(only.replaced).toEqual({});
    expect(ids(only.on)).toContain('ux-design');
    expect(only.warnings.join()).toMatch(/on only for you/);
    const off = resolveSatellites({ official: trio, local: [mine], personal: { off: ['team-ux'] } });

    expect(off.replaced).toEqual({ 'ux-design': 'team-ux' });
    expect(off.warnings.join()).toMatch(/the team chooses which version/);
  });

  it('keeps the interface features and satisfies what needs the replaced satellite', () => {
    const devs = sat('team-dev', { source: 'local', replaces: ['dev'] });
    const needs = sat('team-qa', { source: 'local', requires: ['dev'] });
    const r = resolveSatellites({ official: trio, local: [devs, needs] });

    expect(r.features).toEqual(['dev-mode']);
    expect(r.errors).toEqual([]);
    const views = satelliteViews({ resolved: r, contents: {} });

    expect(views.find((v) => v.id === 'dev')?.replacedBy).toBe('team-dev');
    expect(views.find((v) => v.id === 'team-dev')?.replaces).toEqual(['dev']);
    expect(activeFeatures(views)).toEqual(['dev-mode']);
  });

  it('has one answer about the interface features, from the resolution and from the views', () => {
    const devs = sat('team-dev', { source: 'local', replaces: ['dev'] });
    const cases = [
      { local: [devs] },
      { choice: { satellites: [] } },
      { choice: { satellites: [] }, personal: { satellites: ['dev'] } },
      { personal: { off: ['dev'] } },
    ];

    for (const input of cases) {
      const r = resolveSatellites({ official: trio, ...input });

      expect(activeFeatures(satelliteViews({ resolved: r, contents: {} }))).toEqual(r.features);
    }
  });

  it("refuses to replace the orbit, a group, a team's satellite, something missing, or one satellite twice", () => {
    const errors = (local: Satellite[]) => resolveSatellites({ official: trio, local }).errors.join(' | ');

    expect(errors([sat('x', { source: 'local', replaces: ['orbit'] })])).toMatch(/Orbito itself/);
    expect(errors([sat('x', { source: 'local', replaces: ['product-design'] })])).toMatch(/is a group/);
    expect(errors([sat('a', { source: 'local' }), sat('x', { source: 'local', replaces: ['a'] })])).toMatch(
      /not one of Orbito's/,
    );
    expect(errors([sat('x', { source: 'local', replaces: ['ghost'] })])).toMatch(/no satellite with that id/);
    expect(errors([mine, sat('x', { source: 'local', replaces: ['ux-design'] })])).toMatch(
      /replaced by two satellites/,
    );
  });

  it('turns off an extension of the replaced satellite and says where its part belongs', () => {
    const ext = sat('ux-extra', { source: 'local', extends: 'ux-design' });
    const r = resolveSatellites({ official: trio, local: [mine, ext] });

    expect(ids(r.on)).not.toContain('ux-extra');
    expect(r.warnings.join()).toMatch(/put what it adds into team-ux/);
  });
});

describe('satelliteViews', () => {
  const pd = sat('product-design', { always: true, members: ['research', 'ux-design'] });
  const dev = sat('dev', { features: ['dev-mode'] });
  const ext = sat('ux-team', { source: 'local', extends: 'ux-design' });
  const all = [
    sat('orbit', { always: true }),
    pd,
    sat('research', { always: true }),
    sat('ux-design', { always: true }),
    dev,
  ];
  const contents = {
    orbit: { skills: ['orbito', 'process-redesign', 'process-new-product'], agents: ['design-auditor'] },
    research: { skills: ['user-stories'], agents: ['researcher'] },
    'ux-design': { skills: ['wireframes', 'user-flows'], agents: ['ux-designer'] },
    'ux-team': { skills: ['our-ia'], agents: [] },
    dev: { skills: ['dev-handoff'], agents: [] },
  };

  it('describes each satellite, sums a group, and marks what is on its way', () => {
    const resolved = resolveSatellites({
      official: all,
      choice: { satellites: [] },
      personal: { satellites: ['dev'] },
    });
    const installed = new Set(['orbit', 'product-design', 'research', 'ux-design']);
    const views = satelliteViews({ resolved, installed, contents });
    const by = Object.fromEntries(views.map((v) => [v.id, v]));

    expect(by['product-design']).toMatchObject({
      on: true,
      always: true,
      state: 'on',
      origin: 'official',
      scope: 'team',
      members: ['research', 'ux-design'],
      counts: { roles: 2, skills: 3, processes: 0 },
    });
    expect(by.orbit?.counts).toEqual({ roles: 1, skills: 1, processes: 2 });
    expect(by.research).toMatchObject({ group: 'product-design' });
    expect(by.dev).toMatchObject({
      on: true,
      personal: 'on',
      scope: 'local',
      state: 'on-its-way',
      features: ['dev-mode'],
    });
    expect(activeFeatures(views)).toEqual(['dev-mode']);
  });

  it('without an install list nothing is on its way, and an off satellite is off', () => {
    const resolved = resolveSatellites({ official: all, choice: { satellites: [] } });
    const views = satelliteViews({ resolved, installed: null, contents });

    expect(views.find((v) => v.id === 'dev')).toMatchObject({ on: false, state: 'off' });
    expect(activeFeatures(views)).toEqual([]);
  });

  it("shows an extension inside its parent, tagged as the team's, and tells customised items", () => {
    const resolved = resolveSatellites({ official: all, local: [ext] });
    const views = satelliteViews({
      resolved,
      contents,
      stateOf: (_kind, name) => (name === 'wireframes' ? { state: 'customised', rules: true } : {}),
    });
    const ux = views.find((v) => v.id === 'ux-design');
    const extView = views.find((v) => v.id === 'ux-team');

    expect(ux?.extensions).toEqual(['ux-team']);
    expect(ux?.skills.map((i) => i.name)).toEqual(['wireframes', 'user-flows', 'our-ia']);
    expect(ux?.skills[0]).toMatchObject({ origin: 'official', scope: 'team', state: 'customised', rules: true });
    expect(ux?.skills[1]).toMatchObject({ state: 'official' });
    expect(ux?.skills[2]).toEqual({ name: 'our-ia', origin: 'team', scope: 'team', from: 'ux-team' });
    expect(extView).toMatchObject({ extends: 'ux-design', origin: 'team', source: 'local', features: [] });
  });
});

describe('the requirements satellite, which Orbito retired', () => {
  const base = [
    sat('orbit', { always: true }),
    sat('product-design', { always: true, members: ['ux-design', 'ui-design'] }),
    sat('ux-design', { always: true }),
    sat('ui-design', { always: true }),
  ];
  const team = (more: Partial<Satellite>) => sat('team-ba', { source: 'local', ...more });
  const run = (local: Satellite[], extra: Partial<Parameters<typeof resolveSatellites>[0]> = {}) =>
    resolveSatellites({ official: base, local, ...extra });

  it('is only a warning when the team or the person still names it', () => {
    const r = run([], {
      choice: { satellites: ['requirements', 'team-x'] },
      personal: { satellites: ['requirements'], off: ['requirements'] },
    });

    expect(r.errors).toEqual(['.orbito/satellites.json names team-x, but there is no satellite with that id']);
    expect(r.warnings.filter((w) => /requirements is not one of Orbito's satellites any more/.test(w))).toHaveLength(3);
    expect(ids(r.on)).toEqual(['orbit', 'product-design', 'ui-design', 'ux-design']);
  });

  it('keeps the id to itself: a team satellite cannot take it', () => {
    expect(run([team({ id: 'requirements' })]).errors.join()).toMatch(/id of a satellite Orbito retired/);
  });

  it('lets a team satellite that extends it extend UX Design instead, and says so', () => {
    const r = run([team({ extends: 'requirements' })]);

    expect(r.errors).toEqual([]);
    expect(r.warnings.join()).toMatch(/satellite team-ba extends requirements.*it extends ux-design now/);
    expect(r.all.find((s) => s.id === 'team-ba')?.extends).toBe('ux-design');
    expect(ids(r.on)).toContain('team-ba');
    // off with its parent, like any extension
    expect(ids(run([team({ extends: 'requirements' })], { personal: { off: ['ux-design'] } }).on)).toContain('team-ba');
  });

  it('lets a team satellite that replaced it stay as an ordinary satellite, replacing nothing', () => {
    const r = run([
      team({ replaces: ['requirements'] }),
      team({ id: 'team-two', replaces: ['requirements', 'ui-design'] }),
    ]);

    expect(r.errors).toEqual([]);
    expect(r.replaced).toEqual({ 'ui-design': 'team-two' });
    expect(r.all.find((s) => s.id === 'team-ba')?.replaces).toBeUndefined();
    expect(r.all.find((s) => s.id === 'team-two')?.replaces).toEqual(['ui-design']);
    expect(r.warnings.join()).toMatch(/nothing is replaced and it stays an ordinary satellite/);
    expect(ids(r.on)).toContain('team-ba');
  });

  it('counts a need for it as met by UX Design, and drops it from a team group', () => {
    const r = run([
      team({ requires: ['requirements'] }),
      team({ id: 'team-grp', members: ['requirements', 'team-ba'] }),
    ]);

    expect(r.errors).toEqual([]);
    expect(r.all.find((s) => s.id === 'team-ba')?.requires).toEqual(['ux-design']);
    expect(r.groups.find((g) => g.id === 'team-grp')?.members).toEqual(['team-ba']);
  });
});
