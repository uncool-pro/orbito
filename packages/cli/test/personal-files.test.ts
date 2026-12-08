import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { MODEL_SETTINGS_PATH, PERSONAL_SATELLITES, TEAM_SETTINGS_PATH } from '@uncool-pro/orbito-core';

import { hasConflict, readJsonForWrite, readJsonState, readProjectJson, readProjectText } from '../src/files.ts';
import { ensureMountedFiles } from '../src/install.ts';
import { LOCAL_SETTINGS, readManaged } from '../src/manifest.ts';
import { currentMode, saveMode, TEAM_SETTINGS } from '../src/models.ts';
import { readPersonal } from '../src/shelf.ts';
import { updateProject } from '../src/update.ts';

let base: string;
let root: string;

const put = (rel: string, text: string) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
};

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'orbito-personal-cli-'));
  root = join(base, 'project');
  mkdirSync(join(root, '.orbito'), { recursive: true });
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe('the paths written twice are the same path', () => {
  it('the CLI and core name the settings files alike', () => {
    expect(TEAM_SETTINGS).toBe(TEAM_SETTINGS_PATH);
    expect(LOCAL_SETTINGS).toBe(MODEL_SETTINGS_PATH);
  });
});

describe('reading a JSON file for a write', () => {
  it('knows a missing file, an empty one, a folder, a conflict and text that is not JSON', () => {
    put('.orbito/empty.json', '  \n');
    put('.orbito/conflict.json', '<<<<<<< HEAD\n{}\n=======\n{}\n>>>>>>> x\n');
    put('.orbito/broken.json', '{ nope');
    put('.orbito/value.json', '"text"');
    mkdirSync(join(root, '.orbito/folder.json'));

    expect(readJsonState(join(root, '.orbito/nothing.json'))).toEqual({ state: 'missing' });
    expect(readJsonState(join(root, '.orbito/empty.json'))).toEqual({ state: 'ok', raw: {} });
    expect(readJsonState(join(root, '.orbito/folder.json'))).toEqual({ state: 'not-a-file' });
    expect(readJsonState(join(root, '.orbito/conflict.json'))).toEqual({ state: 'unreadable' });
    expect(readJsonState(join(root, '.orbito/broken.json'))).toEqual({ state: 'unreadable' });
    // valid JSON that is not an object is the caller's to judge
    expect(readJsonState(join(root, '.orbito/value.json'))).toEqual({ state: 'ok', raw: 'text' });
    expect(hasConflict('a\n=======\nb')).toBe(true);
    expect(hasConflict('a = b')).toBe(false);
  });

  it('hands a writer the content, or says why not', () => {
    put('.orbito/a.json', '{ "x": 1 }');
    mkdirSync(join(root, '.orbito/folder.json'));
    put('.orbito/conflict.json', '=======\n');

    expect(readJsonForWrite(root, '.orbito/a.json')).toMatchObject({ raw: { x: 1 }, exists: true });
    expect(readJsonForWrite(root, '.orbito/new.json')).toMatchObject({ raw: {}, exists: false });
    expect(readJsonForWrite(root, '.orbito/folder.json')).toMatchObject({ refused: 'not-a-file' });
    expect(readJsonForWrite(root, '.orbito/conflict.json')).toMatchObject({ refused: 'unreadable' });
    expect(readJsonForWrite(root, '../outside.json')).toMatchObject({ refused: 'outside' });
  });

  it('reads project text and JSON that reaches the board only from a regular file', () => {
    put('.orbito/process.md', '# process');
    mkdirSync(join(root, '.orbito/models.json'));

    expect(readProjectText(root, '.orbito/process.md')).toBe('# process');
    expect(readProjectText(root, '.orbito/missing.md')).toBeNull();
    expect(readProjectText(root, '../elsewhere.md')).toBeNull();
    expect(readProjectJson(root, '.orbito/models.json', 'fallback')).toBe('fallback');
  });
});

describe('readers that used to throw on a folder in a file place', () => {
  it('reading the personal satellites file, the managed lists and the model mode does not throw', () => {
    mkdirSync(join(root, PERSONAL_SATELLITES), { recursive: true });
    mkdirSync(join(root, '.orbito/managed.json'), { recursive: true });
    mkdirSync(join(root, LOCAL_SETTINGS), { recursive: true });
    mkdirSync(join(root, TEAM_SETTINGS), { recursive: true });

    const { personal, warnings } = readPersonal(root);

    expect(personal).toBeNull();
    expect(warnings.join()).toMatch(/is a folder, not a file/);
    expect(readManaged(root)).toEqual({});
    expect(currentMode(root)).toEqual({ mode: 'optimal', source: 'default' });
  });

  it('orbito models refuses to write over a folder, with the fix', () => {
    mkdirSync(join(root, LOCAL_SETTINGS));

    expect(() => saveMode(root, 'high')).toThrow(/is a folder, not a file.*orbito update/);
  });
});

describe('the update puts the file where Docker made an empty folder', () => {
  it('replaces an empty folder at a mounted file with the file, and leaves a folder with files in it alone', () => {
    mkdirSync(join(root, '.orbito/settings.local.json'));
    mkdirSync(join(root, '.orbito/local/settings.json'), { recursive: true });
    ensureMountedFiles(root);

    expect(readFileSync(join(root, '.orbito/settings.local.json'), 'utf8')).toBe('{}\n');
    expect(readFileSync(join(root, '.orbito/local/settings.json'), 'utf8')).toBe('{}\n');

    rmSync(join(root, '.orbito/settings.json'));
    mkdirSync(join(root, '.orbito/settings.json'));
    writeFileSync(join(root, '.orbito/settings.json/keep.txt'), 'mine');
    expect(() => ensureMountedFiles(root)).toThrow(/is a folder with files in it/);
    expect(readFileSync(join(root, '.orbito/settings.json/keep.txt'), 'utf8')).toBe('mine');
  });
});

describe('the update names the migration guides a project needs', () => {
  it('prints the line for a guide newer than the version that last updated the project', () => {
    const tool = join(base, 'orbito');
    const guide = 'satellites/orbit/skills/orbito-workspace/migrations/0.9.3.md';
    const at = (rel: string, text: string) => {
      mkdirSync(dirname(join(tool, rel)), { recursive: true });
      writeFileSync(join(tool, rel), text);
    };

    at('package.json', '{ "version": "0.9.4" }');
    at('satellites/orbit/satellite.json', JSON.stringify({ id: 'orbit', title: 'orbit', always: true }));
    at('satellites/orbit/models.json', '{}');
    at(guide, '# 0.9.3');
    put('package.json', '{}');
    const run = () => updateProject({ root, tool, install: false, today: '2026-12-08' });

    run();
    // the project was last updated by an older Orbito
    put('.orbito/project.json', '{ "schema": 1, "orbito": "0.9.2", "format": 1 }');
    const { warnings } = run();

    expect(warnings.join('\n')).toMatch(
      /ask your AI to go through \.claude\/skills\/orbito-workspace\/migrations\/0\.9\.3\.md/,
    );
    // once the project is current, the line is gone
    expect(run().warnings.join('\n')).not.toMatch(/migrations\/0\.9\.3\.md/);
  });
});
