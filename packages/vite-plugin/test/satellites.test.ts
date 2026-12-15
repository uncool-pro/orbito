import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { installTeam } from '@uncool-pro/orbito-cli/install';

import { readSatelliteViews } from '../src/satellites.ts';

let base: string;
let tool: string;
let root: string;

const put = (path: string, text: string) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};
const satellite = (dir: string, id: string, extra: Record<string, unknown> = {}) =>
  put(join(dir, 'satellites', id, 'satellite.json'), JSON.stringify({ id, title: id, ...extra }));
const views = () => Object.fromEntries(readSatelliteViews(root, tool).satellites.map((s) => [s.id, s]));

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'orbito-sat-'));
  tool = join(base, 'orbito');
  root = join(base, 'project');
  put(join(tool, 'package.json'), '{ "version": "1.0.0" }');
  satellite(tool, 'orbit', { always: true });
  put(join(tool, 'satellites/orbit/models.json'), '{}');
  put(join(tool, 'satellites/orbit/skills/process-redesign/SKILL.md'), 'process');
  satellite(tool, 'ux-design', { always: true });
  put(join(tool, 'satellites/ux-design/skills/wireframes/SKILL.md'), 'wireframes v1');
  put(join(tool, 'satellites/ux-design/agents/ux-designer.md'), 'ux');
  satellite(tool, 'product-design', { always: true, members: ['ux-design'] });
  satellite(tool, 'dev', { features: ['dev-mode'] });
  put(join(tool, 'satellites/dev/skills/dev-handoff/SKILL.md'), 'handoff');
  put(join(root, 'package.json'), '{}');
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe('the satellites of the virtual project', () => {
  it('lists every satellite with its origin, scope, state and counts, a group as one with its moons', () => {
    installTeam({ root, tool });
    put(join(root, '.orbito/satellites.json'), '{ "satellites": [] }');
    installTeam({ root, tool });
    const v = views();

    expect(v['product-design']).toMatchObject({
      on: true,
      always: true,
      origin: 'official',
      scope: 'team',
      state: 'on',
      members: ['ux-design'],
      counts: { roles: 1, skills: 1, processes: 0 },
    });
    expect(v['ux-design']).toMatchObject({ group: 'product-design' });
    expect(v.orbit?.counts).toEqual({ roles: 0, skills: 0, processes: 1 });
    expect(v.dev).toMatchObject({
      on: false,
      state: 'off',
      features: ['dev-mode'],
      counts: { roles: 0, skills: 1, processes: 0 },
    });
  });

  it('marks a satellite chosen but not installed yet as on its way, and a personal one as local', () => {
    installTeam({ root, tool });
    put(join(root, '.orbito/satellites.json'), '{ "satellites": [] }');
    installTeam({ root, tool });
    put(join(root, '.orbito/satellites.local.json'), '{ "satellites": ["dev"] }');

    expect(views().dev).toMatchObject({ on: true, personal: 'on', scope: 'local', state: 'on-its-way' });
    installTeam({ root, tool });
    expect(views().dev).toMatchObject({ on: true, state: 'on' });
  });

  it("tells a skill the team changed, one with the team's rules, and one with a newer version from Orbito", () => {
    installTeam({ root, tool });
    put(join(root, '.claude/skills/wireframes/SKILL.md'), 'our wireframes');
    put(join(root, '.claude/skills/wireframes/LOCAL.md'), 'our rules');
    expect(views()['ux-design']?.skills[0]).toMatchObject({ name: 'wireframes', state: 'customised', rules: true });
    put(join(root, '.claude/skills/wireframes/SKILL.md'), 'wireframes v1');
    put(join(tool, 'satellites/ux-design/skills/wireframes/SKILL.md'), 'wireframes v2');
    expect(views()['ux-design']?.skills[0]).toMatchObject({ state: 'update-available' });
  });

  it("does not take a checkout with Windows line endings for the team's change", () => {
    put(join(tool, 'satellites/ux-design/skills/wireframes/SKILL.md'), 'wireframes v1\nline two\n');
    installTeam({ root, tool });
    put(join(root, '.claude/skills/wireframes/SKILL.md'), 'wireframes v1\r\nline two\r\n');
    expect(views()['ux-design']?.skills[0]).toMatchObject({ name: 'wireframes', state: 'official' });
  });

  it("shows an extension inside its parent as the team's, and reports problems instead of throwing", () => {
    satellite(root, 'ux-team', { extends: 'ux-design' });
    put(join(root, 'satellites/ux-team/skills/our-ia/SKILL.md'), 'ours');
    installTeam({ root, tool });
    const ux = views()['ux-design'];

    expect(ux?.skills.map((s) => [s.name, s.origin, s.from])).toEqual([
      ['wireframes', 'official', undefined],
      ['our-ia', 'team', 'ux-team'],
    ]);
    put(join(root, '.orbito/satellites.json'), '{ nope');
    expect(readSatelliteViews(root, tool).problems[0]).toMatchObject({
      level: 'error',
      file: '.orbito/satellites.json',
    });
  });
});
