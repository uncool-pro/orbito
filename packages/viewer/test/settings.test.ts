import { afterEach, describe, expect, it, vi } from 'vitest';

import { authorOf, currentSettings, initSettings, saveLocal, saveTeam } from '../src/settings';

const reply = (body: unknown, ok = true) =>
  Promise.resolve({ ok, status: ok ? 200 : 400, json: () => Promise.resolve(body) });

afterEach(() => vi.unstubAllGlobals());

describe('the name and role comments are signed with', () => {
  it('come from the personal settings, never from git or the browser storage', () => {
    expect(
      authorOf({ team: { handoverStages: false, workStatus: false }, local: {}, gitName: 'Git Ola', ready: true }),
    ).toEqual({
      name: '',
    });
    expect(
      authorOf({ team: { handoverStages: false, workStatus: false }, local: { name: 'Ola', role: 'ui' }, ready: true }),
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
