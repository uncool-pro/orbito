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

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RequestError } from '../src/errors.ts';
import { MODEL_SETTINGS_PATH } from '@uncool-pro/orbito-core';

import { modeOf, readSettings, saveSettings } from '../src/settings.ts';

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
    expect(readSettings(root)).toEqual({
      team: { handoverStages: false, workStatus: false, reviewStages: false },
      local: {},
      models: {},
    });
  });

  it('reads both files, and treats one that cannot be read as empty', () => {
    mkdirSync(join(root, '.orbito/local'), { recursive: true });
    writeFileSync(team(), '{ "handoverStages": true, "models": "high" }');
    writeFileSync(person(), '<<<<<<< HEAD\n{}\n=======\n{}\n>>>>>>> x\n');

    expect(readSettings(root)).toEqual({
      team: { handoverStages: true, workStatus: false, reviewStages: false, models: 'high' },
      local: {},
      models: {},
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

    expect(saved.team).toEqual({ handoverStages: true, workStatus: false, reviewStages: false, models: 'high' });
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

describe("a person's model mode", () => {
  const mine = () => join(root, '.orbito/local/models.json');
  const old = () => join(root, '.orbito/settings.local.json');

  afterEach(() => vi.unstubAllEnvs());

  it("lives in the person's folder", () => {
    expect(MODEL_SETTINGS_PATH).toBe('.orbito/local/models.json');
  });

  it('is written to that file only, keeping what else is in it, and read back', () => {
    mkdirSync(join(root, '.orbito/local'), { recursive: true });
    writeFileSync(mine(), '{ "models": "optimal", "theme": "dark" }');

    const saved = saveSettings(root, { scope: 'models', set: { models: 'high' } });

    expect(saved.models).toEqual({ personal: 'high' });
    expect(json(mine())).toEqual({ models: 'high', theme: 'dark' });
    expect(files(root)).toEqual(['.orbito/local/models.json']);
  });

  it('creates the file, and its folder, when there is none, and touches neither of the other two', () => {
    saveSettings(root, { scope: 'models', set: { models: 'high' } });
    expect(json(mine())).toEqual({ models: 'high' });
    expect(existsSync(team())).toBe(false);
    expect(existsSync(person())).toBe(false);
  });

  it('refuses a mode Orbito does not know, a request that names no mode, and a file it cannot read (409)', () => {
    expect(() => saveSettings(root, { scope: 'models', set: { models: 'turbo' } })).toThrow(/optimal or high/);
    expect(() => saveSettings(root, { scope: 'models', set: {} })).toThrow(/optimal or high/);
    expect(files(root)).toEqual([]);
    mkdirSync(join(root, '.orbito/local'), { recursive: true });
    for (const broken of ['<<<<<<< HEAD\n{}\n=======\n{}\n>>>>>>> x\n', '[]', '"high"', '{ not json']) {
      writeFileSync(mine(), broken);
      let error: (Error & { code?: number }) | undefined;

      try {
        saveSettings(root, { scope: 'models', set: { models: 'high' } });
      } catch (e) {
        error = e as Error & { code?: number };
      }
      expect(error?.code).toBe(409);
      expect(error?.message).toMatch(/cannot be read/);
      expect(readFileSync(mine(), 'utf8')).toBe(broken);
    }
  });

  it('is worked out as the command line does: the environment, then this person, then the team, then optimal', () => {
    mkdirSync(join(root, '.orbito/local'), { recursive: true });
    expect(modeOf(root)).toEqual({ mode: 'optimal', source: 'default' });
    writeFileSync(team(), '{ "models": "high" }');
    expect(modeOf(root)).toEqual({ mode: 'high', source: 'team' });
    writeFileSync(mine(), '{ "models": "optimal" }');
    expect(modeOf(root)).toEqual({ mode: 'optimal', source: 'local' });
    vi.stubEnv('ORBITO_MODELS', 'high');
    expect(modeOf(root)).toEqual({ mode: 'high', source: 'env' });
    expect(readSettings(root).models).toEqual({ personal: 'optimal', env: 'high' });
    vi.stubEnv('ORBITO_MODELS', 'turbo');
    expect(readSettings(root).models).toEqual({ personal: 'optimal' });
  });

  it('in a project not updated yet, reads the old file and writes only the new one, starting from what the old one says', () => {
    mkdirSync(join(root, '.orbito'));
    writeFileSync(old(), '{ "models": "high", "theme": "dark" }');
    expect(readSettings(root).models).toEqual({ personal: 'high' });
    expect(modeOf(root)).toEqual({ mode: 'high', source: 'local' });

    saveSettings(root, { scope: 'models', set: { models: 'optimal' } });
    expect(json(mine())).toEqual({ models: 'optimal', theme: 'dark' });
    // the old file is left for the update to tidy, and no longer counts
    expect(readFileSync(old(), 'utf8')).toBe('{ "models": "high", "theme": "dark" }');
    expect(modeOf(root)).toEqual({ mode: 'optimal', source: 'local' });
  });

  it('the new file wins over the old one, and an old file it cannot read stops a save before anything is written', () => {
    mkdirSync(join(root, '.orbito/local'), { recursive: true });
    writeFileSync(old(), '{ "models": "high" }');
    writeFileSync(mine(), '{ "models": "optimal" }');
    expect(readSettings(root).models).toEqual({ personal: 'optimal' });

    rmSync(mine());
    writeFileSync(old(), '{ nope');
    expect(() => saveSettings(root, { scope: 'models', set: { models: 'high' } })).toThrow(
      /\.orbito\/settings\.local\.json cannot be read/,
    );
    expect(existsSync(mine())).toBe(false);
  });

  it('never reads or starts from an old file that is a link', () => {
    const outside = mkdtempSync(join(tmpdir(), 'orbito-outside-'));

    try {
      // a junction on Windows (no special rights needed), a symbolic link elsewhere: the old file leads out
      mkdirSync(join(root, '.orbito'));
      symlinkSync(outside, old(), 'junction');
      expect(readSettings(root).models).toEqual({});
      expect(() => saveSettings(root, { scope: 'models', set: { models: 'optimal' } })).toThrow(/a link/);
      expect(existsSync(mine())).toBe(false);
      expect(readdirSync(outside)).toEqual([]);
    } finally {
      rmSync(old(), { recursive: true, force: true });
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('never reads the mode from a file that sits behind a link', () => {
    const outside = mkdtempSync(join(tmpdir(), 'orbito-outside-'));

    try {
      writeFileSync(join(outside, 'settings.local.json'), '{ "models": "high" }');
      mkdirSync(join(outside, 'local'));
      writeFileSync(join(outside, 'local/models.json'), '{ "models": "high" }');
      symlinkSync(outside, join(root, '.orbito'), 'junction');

      expect(readSettings(root).models).toEqual({});
      expect(modeOf(root)).toEqual({ mode: 'optimal', source: 'default' });
    } finally {
      rmSync(join(root, '.orbito'), { recursive: true, force: true });
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('never writes through a folder link or a broken link on the way to the file', () => {
    const outside = mkdtempSync(join(tmpdir(), 'orbito-outside-'));

    try {
      // .orbito itself is a link to a folder outside: nothing is written there
      symlinkSync(outside, join(root, '.orbito'), 'junction');
      expect(() => saveSettings(root, { scope: 'models', set: { models: 'high' } })).toThrow(/a link/);
      expect(readdirSync(outside)).toEqual([]);
      rmSync(join(root, '.orbito'), { recursive: true, force: true });
      // and the file itself is a link that leads nowhere
      mkdirSync(join(root, '.orbito/local'), { recursive: true });
      symlinkSync(join(outside, 'not-there.json'), mine(), 'junction');
      expect(() => saveSettings(root, { scope: 'models', set: { models: 'high' } })).toThrow(/a link/);
      expect(existsSync(join(outside, 'not-there.json'))).toBe(false);
    } finally {
      rmSync(join(root, '.orbito'), { recursive: true, force: true });
      rmSync(outside, { recursive: true, force: true });
    }
  });
});
