import {
  chmodSync,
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
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  MODEL_SETTINGS_PATH,
  PERSON_SETTINGS_PATH,
  PERSONAL_FOLDER,
  PERSONAL_SATELLITES,
} from '@uncool-pro/orbito-core';

import { ensureMountedFiles, toolVersion } from '../src/install.ts';
import {
  ensurePersonalFolder,
  ignorePersonalFiles,
  LEGACY_PERSONAL_FILES,
  movePersonalFiles,
  personalSource,
  readPersonalForWrite,
} from '../src/personal.ts';
import { readPersonal } from '../src/shelf.ts';

let base: string;
let root: string;

const put = (rel: string, text: string) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
};
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
const there = (rel: string) => existsSync(join(root, rel));
const OLD_MODELS = '.orbito/settings.local.json';
const OLD_SATELLITES = '.orbito/satellites.local.json';

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'orbito-personal-'));
  root = join(base, 'project');
  mkdirSync(join(root, '.orbito'), { recursive: true });
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe("where a person's files live", () => {
  it('all in one folder, .orbito/local/', () => {
    expect(PERSONAL_FOLDER).toBe('.orbito/local');
    expect(PERSON_SETTINGS_PATH).toBe('.orbito/local/settings.json');
    expect(MODEL_SETTINGS_PATH).toBe('.orbito/local/models.json');
    expect(PERSONAL_SATELLITES).toBe('.orbito/local/satellites.json');
  });

  it('and where two of them lived before 0.9.80', () => {
    expect(LEGACY_PERSONAL_FILES).toEqual({
      [MODEL_SETTINGS_PATH]: OLD_MODELS,
      [PERSONAL_SATELLITES]: OLD_SATELLITES,
    });
  });

  it('read from there only until 1.0 (COMPATIBILITY.md): this fails once Orbito is 1.0 and the old places are still read', () => {
    const version = toolVersion(fileURLToPath(new URL('../../..', import.meta.url)));
    const major = Number(version.split('.')[0]);

    if (major >= 1) expect(Object.keys(LEGACY_PERSONAL_FILES)).toEqual([]);
    else expect(major).toBe(0);
  });
});

describe('reading a personal file in a project not updated yet', () => {
  it('reads the new file when it is there, else the old one, else the new place', () => {
    expect(personalSource(root, MODEL_SETTINGS_PATH)).toBe(MODEL_SETTINGS_PATH);
    put(OLD_MODELS, '{ "models": "high" }');
    expect(personalSource(root, MODEL_SETTINGS_PATH)).toBe(OLD_MODELS);
    put(MODEL_SETTINGS_PATH, '{ "models": "optimal" }');
    expect(personalSource(root, MODEL_SETTINGS_PATH)).toBe(MODEL_SETTINGS_PATH);
    // the name and role never lived anywhere else
    expect(personalSource(root, PERSON_SETTINGS_PATH)).toBe(PERSON_SETTINGS_PATH);
  });

  it('never takes a folder at the old place for the file (Docker made it at the old mount)', () => {
    mkdirSync(join(root, OLD_SATELLITES));
    expect(personalSource(root, PERSONAL_SATELLITES)).toBe(PERSONAL_SATELLITES);
    expect(readPersonal(root)).toEqual({ personal: null, warnings: [] });
  });

  it('reads the personal satellites from the old file, and names it in a warning', () => {
    put(OLD_SATELLITES, '{ "satellites": ["dev"] }');
    expect(readPersonal(root).personal).toEqual({ satellites: ['dev'], off: undefined });
    put(OLD_SATELLITES, '{ nope');
    expect(readPersonal(root).warnings.join()).toMatch(/^\.orbito\/satellites\.local\.json must look like/);
  });

  it('starts a write from the old file, writes to the new place, and refuses an old file it cannot read', () => {
    put(OLD_MODELS, '{ "models": "high", "theme": "dark" }');
    expect(readPersonalForWrite(root, MODEL_SETTINGS_PATH)).toEqual({
      file: join(root, MODEL_SETTINGS_PATH),
      raw: { models: 'high', theme: 'dark' },
      exists: false,
      fromOldPlace: true,
    });
    put(OLD_MODELS, '<<<<<<< HEAD\n{}\n=======\n{}\n>>>>>>> x\n');
    expect(readPersonalForWrite(root, MODEL_SETTINGS_PATH)).toEqual({
      refused: 'unreadable',
      file: join(root, OLD_MODELS),
    });
  });

  it('never reads an old file that is a link', () => {
    const outside = join(base, 'outside');

    mkdirSync(outside);
    // a junction on Windows (no special rights needed), a symbolic link elsewhere
    symlinkSync(outside, join(root, OLD_SATELLITES), 'junction');
    expect(readPersonal(root).warnings.join()).toMatch(/satellites\.local\.json is a link/);
    expect(readPersonalForWrite(root, PERSONAL_SATELLITES)).toMatchObject({ refused: 'link' });
  });
});

