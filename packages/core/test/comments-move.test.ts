import { describe, expect, it } from 'vitest';

import { moveComment } from '../src';

const file = [
  '---',
  'status: open',
  'author: Ola',
  'role: qa',
  'thread: abc',
  'created: 2026-11-03T14:05:12Z',
  '---',
  'Too many filters.',
  '',
].join('\n');

describe('moving a comment along', () => {
  it('changes only the status line: a key and a role this Orbito does not know stay, byte for byte', () => {
    const moved = moveComment(file, 'doing');

    expect(moved).toBe(file.replace('status: open', 'status: doing'));
    expect(moved).toContain('role: qa');
    expect(moved).toContain('thread: abc');
  });

  it('sets the note, replacing an old one, and keeps it when none is given', () => {
    const withNote = moveComment(file, 'done', 'moved into a sheet') as string;

    expect(withNote).toContain('note: moved into a sheet');
    expect(moveComment(withNote, 'open')).toContain('note: moved into a sheet');
    expect(moveComment(withNote, 'open', 'reopened')).toContain('note: reopened');
    expect(moveComment(withNote, 'open', 'reopened')).not.toContain('moved into a sheet');
  });

  it('keeps Windows line endings and returns null for a file that is not a comment', () => {
    const crlf = file.replaceAll('\n', '\r\n');

    expect(moveComment(crlf, 'done')).toBe(crlf.replace('status: open', 'status: done'));
    expect(moveComment('just text', 'done')).toBeNull();
    expect(moveComment('---\nauthor: Ola\n---\nhi', 'done')).toBeNull();
  });
});
