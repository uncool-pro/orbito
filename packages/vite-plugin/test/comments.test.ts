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
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { changeComments, readComments } from '../src/comments.ts';

let root: string;
let outside: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'orbito-comments-'));
  outside = mkdtempSync(join(tmpdir(), 'orbito-comments-outside-'));
});
afterEach(() => {
  rmSync(join(root, 'comments'), { recursive: true, force: true });
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

const COMMENT = '---\nstatus: open\ncreatedAt: 2026-12-08T10:00:00Z\n---\nfrom outside\n';

describe('comments and links', () => {
  it('never writes into a screen folder that is a link: nothing lands outside the project', () => {
    mkdirSync(join(root, 'comments'));
    // a junction on Windows (no special rights needed), a symbolic link elsewhere
    symlinkSync(outside, join(root, 'comments/plant-list'), 'junction');

    expect(() => changeComments(root, { action: 'add', screen: 'plant-list', text: 'hello' })).toThrow(/link/);
    expect(readdirSync(outside)).toEqual([]);
  });

  it('never writes when the comments folder itself is a link, a broken one too', () => {
    symlinkSync(outside, join(root, 'comments'), 'junction');
    expect(() => changeComments(root, { action: 'add', screen: 'a', text: 'hello' })).toThrow(/link/);
    expect(readdirSync(outside)).toEqual([]);

    rmSync(join(root, 'comments'), { recursive: true, force: true });
    symlinkSync(join(outside, 'not-there'), join(root, 'comments'), 'junction');
    expect(() => changeComments(root, { action: 'add', screen: 'a', text: 'hello' })).toThrow(/link/);
    expect(existsSync(join(outside, 'not-there'))).toBe(false);
  });

  it('never removes or changes a comment behind a link', () => {
    mkdirSync(join(root, 'comments'));
    writeFileSync(join(outside, 'c1.md'), COMMENT);
    symlinkSync(outside, join(root, 'comments/plant-list'), 'junction');

    expect(() => changeComments(root, { action: 'remove', screen: 'plant-list', id: 'c1' })).toThrow(/link/);
    expect(() => changeComments(root, { action: 'status', screen: 'plant-list', id: 'c1', status: 'done' })).toThrow(
      /link/,
    );
    expect(readFileSync(join(outside, 'c1.md'), 'utf8')).toBe(COMMENT);
  });

  it('reads nothing from a screen folder or a comments folder that is a link', () => {
    mkdirSync(join(root, 'comments/own'), { recursive: true });
    writeFileSync(join(root, 'comments/own/c1.md'), COMMENT.replace('from outside', 'mine'));
    writeFileSync(join(outside, 'c2.md'), COMMENT);
    symlinkSync(outside, join(root, 'comments/linked'), 'junction');

    expect(Object.keys(readComments(root))).toEqual(['own']);

    rmSync(join(root, 'comments/linked'), { recursive: true, force: true });
    rmSync(join(root, 'comments'), { recursive: true, force: true });
    mkdirSync(join(outside, 'shown'));
    writeFileSync(join(outside, 'shown/c3.md'), COMMENT);
    symlinkSync(outside, join(root, 'comments'), 'junction');

    expect(readComments(root)).toEqual({});
  });

  it('still adds, reads and removes comments in an ordinary folder', () => {
    const list = changeComments(root, { action: 'add', screen: 'plant-list', text: 'hello' });

    expect(list.map((c) => c.text)).toEqual(['hello']);
    expect(Object.keys(readComments(root))).toEqual(['plant-list']);
    expect(changeComments(root, { action: 'remove', screen: 'plant-list', id: list[0]!.id })).toEqual([]);
  });
});