describe('the update moves the old files into the folder', () => {
  it('moves each old file, as it is, and leaves nothing at the old place', () => {
    put(OLD_MODELS, '{ "models": "high", "theme": "dark" }\n');
    put(OLD_SATELLITES, '{ "satellites": ["dev"], "off": ["ui-design"] }');

    expect(movePersonalFiles(root)).toEqual({
      moved: [`${OLD_MODELS} moved to ${MODEL_SETTINGS_PATH}`, `${OLD_SATELLITES} moved to ${PERSONAL_SATELLITES}`],
      warnings: [],
    });
    expect(read(MODEL_SETTINGS_PATH)).toBe('{ "models": "high", "theme": "dark" }\n');
    expect(read(PERSONAL_SATELLITES)).toBe('{ "satellites": ["dev"], "off": ["ui-design"] }');
    expect(there(OLD_MODELS)).toBe(false);
    expect(there(OLD_SATELLITES)).toBe(false);
    // a second run has nothing to do
    expect(movePersonalFiles(root)).toEqual({ moved: [], warnings: [] });
  });

  it('keeps the new file when both exist, and leaves the old one with a note', () => {
    put(OLD_MODELS, '{ "models": "high" }');
    put(MODEL_SETTINGS_PATH, '{ "models": "optimal" }');

    const { moved, warnings } = movePersonalFiles(root);

    expect(moved).toEqual([]);
    expect(warnings).toEqual([
      `${OLD_MODELS} and ${MODEL_SETTINGS_PATH} both exist: Orbito uses ${MODEL_SETTINGS_PATH} and left ${OLD_MODELS} as it is. Compare the two, keep what you need in ${MODEL_SETTINGS_PATH}, then delete ${OLD_MODELS}`,
    ]);
    expect(read(MODEL_SETTINGS_PATH)).toBe('{ "models": "optimal" }');
    expect(read(OLD_MODELS)).toBe('{ "models": "high" }');
  });

  it('refuses a link at the old place, a broken one too: nothing is read through it, moved or deleted', () => {
    const outside = join(base, 'outside');

    mkdirSync(outside);
    writeFileSync(join(outside, 'secret.json'), '{}');
    symlinkSync(outside, join(root, OLD_SATELLITES), 'junction');
    symlinkSync(join(base, 'not-there'), join(root, OLD_MODELS), 'junction');

    const { moved, warnings } = movePersonalFiles(root);

    expect(moved).toEqual([]);
    expect(warnings).toHaveLength(2);
    expect(warnings.join('\n')).toMatch(/settings\.local\.json is a link, or sits behind one/);
    expect(warnings.join('\n')).toMatch(/satellites\.local\.json is a link, or sits behind one/);
    expect(there(PERSONAL_SATELLITES)).toBe(false);
    expect(there(MODEL_SETTINGS_PATH)).toBe(false);
    expect(readdirSync(outside)).toEqual(['secret.json']);
    expect(existsSync(join(base, 'not-there'))).toBe(false);
  });

  it('never writes through a link at the new place', () => {
    const outside = join(base, 'outside');

    mkdirSync(outside);
    put(OLD_MODELS, '{ "models": "high" }');
    symlinkSync(outside, join(root, PERSONAL_FOLDER), 'junction');

    expect(movePersonalFiles(root).warnings.join()).toMatch(/\.orbito\/local\/models\.json is a link/);
    expect(readdirSync(outside)).toEqual([]);
    expect(read(OLD_MODELS)).toBe('{ "models": "high" }');
  });

  it("removes an empty folder Docker left at an old mount, and leaves one with the person's files in it", () => {
    mkdirSync(join(root, OLD_MODELS));
    mkdirSync(join(root, OLD_SATELLITES));
    writeFileSync(join(root, OLD_SATELLITES, 'keep.txt'), 'mine');

    const { moved, warnings } = movePersonalFiles(root);

    expect(moved).toEqual([]);
    expect(there(OLD_MODELS)).toBe(false);
    expect(read(`${OLD_SATELLITES}/keep.txt`)).toBe('mine');
    expect(warnings).toEqual([
      `${OLD_SATELLITES} is a folder with files in it, where Orbito once kept a file: left as it is`,
    ]);
  });
});

