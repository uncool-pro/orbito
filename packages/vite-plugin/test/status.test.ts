import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { readStatus, saveStatus, statusProblems } from '../src/status.ts';

let dir: string;
let file: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'orbito-status-'));
  file = join(dir, '.orbito/status.json');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const read = () => JSON.parse(readFileSync(file, 'utf8'));

describe('saveStatus', () => {
  it('creates the file and keeps the other entries, sorted', () => {
    saveStatus(dir, { id: 'flow:b/x', status: 'wip' }, '2026-11-01');
    const saved = saveStatus(dir, { id: 'flow:a/x', status: 'approved', note: ' ok ' }, '2026-11-01');

    expect(saved).toEqual({ status: 'approved', note: 'ok', updatedAt: '2026-11-01' });
    expect(Object.keys(read())).toEqual(['flow:a/x', 'flow:b/x']);
  });

  it('refuses to save over a file it cannot read, and leaves that file as it was', () => {
    saveStatus(dir, { id: 'flow:a/x', status: 'wip' }, '2026-11-01');
    const broken = '<<<<<<< HEAD\n{ "flow:a/x": { "status": "wip" } }\n=======\n{}\n>>>>>>> other\n';

    writeFileSync(file, broken);

    expect(() => saveStatus(dir, { id: 'flow:b/x', status: 'approved' }, '2026-11-01')).toThrow(/cannot be read/);
    expect(readFileSync(file, 'utf8')).toBe(broken);
  });

  it('keeps the fields of an entry it does not know (a newer Orbito wrote them), and the note, which only a note sent can change', () => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, '{ "flow:a/x": { "status": "wip", "note": "old", "stage": "ui", "lock": true } }');
    const saved = saveStatus(dir, { id: 'flow:a/x', status: 'review' }, '2026-11-02');

    expect(saved).toEqual({ note: 'old', stage: 'ui', lock: true, status: 'review', updatedAt: '2026-11-02' });
    expect(read()['flow:a/x']).toEqual(saved);
  });

  it('sets a stage without touching the status, and the status without touching the stage', () => {
    saveStatus(dir, { id: 'flow:a/x', status: 'approved', note: 'ok' }, '2026-11-01');
    const staged = saveStatus(dir, { id: 'flow:a/x', stage: 'ux', note: 'ok' }, '2026-11-02');

    expect(staged).toEqual({ status: 'approved', stage: 'ux', note: 'ok', updatedAt: '2026-11-02' });
    expect(saveStatus(dir, { id: 'flow:a/x', status: 'review', note: 'ok' }, '2026-11-03')).toEqual({
      stage: 'ux',
      status: 'review',
      note: 'ok',
      updatedAt: '2026-11-03',
    });
  });

  it('keeps an old status in the file when only a stage is set, and takes a stage away with null', () => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, '{ "flow:a/x": { "status": "wip", "updatedAt": "2026-10-01" } }');

    expect(saveStatus(dir, { id: 'flow:a/x', stage: 'ready' }, '2026-12-01')).toEqual({
      status: 'wip',
      stage: 'ready',
      updatedAt: '2026-12-01',
    });
    expect(saveStatus(dir, { id: 'flow:a/x', stage: null }, '2026-12-02')).toEqual({
      status: 'wip',
      updatedAt: '2026-12-02',
    });
  });

  it('rejects an unknown stage and a change that sets neither', () => {
    expect(() => saveStatus(dir, { id: 'flow:a/x', stage: 'qa' })).toThrow(/stage must be one of/);
    expect(() => saveStatus(dir, { id: 'flow:a/x' })).toThrow(/send a status or a stage/);
    expect(existsSync(file)).toBe(false);
  });

  it('rejects an unknown status and a strange id without touching the file', () => {
    expect(() => saveStatus(dir, { id: 'flow:a/x', status: 'done' }, '2026-11-01')).toThrow(/status must be one of/);
    expect(() => saveStatus(dir, { id: '../x y', status: 'wip' }, '2026-11-01')).toThrow(/invalid status id/);
    expect(existsSync(file)).toBe(false);
  });
});

describe('the decision on a change (`change:<key>`)', () => {
  it('is saved beside the features, approved or with a note asking for changes, and every key a change gets is accepted', () => {
    saveStatus(dir, { id: 'flow:shop/S1', status: 'review' }, '2026-12-07');
    saveStatus(dir, { id: 'change:hifi', status: 'approved' }, '2026-12-07');
    saveStatus(
      dir,
      { id: 'change:hifi/after-the-hi-fi-audits', status: 'changes', note: ' price too small ' },
      '2026-12-07',
    );

    expect(read()).toEqual({
      'change:hifi': { status: 'approved', updatedAt: '2026-12-07' },
      'change:hifi/after-the-hi-fi-audits': { status: 'changes', note: 'price too small', updatedAt: '2026-12-07' },
      'flow:shop/S1': { status: 'review', updatedAt: '2026-12-07' },
    });
  });

  it('keeps what another package wrote in the same entry, as it does for a feature', () => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, '{ "change:hifi": { "status": "changes", "by": "Ola" } }');

    expect(saveStatus(dir, { id: 'change:hifi', status: 'approved' }, '2026-12-07')).toEqual({
      by: 'Ola',
      status: 'approved',
      updatedAt: '2026-12-07',
    });
  });
});

