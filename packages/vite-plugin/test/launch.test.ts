import { EventEmitter } from 'node:events';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { installTeam } from '@uncool-pro/orbito-cli/install';

import { devEndpoints } from '../src/endpoints.ts';
import { launchSatellite } from '../src/launch.ts';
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
const personalFile = () => join(root, '.orbito/local/satellites.json');
const oldFile = () => join(root, '.orbito/satellites.local.json');
const personal = () => JSON.parse(readFileSync(personalFile(), 'utf8'));
const views = () => Object.fromEntries(readSatelliteViews(root, tool).satellites.map((s) => [s.id, s]));
const launch = (id: unknown, on: unknown) => launchSatellite(root, tool, { id, on });
const refused = (id: unknown, on: unknown) => {
  try {
    launch(id, on);
  } catch (e) {
    return e as Error & { code: number };
  }
  throw new Error('was not refused');
};

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'orbito-launch-'));
  tool = join(base, 'orbito');
  root = join(base, 'project');
  put(join(tool, 'package.json'), '{ "version": "1.0.0" }');
  satellite(tool, 'orbit', { always: true });
  put(join(tool, 'satellites/orbit/models.json'), '{}');
  satellite(tool, 'ux-design', { always: true });
  satellite(tool, 'ui-design');
  satellite(tool, 'product-design', { always: true, members: ['ux-design', 'ui-design'] });
  satellite(tool, 'dev', { features: ['dev-mode'] });
  put(join(tool, 'satellites/dev/skills/dev-handoff/SKILL.md'), 'handoff');
  satellite(tool, 'research');
  put(join(tool, 'satellites/research/skills/interviews/SKILL.md'), 'interviews');
  satellite(tool, 'growth', { members: ['research', 'dev'] });
  put(join(root, 'package.json'), '{}');
  put(join(root, '.orbito/satellites.json'), '{ "satellites": ["research"] }');
  installTeam({ root, tool });
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe('the personal launch from the board', () => {
  it('turns a satellite on for this person only: the file is written, the satellite is on its way until the update', () => {
    const r = launch('dev', true);

    expect(r).toMatchObject({ id: 'dev', on: true, state: 'on-its-way', personal: { satellites: ['dev'], off: [] } });
    expect(personal()).toEqual({ satellites: ['dev'], off: [] });
    expect(views().dev).toMatchObject({ on: true, personal: 'on', scope: 'local', state: 'on-its-way' });
    expect(readFileSync(join(root, '.orbito/satellites.json'), 'utf8')).toBe('{ "satellites": ["research"] }');
    // the update installs it and it stands as on
    installTeam({ root, tool });
    expect(views().dev?.state).toBe('on');
    expect(existsSync(join(root, '.claude/skills/dev-handoff/SKILL.md'))).toBe(true);
  });

  it('keeps the fields of the file it does not know, and the file with them', () => {
    put(personalFile(), JSON.stringify({ name: 'Ala', satellites: [], off: [] }));
    launch('dev', true);
    expect(personal()).toEqual({ name: 'Ala', satellites: ['dev'], off: [] });
    launch('dev', false);
    expect(personal()).toEqual({ name: 'Ala', satellites: [], off: [] });
  });

  it('removes the file when the last choice is undone', () => {
    launch('dev', true);
    launch('dev', false);
    expect(existsSync(personalFile())).toBe(false);
    expect(views().dev).toMatchObject({ on: false, state: 'off' });
  });

  it("turns off a team's satellite for this person: the files stay, nothing on its way, and back on is immediate", () => {
    const r = launch('research', false);

    expect(r).toMatchObject({ on: false, state: 'off', personal: { satellites: [], off: ['research'] } });
    expect(personal()).toEqual({ satellites: [], off: ['research'] });
    expect(existsSync(join(root, '.claude/skills/interviews/SKILL.md'))).toBe(true);
    installTeam({ root, tool });
    expect(existsSync(join(root, '.claude/skills/interviews/SKILL.md'))).toBe(true);
    expect(launch('research', true)).toMatchObject({ on: true, state: 'on' });
    expect(existsSync(personalFile())).toBe(false);
  });

  it('keeps the file sorted, without duplicates, and an entry never in both lists', () => {
    put(personalFile(), JSON.stringify({ satellites: ['zeta', 'dev'], off: ['research'] }));
    launch('dev', true);
    launch('research', false);
    launch('research', false);
    expect(personal()).toEqual({ satellites: ['dev', 'zeta'], off: ['research'] });
    launch('research', true);
    expect(personal()).toEqual({ satellites: ['dev', 'zeta'], off: [] });
  });

  it("turning on a group follows its members' rule: all of them, their own off entries cleared", () => {
    launch('research', false);
    const r = launch('growth', true);

    expect(r).toMatchObject({ on: true, state: 'on-its-way' });
    expect(views().growth).toMatchObject({ on: true });
    expect(views().research).toMatchObject({ on: true });
    expect(views().dev).toMatchObject({ on: true });
    expect(personal().off).toEqual([]);
    // and off again takes the members with it
    launch('growth', false);
    expect(views().growth?.on).toBe(false);
    expect(views().dev?.on).toBe(false);
  });

  it('refuses the always-on ones and their members, with a message', () => {
    for (const id of ['orbit', 'ux-design', 'ui-design', 'product-design']) {
      const e = refused(id, false);

      expect(e.code).toBe(403);
      expect(e.message).toMatch(/always on/);
    }
    expect(refused('ui-design', false).message).toMatch(/part of product-design/);
    expect(existsSync(personalFile())).toBe(false);
  });

  it('refuses an unknown or ill-formed id, and a request that is not true or false', () => {
    expect(refused('nope', true).code).toBe(404);
    expect(refused('../x', true).code).toBe(400);
    expect(refused('Dev', true).code).toBe(400);
    expect(refused(5, true).code).toBe(400);
    expect(refused('dev', 'yes').code).toBe(400);
    expect(existsSync(personalFile())).toBe(false);
  });

  it('refuses a change that would break what another satellite needs', () => {
    satellite(root, 'needs-dev', { requires: ['dev'] });
    put(join(root, '.orbito/satellites.json'), '{ "satellites": ["research", "needs-dev", "dev"] }');
    expect(refused('dev', false)).toMatchObject({ code: 409 });
    expect(refused('dev', false).message).toMatch(/needs-dev needs dev/);
    expect(existsSync(personalFile())).toBe(false);
  });

  it('asks to turn on first what a satellite needs, without sending the person to the team file', () => {
    satellite(root, 'needs-dev', { requires: ['dev'] });
    put(join(root, '.orbito/satellites.json'), '{ "satellites": ["research"] }');
    const error = refused('needs-dev', true);
    expect(error.code).toBe(409);
    expect(error.message).toMatch(/needs dev: turn it on first/);
    expect(error.message).not.toMatch(/satellites\.json/);
    expect(existsSync(personalFile())).toBe(false);
  });

  it('does not follow an extension on its own: it is on when its parent is', () => {
    satellite(root, 'dev-team', { extends: 'dev' });
    expect(refused('dev-team', true).code).toBe(409);
  });

  it('never writes the personal file through a link, a broken one too, and reads nothing through it', () => {
    const outside = join(base, 'outside');

    mkdirSync(outside);
    rmSync(join(root, '.orbito'), { recursive: true, force: true });
    // a junction on Windows (no special rights needed), a symbolic link elsewhere
    symlinkSync(outside, join(root, '.orbito'), 'junction');
    expect(refused('dev', true).code).toBe(403);
    expect(readdirSync(outside)).toEqual([]);

    rmSync(join(root, '.orbito'), { recursive: true, force: true });
    symlinkSync(join(base, 'not-there'), join(root, '.orbito'), 'junction');
    expect(refused('dev', true).code).toBe(403);
    expect(existsSync(join(base, 'not-there'))).toBe(false);
    rmSync(join(root, '.orbito'), { recursive: true, force: true });
  });

  it('never overwrites a personal file it cannot read', () => {
    put(personalFile(), '{ nope');
    expect(refused('dev', true).code).toBe(409);
    expect(readFileSync(personalFile(), 'utf8')).toBe('{ nope');
  });

  it('in a project not updated yet, starts from the old file and writes only the new one', () => {
    put(oldFile(), '{ "satellites": ["research"], "theme": "dark" }');
    expect(views().research?.on).toBe(true);

    launch('dev', true);
    expect(personal()).toEqual({ theme: 'dark', satellites: ['dev', 'research'], off: [] });
    expect(readFileSync(oldFile(), 'utf8')).toBe('{ "satellites": ["research"], "theme": "dark" }');
  });

  it('writes the new file even when the change leaves it saying nothing, so the old one no longer counts', () => {
    put(join(root, '.orbito/satellites.json'), '{ "satellites": [] }');
    put(oldFile(), '{ "satellites": ["research"] }');
    expect(views().research?.on).toBe(true);
    launch('research', false);
    expect(personal()).toEqual({ satellites: [], off: [] });
    expect(views().research?.on).toBe(false);
  });
});

