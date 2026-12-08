import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { analyzeProject } from '../src/analyze.ts';
import { copyTree, inside, insideForReal, readJson, safeProjectFile, walkFiles } from '../src/files.ts';

/** A link to a file needs a privilege on Windows: `false` when it is not allowed, and the test then says so and stops. */
const fileLink = (target: string, path: string): boolean => {
  try {
    symlinkSync(target, path, 'file');

    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EPERM') return false;
    throw e;
  }
};
const NO_FILE_LINKS = 'this account may not create links to files (Windows needs a privilege); folder links are tested';

let base: string;
let root: string;
let outside: string;

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'orbito-files-'));
  root = join(base, 'project');
  outside = join(base, 'outside');
  mkdirSync(join(root, 'screens'), { recursive: true });
  mkdirSync(outside);
  writeFileSync(
    join(root, 'screens/a.screen.tsx'),
    'export default () => null;\nexport const meta = { title: "A" };\n',
  );
  writeFileSync(join(outside, 'b.screen.tsx'), 'export default () => <button />;\n');
  // a junction on Windows (no special rights needed), a symbolic link elsewhere
  symlinkSync(outside, join(root, 'screens/elsewhere'), 'junction');
});

afterEach(() => {
  rmSync(join(root, 'screens/elsewhere'), { recursive: true, force: true });
  rmSync(base, { recursive: true, force: true });
});

describe('inside', () => {
  it('goes by the path: the folder itself and anything above or beside it are outside', () => {
    expect(inside(root, join(root, 'screens/a.screen.tsx'))).toBe(true);
    expect(inside(root, root)).toBe(false);
    expect(inside(root, join(root, '..', 'outside', 'b.screen.tsx'))).toBe(false);
    expect(inside(root, `${root}-other`)).toBe(false);
  });
});

describe('insideForReal', () => {
  it('follows links: a file reached through a link that leaves the folder is outside', () => {
    expect(insideForReal(root, join(root, 'screens/a.screen.tsx'))).toBe(true);
    expect(insideForReal(root, join(root, 'screens/elsewhere/b.screen.tsx'))).toBe(false);
  });

  it('is false for a file that is not there', () => {
    expect(insideForReal(root, join(root, 'screens/missing.tsx'))).toBe(false);
  });
});

describe('copyTree', () => {
  it('copies a folder with everything in it, into a folder that already exists, replacing files of the same name', () => {
    const from = join(base, 'from');
    const to = join(base, 'to');
    mkdirSync(join(from, 'a/b'), { recursive: true });
    writeFileSync(join(from, 'top.md'), 'top');
    writeFileSync(join(from, 'a/b/deep.md'), 'deep');
    mkdirSync(to);
    writeFileSync(join(to, 'top.md'), 'old');
    writeFileSync(join(to, 'kept.md'), 'kept');

    copyTree(from, to);

    expect(readFileSync(join(to, 'top.md'), 'utf8')).toBe('top');
    expect(readFileSync(join(to, 'a/b/deep.md'), 'utf8')).toBe('deep');
    expect(readFileSync(join(to, 'kept.md'), 'utf8')).toBe('kept');
  });

  it('copies a single file to a folder that is not there yet', () => {
    const file = join(base, 'agent.md');
    writeFileSync(file, 'agent');

    copyTree(file, join(base, 'x/y/agent.md'));

    expect(readFileSync(join(base, 'x/y/agent.md'), 'utf8')).toBe('agent');
  });

  it('replaces a link standing in the way instead of writing through it', () => {
    const from = join(base, 'skill');
    const to = join(base, 'backup');
    mkdirSync(join(from, 'references'), { recursive: true });
    writeFileSync(join(from, 'references/notes.md'), 'new');
    mkdirSync(to);
    writeFileSync(join(outside, 'notes.md'), 'outside');
    // a junction on Windows (no special rights needed), a symbolic link elsewhere
    symlinkSync(outside, join(to, 'references'), 'junction');

    copyTree(from, to);

    expect(readFileSync(join(to, 'references/notes.md'), 'utf8')).toBe('new');
    expect(readFileSync(join(outside, 'notes.md'), 'utf8')).toBe('outside');
  });

  it('leaves out what the filter refuses, with everything under it', () => {
    const from = join(base, 'tpl');
    mkdirSync(join(from, 'node_modules/pkg'), { recursive: true });
    writeFileSync(join(from, 'node_modules/pkg/index.js'), '');
    writeFileSync(join(from, 'keep.ts'), '');

    copyTree(from, join(base, 'out'), (src) => !/[\\/]node_modules([\\/]|$)/.test(src));

    expect(existsSync(join(base, 'out/keep.ts'))).toBe(true);
    expect(existsSync(join(base, 'out/node_modules'))).toBe(false);
  });
});

