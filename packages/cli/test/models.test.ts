import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { currentMode, saveMode } from '../src/models.ts';

let root: string;
const team = () => join(root, '.orbito/settings.json');
const personal = () => join(root, '.orbito/settings.local.json');

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'orbito-models-'));
  mkdirSync(join(root, '.orbito'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('orbito models --team', () => {
  it("sets the team's mode and keeps the board's switches and what a newer Orbito wrote", () => {
    writeFileSync(team(), '{ "handoverStages": true, "workStatus": true, "lock": { "by": "admin" } }');

    saveMode(root, 'high', true);

    expect(JSON.parse(readFileSync(team(), 'utf8'))).toEqual({
      handoverStages: true,
      workStatus: true,
      lock: { by: 'admin' },
      models: 'high',
    });
    expect(currentMode(root)).toEqual({ mode: 'high', source: 'team' });
  });

  it('refuses a file with a merge conflict and leaves it as it was, so the switches are not lost', () => {
    const broken = '<<<<<<< HEAD\n{ "handoverStages": true }\n=======\n{ "workStatus": true }\n>>>>>>> other\n';

    writeFileSync(team(), broken);

    expect(() => saveMode(root, 'high', true)).toThrow(/cannot be read/);
    expect(readFileSync(team(), 'utf8')).toBe(broken);
  });

  it('refuses a file that is not a JSON object', () => {
    writeFileSync(team(), '["handoverStages"]');

    expect(() => saveMode(root, 'high', true)).toThrow(/not a JSON object/);
    expect(readFileSync(team(), 'utf8')).toBe('["handoverStages"]');
  });

  it('creates the file when there is none, and does not write through a link', () => {
    saveMode(root, 'optimal', true);
    expect(JSON.parse(readFileSync(team(), 'utf8'))).toEqual({ models: 'optimal' });

    const outside = mkdtempSync(join(tmpdir(), 'orbito-models-outside-'));

    try {
      rmSync(join(root, '.orbito'), { recursive: true });
      // a junction on Windows (no special rights needed), a symbolic link elsewhere
      symlinkSync(outside, join(root, '.orbito'), 'junction');

      expect(() => saveMode(root, 'high', true)).toThrow(/link/);
      expect(() => saveMode(root, 'high')).toThrow(/link/);
    } finally {
      rmSync(join(root, '.orbito'), { recursive: true, force: true });
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it("keeps a person's own choice in their own file, as it was", () => {
    saveMode(root, 'high');

    expect(JSON.parse(readFileSync(personal(), 'utf8'))).toEqual({ models: 'high' });
  });
});