describe('one screen of a change reviewed in stages (`change:<key>@<screen>`)', () => {
  const refused = (change: Parameters<typeof saveStatus>[1]) => () => saveStatus(dir, change, '2026-12-22');

  it('takes the stage it moved to and the decision on it, beside the decision on the change', () => {
    saveStatus(dir, { id: 'change:multi@accounts', stage: 'ui' }, '2026-12-22');
    saveStatus(dir, { id: 'change:multi@accounts', status: 'approved' }, '2026-12-22');

    expect(read()).toEqual({ 'change:multi@accounts': { stage: 'ui', status: 'approved', updatedAt: '2026-12-22' } });
  });

  it('refuses a stage other than ux or ui, another status, and a key with a stray @', () => {
    expect(refused({ id: 'change:multi@accounts', stage: 'ready' })).toThrow(/ux or ui/);
    expect(refused({ id: 'change:multi@accounts', status: 'wip' })).toThrow(/approved or changes/);
    for (const id of ['flow:a@b', 'change:@b', 'change:a@b@c', 'change:a@'])
      expect(refused({ id, status: 'approved' }), id).toThrow(/invalid status id/);
  });
});

describe('which keys and values the board may write', () => {
  const refused = (change: Parameters<typeof saveStatus>[1]) => () => saveStatus(dir, change, '2026-12-08');

  it('takes only keys of a feature (flow:) or of a change (change:), at most 200 characters', () => {
    for (const id of ['x', '__proto__', 'a:b', 'note', 'flows:a/b', 'change:', 'Flow:a/b'])
      expect(refused({ id, status: 'review' }), id).toThrow(/invalid status id/);
    expect(refused({ id: `flow:${'a'.repeat(196)}`, status: 'review' })).toThrow(/at most 200/);
    expect(saveStatus(dir, { id: `flow:${'a'.repeat(195)}`, status: 'review' }, '2026-12-08').status).toBe('review');
    expect(existsSync(file)).toBe(true);
  });

  it('gives a change only the decision approved or changes, and no stage', () => {
    for (const status of ['wip', 'todo', 'review', 'dropped'])
      expect(refused({ id: 'change:hifi', status }), status).toThrow(/approved or changes/);
    expect(refused({ id: 'change:hifi', status: 'approved', stage: 'ui' })).toThrow(/no stage/);
    expect(refused({ id: 'change:hifi', stage: 'ui' })).toThrow(/no stage/);
    expect(saveStatus(dir, { id: 'change:hifi', status: 'changes' }, '2026-12-08').status).toBe('changes');
    // a feature still takes all of them
    expect(saveStatus(dir, { id: 'flow:a/b', status: 'wip', stage: 'ui' }, '2026-12-08')).toMatchObject({
      stage: 'ui',
    });
  });

  it('keeps a note to 2000 characters, like a comment', () => {
    expect(refused({ id: 'flow:a/b', status: 'wip', note: 'x'.repeat(2001) })).toThrow(/at most 2000/);
    expect(saveStatus(dir, { id: 'flow:a/b', status: 'wip', note: 'x'.repeat(2000) }, '2026-12-08').note).toHaveLength(
      2000,
    );
  });
});

describe('a status file that is, or sits behind, a link', () => {
  let outside: string;

  beforeEach(() => {
    outside = mkdtempSync(join(tmpdir(), 'orbito-status-outside-'));
  });
  afterEach(() => {
    rmSync(join(dir, '.orbito'), { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  });

  it('is never written to: the file outside stays as it was', () => {
    writeFileSync(join(outside, 'status.json'), '{ "elsewhere": { "token": "private" } }');
    // a junction on Windows (no special rights needed), a symbolic link elsewhere
    symlinkSync(outside, join(dir, '.orbito'), 'junction');

    expect(() => saveStatus(dir, { id: 'flow:a/b', status: 'wip' }, '2026-12-08')).toThrow(/link/);
    expect(readFileSync(join(outside, 'status.json'), 'utf8')).toBe('{ "elsewhere": { "token": "private" } }');
  });

  it('is never read: the board, a build and Claude get nothing from it, and the board says why', () => {
    writeFileSync(join(outside, 'status.json'), '{ "flow:a/b": { "status": "approved", "note": "from outside" } }');
    symlinkSync(outside, join(dir, '.orbito'), 'junction');

    expect(readStatus(dir)).toEqual({});
    expect(statusProblems(dir)).toEqual([expect.objectContaining({ level: 'warning', file: '.orbito/status.json' })]);
  });

  it('is refused when the link leads nowhere, and nothing is created there', () => {
    symlinkSync(join(outside, 'not-there'), join(dir, '.orbito'), 'junction');

    expect(() => saveStatus(dir, { id: 'flow:a/b', status: 'wip' }, '2026-12-08')).toThrow(/link/);
    expect(existsSync(join(outside, 'not-there'))).toBe(false);
  });

  it('says nothing about an ordinary file, and reads it', () => {
    saveStatus(dir, { id: 'flow:a/b', status: 'wip' }, '2026-12-08');

    expect(statusProblems(dir)).toEqual([]);
    expect(readStatus(dir)).toHaveProperty(['flow:a/b', 'status'], 'wip');
  });

  it('is refused also when only the file is a link', (ctx) => {
    mkdirSync(join(dir, '.orbito'));
    writeFileSync(join(outside, 'status.json'), '{}');
    try {
      symlinkSync(join(outside, 'status.json'), file, 'file');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'EPERM')
        return ctx.skip(
          'this account may not create links to files (Windows needs a privilege); folder links are tested',
        );
      throw e;
    }

    expect(() => saveStatus(dir, { id: 'flow:a/b', status: 'wip' }, '2026-12-08')).toThrow(/link/);
    expect(readFileSync(join(outside, 'status.json'), 'utf8')).toBe('{}');
    expect(readStatus(dir)).toEqual({});
  });
});