describe('safeProjectFile', () => {
  it('accepts a file, and a file that is not there yet in a folder that is, or in none', () => {
    expect(safeProjectFile(root, 'screens/a.screen.tsx')).toEqual({ file: join(root, 'screens/a.screen.tsx') });
    expect(safeProjectFile(root, 'screens/new.json')).toEqual({ file: join(root, 'screens/new.json') });
    expect(safeProjectFile(root, '.orbito/local/settings.json')).toEqual({
      file: join(root, '.orbito/local/settings.json'),
    });
  });

  it('refuses a path that leaves the project, and the project folder itself', () => {
    expect(safeProjectFile(root, '../outside/b.screen.tsx')).toEqual({ refused: 'outside' });
    expect(safeProjectFile(root, '.')).toEqual({ refused: 'outside' });
  });

  it('refuses a link anywhere on the way, whether it leads out of the project or stays in it', () => {
    writeFileSync(join(outside, 'status.json'), '{ "secret": true }');
    mkdirSync(join(root, 'real'));
    symlinkSync(join(root, 'real'), join(root, 'alias'), 'junction');

    expect(safeProjectFile(root, 'screens/elsewhere/status.json')).toEqual({ refused: 'link' });
    expect(safeProjectFile(root, 'screens/elsewhere')).toEqual({ refused: 'link' });
    // a link that stays inside is a link too: a write would still go somewhere else than the person named
    expect(safeProjectFile(root, 'alias/x.json')).toEqual({ refused: 'link' });
    rmSync(join(root, 'alias'), { recursive: true, force: true });
  });

  it('refuses a link that leads nowhere, which a write would fill in', () => {
    symlinkSync(join(base, 'not-there'), join(root, 'dangling'), 'junction');

    expect(safeProjectFile(root, 'dangling/settings.json')).toEqual({ refused: 'link' });
    expect(existsSync(join(base, 'not-there'))).toBe(false);
    rmSync(join(root, 'dangling'), { recursive: true, force: true });
  });

  it('refuses a link to a file, a broken one too', (ctx) => {
    if (!fileLink(join(outside, 'b.screen.tsx'), join(root, 'file-link.json'))) return ctx.skip(NO_FILE_LINKS);
    fileLink(join(base, 'not-there.json'), join(root, 'broken-link.json'));

    expect(safeProjectFile(root, 'file-link.json')).toEqual({ refused: 'link' });
    expect(safeProjectFile(root, 'broken-link.json')).toEqual({ refused: 'link' });
  });
});

describe('walkFiles', () => {
  it('does not follow a link out of the project', () => {
    writeFileSync(join(outside, 'evil.flow.ts'), 'export default {};');
    writeFileSync(join(root, 'screens/own.flow.ts'), 'export default {};');

    const found = walkFiles(root, join(root, 'screens'), { match: /\.flow\.ts$/ });

    expect(found).toEqual([join(root, 'screens/own.flow.ts')]);
  });

  it('ends on a link back to a parent, and finds each file once', () => {
    writeFileSync(join(root, 'screens/own.flow.ts'), 'export default {};');
    symlinkSync(join(root, 'screens'), join(root, 'screens/again'), 'junction');

    try {
      expect(walkFiles(root, join(root, 'screens'), { match: /\.flow\.ts$/ })).toEqual([
        join(root, 'screens/own.flow.ts'),
      ]);
    } finally {
      rmSync(join(root, 'screens/again'), { recursive: true, force: true });
    }
  });

  it('leaves out a folder that is itself a link out of the project, whatever it holds', () => {
    writeFileSync(join(outside, 'x.flow.ts'), 'export default {};');

    expect(walkFiles(root, join(root, 'screens/elsewhere'), { match: /\.flow\.ts$/ })).toEqual([]);
  });
});

describe('readJson', () => {
  it('gives the fallback for a missing or damaged file', () => {
    writeFileSync(join(root, 'ok.json'), '{"a":1}');
    writeFileSync(join(root, 'bad.json'), '<<<<<<< HEAD');
    expect(readJson(join(root, 'ok.json'), {})).toEqual({ a: 1 });
    expect(readJson(join(root, 'bad.json'), { b: 2 })).toEqual({ b: 2 });
    expect(readJson(join(root, 'missing.json'), null)).toBeNull();
  });
});

describe('the design-system check', () => {
  it('reads the screens of the project only, not what a link in screens/ leads to', () => {
    const report = analyzeProject({ root });

    expect(Object.keys(report.screens)).toEqual(['a']);
    expect(report.issues.filter((i) => i.rule === 'raw-interactive')).toEqual([]);
  });
});