describe('the endpoint', () => {
  const call = (
    { method = 'POST', headers = {}, body }: { method?: string; headers?: Record<string, string>; body?: string } = {},
    withTool = true,
  ) =>
    new Promise<{ code: number; text: string }>((done) => {
      const req = Object.assign(new EventEmitter(), {
        url: '/__orbito/satellites',
        method,
        headers: { host: 'localhost:5190', ...headers },
      });
      const res = {
        statusCode: 0,
        setHeader: () => undefined,
        end: (text: string) => done({ code: res.statusCode, text }),
      };

      devEndpoints(root, withTool ? tool : undefined)(req, res, () => done({ code: 0, text: 'passed' }));
      req.emit('data', body ?? '');
      req.emit('end');
    });

  it('switches one satellite and answers with how it stands', async () => {
    const r = await call({ body: JSON.stringify({ id: 'dev', on: true }) });

    expect(r.code).toBe(200);
    expect(JSON.parse(r.text)).toMatchObject({ ok: true, id: 'dev', on: true, state: 'on-its-way' });
    expect(personal()).toEqual({ satellites: ['dev'], off: [] });
  });

  it('answers the refusals with their codes and writes nothing', async () => {
    expect((await call({ body: JSON.stringify({ id: 'orbit', on: false }) })).code).toBe(403);
    expect((await call({ body: JSON.stringify({ id: 'nope', on: true }) })).code).toBe(404);
    expect((await call({ body: JSON.stringify({ id: 'dev' }) })).code).toBe(400);
    expect((await call({ body: 'not json' })).code).toBe(400);
    expect((await call({ method: 'GET' })).code).toBe(405);
    expect((await call({ body: '{}' }, false)).code).toBe(501);
    expect(existsSync(personalFile())).toBe(false);
  });

  it('turns away other sites before it reads anything', async () => {
    const body = JSON.stringify({ id: 'dev', on: true });

    expect((await call({ body, headers: { origin: 'https://evil.example' } })).code).toBe(403);
    expect((await call({ body, headers: { 'sec-fetch-site': 'cross-site' } })).code).toBe(403);
    expect(existsSync(personalFile())).toBe(false);
  });

  it('writes only the personal file', async () => {
    const team = readFileSync(join(root, '.orbito/satellites.json'), 'utf8');
    const managed = readFileSync(join(root, '.orbito/managed.json'), 'utf8');

    await call({ body: JSON.stringify({ id: 'research', on: false }) });
    expect(readFileSync(join(root, '.orbito/satellites.json'), 'utf8')).toBe(team);
    expect(readFileSync(join(root, '.orbito/managed.json'), 'utf8')).toBe(managed);
  });
});
