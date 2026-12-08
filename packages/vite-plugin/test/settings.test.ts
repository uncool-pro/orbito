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

import { RequestError } from '../src/errors.ts';
import { readSettings, saveSettings } from '../src/settings.ts';

let root: string;
const team = () => join(root, '.orbito/settings.json');
const person = () => join(root, '.orbito/local/settings.json');
const json = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? files(join(dir, d.name)).map((f) => `${d.name}/${f}`) : [d.name],
  );

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'orbito-settings-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('reading the settings', () => {
  it('gives the defaults for a project that has neither file', () => {
    expect(readSettings(root)).toEqual({ team: { handoverStages: false, workStatus: false }, local: {} });
  });

  it('reads both files, and treats one that cannot be read as empty', () => {
    mkdirSync(join(root, '.orbito/local'), { recursive: true });
    writeFileSync(team(), '{ "handoverStages": true, "models": "high" }');
    writeFileSync(person(), '<<<<<<< HEAD\n{}\n=======\n{}\n>>>>>>> x\n');

    expect(readSettings(root)).toEqual({
      team: { handoverStages: true, workStatus: false, models: 'high' },
      local: {},
    });
  });
});

describe('saving the settings', () => {
  it("writes the person's own file, creating its folder, and not the team's", () => {
    const saved = saveSettings(root, { scope: 'local', set: { name: 'Ola', role: 'ui' } });

    expect(saved.local).toEqual({ name: 'Ola', role: 'ui' });
    expect(json(person())).toEqual({ name: 'Ola', role: 'ui' });
    expect(files(root)).toEqual(['.orbito/local/settings.json']);
    expect(existsSync(team())).toBe(false);
  });

  it("writes the team's file and keeps the model mode and what a newer Orbito wrote", () => {
    mkdirSync(join(root, '.orbito'));
    writeFileSync(team(), '{ "models": "high", "lock": { "by": "admin" } }');

    const saved = saveSettings(root, { scope: 'team', set: { handoverStages: true } });

    expect(saved.team).toEqual({ handoverStages: true, workStatus: false, models: 'high' });
    expect(json(team())).toEqual({ models: 'high', lock: { by: 'admin' }, handoverStages: true });
    expect(existsSync(person())).toBe(false);
  });

  it('writes in place, so a file mounted on its own in a container stays that file', () => {
    mkdirSync(join(root, '.orbito'));
    writeFileSync(team(), '{}\n');
    const before = readFileSync(team(), 'utf8');

    saveSettings(root, { scope: 'team', set: { workStatus: true } });
    expect(before).toBe('{}\n');
    expect(readFileSync(team(), 'utf8')).toBe('{\n  "workStatus": true\n}\n');
  });

  it('refuses any other scope, any path of the browser, and a value that is not allowed', () => {
    for (const scope of ['status', '../x', 'comments', undefined, 3]) {
      expect(() => saveSettings(root, { scope, set: { name: 'x' } })).toThrow(RequestError);
    }
    expect(() => saveSettings(root, { scope: 'local', set: { path: '../x' } })).toThrow(/nothing to change/);
    expect(() => saveSettings(root, { scope: 'local', set: { role: 'boss' } })).toThrow(/role must be one of/);
    expect(() => saveSettings(root, { scope: 'team', set: { workStatus: 'on' } })).toThrow(/true or false/);
    expect(() => saveSettings(root, { scope: 'team', set: [] })).toThrow(/set must be an object/);
    expect(files(root)).toEqual([]);
  });

  it('stops before it loses what is in a file it cannot read (a merge conflict), and leaves the file as it was', () => {
    mkdirSync(join(root, '.orbito'));
    const broken = '<<<<<<< HEAD\n{ "workStatus": true }\n=======\n{}\n>>>>>>> other\n';

    writeFileSync(team(), broken);

    expect(() => saveSettings(root, { scope: 'team', set: { handoverStages: true } })).toThrow(/cannot be read/);
    expect(readFileSync(team(), 'utf8')).toBe(broken);
    try {
      saveSettings(root, { scope: 'team', set: { handoverStages: true } });
    } catch (e) {
      expect((e as RequestError).code).toBe(409);
    }
  });

  it('never writes through a link that leads nowhere, which would be filled in outside the project', () => {
    const outside = mkdtempSync(join(tmpdir(), 'orbito-outside-'));

    try {
      mkdirSync(join(root, '.orbito'));
      symlinkSync(join(outside, 'not-there'), join(root, '.orbito/local'), 'junction');

      expect(() => saveSettings(root, { scope: 'local', set: { name: 'Ola' } })).toThrow(/a link/);
      expect(existsSync(join(outside, 'not-there'))).toBe(false);
    } finally {
      rmSync(join(root, '.orbito/local'), { recursive: true, force: true });
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('never reads a settings file that sits behind a link', () => {
    const outside = mkdtempSync(join(tmpdir(), 'orbito-outside-'));

    try {
      writeFileSync(join(outside, 'settings.json'), '{ "workStatus": true }');
      symlinkSync(outside, join(root, '.orbito'), 'junction');

      expect(readSettings(root).team.workStatus).toBe(false);
    } finally {
      rmSync(join(root, '.orbito'), { recursive: true, force: true });
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('never writes through a link that leaves the project', () => {
    const outside = mkdtempSync(join(tmpdir(), 'orbito-outside-'));

    try {
      mkdirSync(join(root, '.orbito'));
      // a junction on Windows (no special rights needed), a symbolic link elsewhere
      symlinkSync(outside, join(root, '.orbito/local'), 'junction');

      expect(() => saveSettings(root, { scope: 'local', set: { name: 'Ola' } })).toThrow(/a link/);
      expect(readdirSync(outside)).toEqual([]);
    } finally {
      rmSync(join(root, '.orbito/local'), { recursive: true, force: true });
      rmSync(outside, { recursive: true, force: true });
    }
  });
});