describe('a folder Docker made where a personal file belongs now', () => {
  it('is removed by the update when it is empty, and a folder with files in it is left with a note', () => {
    mkdirSync(join(root, PERSON_SETTINGS_PATH), { recursive: true });
    mkdirSync(join(root, MODEL_SETTINGS_PATH), { recursive: true });
    put(`${PERSONAL_SATELLITES}/keep.txt`, 'mine');

    const { moved, warnings } = movePersonalFiles(root);

    expect(there(PERSON_SETTINGS_PATH)).toBe(false);
    expect(there(MODEL_SETTINGS_PATH)).toBe(false);
    expect(there(PERSONAL_FOLDER)).toBe(true);
    expect(moved).toEqual([
      `${PERSON_SETTINGS_PATH}: the empty folder in the file's place removed (the board writes the file when it saves)`,
      `${MODEL_SETTINGS_PATH}: the empty folder in the file's place removed (the board writes the file when it saves)`,
    ]);
    expect(read(`${PERSONAL_SATELLITES}/keep.txt`)).toBe('mine');
    expect(warnings).toEqual([
      `${PERSONAL_SATELLITES} is a folder with files in it, where Orbito keeps a file: move what you need out of it, delete it, then run the update again`,
    ]);
  });

  it('is never removed through a link, at its place or on the way to it', () => {
    const outside = join(base, 'outside');

    mkdirSync(join(outside, 'settings.json'), { recursive: true });
    mkdirSync(join(base, 'empty'));
    symlinkSync(outside, join(root, PERSONAL_FOLDER), 'junction');

    expect(movePersonalFiles(root).moved).toEqual([]);
    expect(existsSync(join(outside, 'settings.json'))).toBe(true);
    rmSync(join(root, PERSONAL_FOLDER));
    mkdirSync(join(root, PERSONAL_FOLDER));
    symlinkSync(join(base, 'empty'), join(root, MODEL_SETTINGS_PATH), 'junction');
    expect(movePersonalFiles(root).moved).toEqual([]);
    expect(existsSync(join(base, 'empty'))).toBe(true);
  });
});

describe('a project in a container', () => {
  it('gets the personal folder with only its own .gitignore, and no personal file of the old kind', () => {
    ensureMountedFiles(root);

    expect(readdirSync(join(root, PERSONAL_FOLDER))).toEqual(['.gitignore']);
    expect(there(OLD_MODELS)).toBe(false);
    expect(there(OLD_SATELLITES)).toBe(false);
    // the two committed files mounted on their own are made, as before
    expect(read('.orbito/status.json')).toBe('{}\n');
    expect(read('.orbito/settings.json')).toBe('{}\n');
  });

  it('keeps a personal folder that is there, with what is in it', () => {
    put(PERSON_SETTINGS_PATH, '{ "name": "Ola" }');
    ensurePersonalFolder(root);
    expect(read(PERSON_SETTINGS_PATH)).toBe('{ "name": "Ola" }');
  });

  it('stops with the fix when a file stands where the folder belongs', () => {
    put(PERSONAL_FOLDER, 'not a folder');
    expect(() => ensurePersonalFolder(root)).toThrow(/\.orbito\/local is a file/);
  });

  // a folder the person's user cannot write (Docker on Linux makes a missing folder for root); Windows has no such mode
  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
    'makes again an empty folder the person cannot write into',
    () => {
      mkdirSync(join(root, PERSONAL_FOLDER));
      chmodSync(join(root, PERSONAL_FOLDER), 0o555);
      ensurePersonalFolder(root);
      writeFileSync(join(root, PERSON_SETTINGS_PATH), '{}');
      expect(read(PERSON_SETTINGS_PATH)).toBe('{}');
    },
  );

  // the update writes the .gitignore lines before it makes the folder again: a folder it cannot write is left for that
  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
    "leaves the folder's .gitignore to the step that makes the folder again, in the update's order",
    () => {
      mkdirSync(join(root, PERSONAL_FOLDER));
      chmodSync(join(root, PERSONAL_FOLDER), 0o555);
      expect(() => ignorePersonalFiles(root)).not.toThrow();
      ensurePersonalFolder(root);
      expect(readdirSync(join(root, PERSONAL_FOLDER))).toEqual(['.gitignore']);
    },
  );
});
