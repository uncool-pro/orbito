import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  authorOf,
  currentSettings,
  initSettings,
  modeNow,
  saveLocal,
  saveModelMode,
  saveTeam,
  withSatellitesTeam,
} from '../src/settings';
import type { Settings } from '../src/settings';

const reply = (body: unknown, ok = true) =>
  Promise.resolve({ ok, status: ok ? 200 : 400, json: () => Promise.resolve(body) });

afterEach(() => vi.unstubAllGlobals());

describe('the name and role comments are signed with', () => {
  it('come from the personal settings, never from git or the browser storage', () => {
    expect(
      authorOf({
        team: { handoverStages: false, workStatus: false, reviewStages: false },
        local: {},
        models: {},
        gitName: 'Git Ola',
        ready: true,
      }),
    ).toEqual({
      name: '',
    });
    expect(
      authorOf({
        team: { handoverStages: false, workStatus: false, reviewStages: false },
        local: { name: 'Ola', role: 'ui' },
        models: {},
        ready: true,
      }),
    ).toEqual({ name: 'Ola', role: 'ui' });
  });
});

describe('saving settings from the board', () => {
  it('sends the person-only change to the local scope and keeps what the server answers', async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) =>
      init?.method === 'POST'
        ? reply({ team: {}, local: { name: 'Ola', role: 'ux' }, gitName: 'Git Ola' })
        : reply({ team: {}, local: {}, gitName: 'Git Ola' }),
    );

    vi.stubGlobal('fetch', fetchMock);
    initSettings({ team: { workStatus: true } }, true);
    await saveLocal({ name: 'Ola', role: 'ux' });
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');

    expect(JSON.parse(post![1]!.body as string)).toEqual({ scope: 'local', set: { name: 'Ola', role: 'ux' } });
  });

  it('sends a team switch to the team scope', async () => {
    const fetchMock = vi.fn(() => reply({ team: { handoverStages: true }, local: {} }));

    vi.stubGlobal('fetch', fetchMock);
    initSettings({}, false);
    await saveTeam({ handoverStages: true });
    expect(JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({
      scope: 'team',
      set: { handoverStages: true },
    });
  });

  it('gives the reason when the server refuses, and the setting jumps back', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => reply({ error: 'role must be one of: dev, ux, ui, pm' }, false)),
    );
    initSettings({}, false);
    await expect(saveLocal({ role: 'ui' })).rejects.toThrow(/role must be one of/);
    expect(currentSettings().local).toEqual({});
  });
});

describe("this person's model mode", () => {
  const base: Settings = {
    team: { handoverStages: false, workStatus: false, reviewStages: false },
    local: {},
    models: {},
    ready: true,
  };

  it('is saved to the models scope, at once on the board, and kept as the server answers', async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) =>
      init?.method === 'POST'
        ? reply({ team: {}, local: {}, models: { personal: 'high' } })
        : reply({ team: {}, local: {}, models: {} }),
    );

    vi.stubGlobal('fetch', fetchMock);
    initSettings({}, true);
    await vi.waitFor(() => expect(currentSettings().ready).toBe(true));
    const saving = saveModelMode('high');

    // before the server has answered, the board already shows it
    expect(currentSettings().models.personal).toBe('high');
    await saving;
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');

    expect(JSON.parse(post![1]!.body as string)).toEqual({ scope: 'models', set: { models: 'high' } });
    expect(currentSettings().models).toEqual({ personal: 'high' });
  });

  it('jumps back, with the reason, when the file cannot be written', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) =>
        init?.method === 'POST'
          ? reply({ error: 'This file is read-only here. In Docker, add the settings lines to compose.yaml' }, false)
          : reply({ team: {}, local: {}, models: { personal: 'optimal' } }),
      ),
    );
    initSettings({}, true);
    await vi.waitFor(() => expect(currentSettings().models.personal).toBe('optimal'));
    await expect(saveModelMode('high')).rejects.toThrow(/read-only here/);
    expect(currentSettings().models.personal).toBe('optimal');
  });

  it('keeps the team the server sent for the mode in use when a later answer has none', async () => {
    const info = { lead: { skills: [] }, processes: [], agents: [], skills: [], models: 'high' };

    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) =>
        init?.method === 'POST'
          ? reply({ team: {}, local: {}, models: { personal: 'high' } })
          : reply({ team: {}, local: {}, models: {}, teamInfo: info }),
      ),
    );
    initSettings({}, true);
    await vi.waitFor(() => expect(currentSettings().teamInfo).toEqual(info));
    await saveModelMode('high');
    expect(currentSettings().teamInfo).toEqual(info);
  });

  it('is the mode in use in the order the command line uses: environment, this person, the team, optimal', () => {
    initSettings({}, true);
    const now = (s: Partial<Settings>) => modeNow({ ...base, ...s }, null);

    expect(now({})).toEqual({ mode: 'optimal', source: 'default' });
    expect(now({ team: { ...base.team, models: 'high' } })).toEqual({ mode: 'high', source: 'team' });
    expect(now({ team: { ...base.team, models: 'high' }, models: { personal: 'optimal' } })).toEqual({
      mode: 'optimal',
      source: 'local',
    });
    expect(now({ models: { personal: 'optimal', env: 'high' } })).toEqual({ mode: 'high', source: 'env' });
  });

  it('is the mode the project was loaded with until the files are read, and in a build', () => {
    const loaded = { models: 'high', modelsSource: 'team' } as never;

    initSettings({}, false);
    expect(modeNow({ ...base, models: { personal: 'optimal' } }, loaded)).toEqual({ mode: 'high', source: 'team' });
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => undefined)),
    );
    initSettings({}, true);
    expect(modeNow({ ...base, ready: false }, loaded)).toEqual({ mode: 'high', source: 'team' });
    expect(modeNow(base, null)).toEqual({ mode: 'optimal', source: 'default' });
  });
});

describe('withSatellitesTeam', () => {
  const base = { team: {}, local: {}, models: {}, ready: true } as Settings;
  const team = (n: number) =>
    ({ roles: [], skills: [], processes: [], n }) as unknown as NonNullable<Settings['teamInfo']>;

  it('replaces the team a flip of the model switch left, so a satellite switched later is not hidden by it', () => {
    expect(withSatellitesTeam({ ...base, teamInfo: team(1) }, team(2)).teamInfo).toEqual(team(2));
  });

  it('drops the kept team when the push has none, and keeps the rest of the settings', () => {
    const next = withSatellitesTeam({ ...base, teamInfo: team(1) }, null);

    expect(next).not.toHaveProperty('teamInfo');
    expect(next.ready).toBe(true);
  });
});
