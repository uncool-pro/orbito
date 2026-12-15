import { afterEach, describe, expect, it, vi } from 'vitest';

import { createLedger } from '../src/optimistic';
import {
  currentSettings,
  initSettings,
  migrateAuthor,
  OLD_AUTHOR_KEY,
  saveLocal,
  saveModelMode,
  saveTeam,
} from '../src/settings';
import { currentStatuses, initStatuses, setFeature } from '../src/status';

type Answer = { ok: boolean; status: number; json: () => Promise<unknown> };
const answer = (body: unknown, ok = true): Answer => ({
  ok,
  status: ok ? 200 : 409,
  json: () => Promise.resolve(body),
});
/** A request the test answers by hand, later. */
const held = () => {
  let settle!: (a: Answer) => void;
  const promise = new Promise<Answer>((resolve) => {
    settle = resolve;
  });

  return { promise, settle };
};

afterEach(() => vi.unstubAllGlobals());

describe('the ledger of optimistic saves', () => {
  it('lets a save own a field until a later one changes it, and only the newest request is the latest', () => {
    const ledger = createLedger();
    const a = ledger.begin(['name', 'role']);
    const b = ledger.begin(['role']);

    expect(ledger.owns(a, 'name')).toBe(true);
    expect(ledger.owns(a, 'role')).toBe(false);
    expect(ledger.owns(b, 'role')).toBe(true);
    expect(ledger.isLatest(a)).toBe(false);
    expect(ledger.isLatest(b)).toBe(true);
  });
});

describe('two quick saves of settings', () => {
  it('a failed first save puts back only its own field, never the later one that worked', async () => {
    const first = held();
    const second = held();
    let posts = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(() => (++posts === 1 ? first.promise : second.promise)),
    );
    initSettings({}, false);
    const a = saveLocal({ name: 'Ola' });
    const b = saveLocal({ role: 'ux' });

    expect(currentSettings().local).toEqual({ name: 'Ola', role: 'ux' });
    second.settle(answer({ team: {}, local: { name: 'Ola', role: 'ux' } }));
    await b;
    first.settle(answer({ error: 'cannot be read' }, false));
    await expect(a).rejects.toThrow(/cannot be read/);
    // the name is back as it was; the role the later save set is not wiped
    expect(currentSettings().local).toEqual({ role: 'ux' });
  });

  it('ignores a slow answer to an older request: it does not flip the switch back', async () => {
    const first = held();
    const second = held();
    let posts = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(() => (++posts === 1 ? first.promise : second.promise)),
    );
    initSettings({}, false);
    const a = saveModelMode('high');
    const b = saveModelMode('optimal');

    expect(currentSettings().models.personal).toBe('optimal');
    second.settle(answer({ team: {}, local: {}, models: { personal: 'optimal' } }));
    await b;
    first.settle(answer({ team: {}, local: {}, models: { personal: 'high' } }));
    await a;
    expect(currentSettings().models.personal).toBe('optimal');
  });

  it('keeps a team switch another save set when one of them fails', async () => {
    const first = held();
    const second = held();
    let posts = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(() => (++posts === 1 ? first.promise : second.promise)),
    );
    initSettings({}, false);
    const a = saveTeam({ workStatus: true });
    const b = saveTeam({ handoverStages: true });

    second.settle(answer({ team: { handoverStages: true, workStatus: true }, local: {} }));
    await b;
    first.settle(answer({ error: 'read-only' }, false));
    await expect(a).rejects.toThrow(/read-only/);
    expect(currentSettings().team).toMatchObject({ workStatus: false, handoverStages: true });
  });
});

describe('the name comments used to be signed with', () => {
  const settings = (name?: string) => ({ team: {}, local: name ? { name } : {}, models: {}, ready: true }) as never;

  it('moves into the settings once, and the old key goes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(answer({ team: {}, local: { name: 'Ola' } }))),
    );
    const store = new Map([[OLD_AUTHOR_KEY, ' Ola ']]);

    initSettings({}, false);
    await migrateAuthor(
      settings(),
      (k) => store.get(k) ?? null,
      (k) => store.delete(k),
      saveLocal,
    );
    expect(currentSettings().local.name).toBe('Ola');
    expect(store.has(OLD_AUTHOR_KEY)).toBe(false);
  });

  it('keeps the old key when the name could not be saved, so it is tried again', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(answer({ error: 'read-only' }, false))),
    );
    const store = new Map([[OLD_AUTHOR_KEY, 'Ola']]);

    initSettings({}, false);
    await migrateAuthor(
      settings(),
      (k) => store.get(k) ?? null,
      (k) => store.delete(k),
      saveLocal,
    );
    expect(store.has(OLD_AUTHOR_KEY)).toBe(true);
    expect(currentSettings().local.name).toBeUndefined();
  });

  it('does not overwrite a name the settings already have, and does nothing without the old key', async () => {
    const save = vi.fn(async () => undefined);

    initSettings({}, false);
    await migrateAuthor(
      settings('Ala'),
      () => 'Ola',
      () => undefined,
      save,
    );
    await migrateAuthor(
      settings(),
      () => null,
      () => undefined,
      save,
    );
    expect(save).not.toHaveBeenCalled();
  });
});

describe('two status changes', () => {
  const hold = () => {
    vi.stubGlobal('window', { alert: vi.fn() });
  };

  it('a refused change puts back only its own field of its own feature', async () => {
    hold();
    const first = held();
    const second = held();
    let posts = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(() => (++posts === 1 ? first.promise : second.promise)),
    );
    initStatuses({ 'flow:a/x': { status: 'todo' }, 'flow:b/y': { status: 'todo' } }, false);
    const a = setFeature('flow:a/x', { status: 'wip' });
    const b = setFeature('flow:b/y', { status: 'review' });

    second.settle(answer({}));
    await b;
    first.settle(answer({ error: 'read-only' }, false));
    await a;
    const reads = currentStatuses();

    expect(reads['flow:a/x']).toMatchObject({ status: 'todo' });
    expect(reads['flow:b/y']).toMatchObject({ status: 'review' });
  });

  it('sends only what the change sets: a note Claude wrote is never resent by the board', async () => {
    hold();
    const fetchMock = vi.fn(() => Promise.resolve(answer({})));

    vi.stubGlobal('fetch', fetchMock);
    initStatuses({ 'flow:a/x': { status: 'wip', note: 'stale copy' } }, false);
    await setFeature('flow:a/x', { stage: 'ux' });
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);

    expect(body).toEqual({ id: 'flow:a/x', stage: 'ux' });
  });

  it('a refused stage change keeps a stage a later change set on the same feature', async () => {
    hold();
    const first = held();
    const second = held();
    let posts = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(() => (++posts === 1 ? first.promise : second.promise)),
    );
    initStatuses({ 'flow:a/x': {} }, false);
    const a = setFeature('flow:a/x', { status: 'wip', stage: 'ux' });
    const b = setFeature('flow:a/x', { stage: 'ui' });

    second.settle(answer({}));
    await b;
    first.settle(answer({ error: 'nope' }, false));
    await a;
    const entry = currentStatuses()['flow:a/x'] as Record<string, unknown>;

    expect(entry.stage).toBe('ui');
    expect(entry.status).toBeUndefined();
  });
});
