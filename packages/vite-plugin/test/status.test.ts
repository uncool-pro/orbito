import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { saveStatus } from '../src/status.ts';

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
    saveStatus(file, { id: 'flow:b/x', status: 'wip' }, '2026-11-01');
    const saved = saveStatus(file, { id: 'flow:a/x', status: 'approved', note: ' ok ' }, '2026-11-01');

    expect(saved).toEqual({ status: 'approved', note: 'ok', updatedAt: '2026-11-01' });
    expect(Object.keys(read())).toEqual(['flow:a/x', 'flow:b/x']);
  });

  it('refuses to save over a file it cannot read, and leaves that file as it was', () => {
    saveStatus(file, { id: 'flow:a/x', status: 'wip' }, '2026-11-01');
    const broken = '<<<<<<< HEAD\n{ "flow:a/x": { "status": "wip" } }\n=======\n{}\n>>>>>>> other\n';

    writeFileSync(file, broken);

    expect(() => saveStatus(file, { id: 'flow:b/x', status: 'approved' }, '2026-11-01')).toThrow(/cannot be read/);
    expect(readFileSync(file, 'utf8')).toBe(broken);
  });

  it('keeps the fields of an entry it does not know (a newer Orbito wrote them), and drops a note cleared', () => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, '{ "flow:a/x": { "status": "wip", "note": "old", "stage": "ui", "lock": true } }');
    const saved = saveStatus(file, { id: 'flow:a/x', status: 'review' }, '2026-11-02');

    expect(saved).toEqual({ stage: 'ui', lock: true, status: 'review', updatedAt: '2026-11-02' });
    expect(read()['flow:a/x']).toEqual(saved);
  });

  it('sets a stage without touching the status, and the status without touching the stage', () => {
    saveStatus(file, { id: 'flow:a/x', status: 'approved', note: 'ok' }, '2026-11-01');
    const staged = saveStatus(file, { id: 'flow:a/x', stage: 'ux', note: 'ok' }, '2026-11-02');

    expect(staged).toEqual({ status: 'approved', stage: 'ux', note: 'ok', updatedAt: '2026-11-02' });
    expect(saveStatus(file, { id: 'flow:a/x', status: 'review', note: 'ok' }, '2026-11-03')).toEqual({
      stage: 'ux',
      status: 'review',
      note: 'ok',
      updatedAt: '2026-11-03',
    });
  });

  it('keeps an old status in the file when only a stage is set, and takes a stage away with null', () => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, '{ "flow:a/x": { "status": "wip", "updatedAt": "2026-10-01" } }');

    expect(saveStatus(file, { id: 'flow:a/x', stage: 'ready' }, '2026-12-01')).toEqual({
      status: 'wip',
      stage: 'ready',
      updatedAt: '2026-12-01',
    });
    expect(saveStatus(file, { id: 'flow:a/x', stage: null }, '2026-12-02')).toEqual({
      status: 'wip',
      updatedAt: '2026-12-02',
    });
  });

  it('rejects an unknown stage and a change that sets neither', () => {
    expect(() => saveStatus(file, { id: 'flow:a/x', stage: 'qa' })).toThrow(/stage must be one of/);
    expect(() => saveStatus(file, { id: 'flow:a/x' })).toThrow(/send a status or a stage/);
    expect(existsSync(file)).toBe(false);
  });

  it('rejects an unknown status and a strange id without touching the file', () => {
    expect(() => saveStatus(file, { id: 'flow:a/x', status: 'done' }, '2026-11-01')).toThrow(/status must be one of/);
    expect(() => saveStatus(file, { id: '../x y', status: 'wip' }, '2026-11-01')).toThrow(/invalid status id/);
    expect(existsSync(file)).toBe(false);
  });
});

describe('the decision on a change (`change:<key>`)', () => {
  it('is saved beside the features, approved or with a note asking for changes, and every key a change gets is accepted', () => {
    saveStatus(file, { id: 'flow:shop/S1', status: 'review' }, '2026-12-07');
    saveStatus(file, { id: 'change:hifi', status: 'approved' }, '2026-12-07');
    saveStatus(
      file,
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

    expect(saveStatus(file, { id: 'change:hifi', status: 'approved' }, '2026-12-07')).toEqual({
      by: 'Ola',
      status: 'approved',
      updatedAt: '2026-12-07',
    });
  });
});
