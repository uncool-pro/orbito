import { describe, expect, it } from 'vitest';

import {
  changePersonSettings,
  changeTeamSettings,
  DEFAULT_TEAM_SETTINGS,
  MODEL_SETTINGS_PATH,
  parseModelChoice,
  parsePersonSettings,
  parseTeamSettings,
  PERSON_SETTINGS_PATH,
  ROLES,
  setModelMode,
  TEAM_SETTINGS_PATH,
} from '../src';

describe('the team settings', () => {
  it('start with both switches off, for a missing file and for one that is not an object', () => {
    for (const raw of [undefined, null, 'x', [], 3, {}]) expect(parseTeamSettings(raw)).toEqual(DEFAULT_TEAM_SETTINGS);
    expect(DEFAULT_TEAM_SETTINGS).toEqual({ handoverStages: false, workStatus: false, reviewStages: false });
  });

  it('read the switches only when they are exactly true, and the model mode only when it is one Orbito knows', () => {
    expect(parseTeamSettings({ handoverStages: true, workStatus: 'yes', models: 'high' })).toEqual({
      handoverStages: true,
      workStatus: false,
      reviewStages: false,
      models: 'high',
    });
    expect(parseTeamSettings({ models: 'turbo' })).toEqual(DEFAULT_TEAM_SETTINGS);
  });

  it('skip a field a newer Orbito wrote', () => {
    expect(parseTeamSettings({ workStatus: true, lock: { admin: 'x' } })).toEqual({
      handoverStages: false,
      workStatus: true,
      reviewStages: false,
    });
  });

  it('change only the two switches and keep everything else in the file as it was', () => {
    const raw = { models: 'high', lock: { admin: 'x' }, workStatus: true };
    const result = changeTeamSettings(raw, { handoverStages: true });

    expect(result).toEqual({ raw: { models: 'high', lock: { admin: 'x' }, workStatus: true, handoverStages: true } });
    // the input is not changed in place
    expect(raw).toEqual({ models: 'high', lock: { admin: 'x' }, workStatus: true });
  });

  it('refuse a value that is not true or false, and a change that sets nothing', () => {
    expect(changeTeamSettings({}, { workStatus: 'on' })).toEqual({ error: 'workStatus must be true or false' });
    expect(changeTeamSettings({}, {})).toMatchObject({ error: expect.stringContaining('nothing to change') });
    // a field this change does not name is not set through it
    expect(changeTeamSettings({}, { models: 'high' } as never)).toMatchObject({ error: expect.any(String) });
  });
});

describe('the model mode in the team settings', () => {
  it('sets the mode and keeps every other field', () => {
    expect(setModelMode({ workStatus: true, lock: 1 }, 'high')).toEqual({
      raw: { workStatus: true, lock: 1, models: 'high' },
    });
  });

  it('refuses a file that is not an object, and a mode that is not one, instead of replacing the content', () => {
    expect(setModelMode([], 'high')).toMatchObject({ error: 'the file is not a JSON object', unusable: true });
    expect(setModelMode(null, 'high')).toMatchObject({ error: 'the file is not a JSON object', unusable: true });
    expect(setModelMode({}, 'fast')).toEqual({ error: 'the model mode must be optimal or high' });
  });
});

describe("one person's settings", () => {
  it('read a name and a role, and nothing that is not one', () => {
    expect(parsePersonSettings({ name: '  Ola Kowal ', role: 'ui' })).toEqual({ name: 'Ola Kowal', role: 'ui' });
    expect(parsePersonSettings({ name: 3, role: 'boss' })).toEqual({});
    expect(parsePersonSettings({ name: 'a\nb' })).toEqual({});
    expect(parsePersonSettings(null)).toEqual({});
    expect(ROLES).toEqual(['dev', 'ux', 'ui', 'pm']);
  });

  it('set the name and the role, take them away with an empty name or null, and keep other fields', () => {
    const set = changePersonSettings({ theme: 'dark' }, { name: ' Ola ', role: 'ux' });

    expect(set).toEqual({ raw: { theme: 'dark', name: 'Ola', role: 'ux' } });
    expect(changePersonSettings((set as { raw: object }).raw, { name: '', role: null })).toEqual({
      raw: { theme: 'dark' },
    });
  });

  it('refuse a role that is not one, a name that is not one short line, and an empty change', () => {
    expect(changePersonSettings({}, { role: 'boss' })).toEqual({ error: 'role must be one of: dev, ux, ui, pm' });
    expect(changePersonSettings({}, { name: 'a\nb' })).toMatchObject({
      error: expect.stringContaining('one short line'),
    });
    expect(changePersonSettings({}, { name: 'x'.repeat(81) })).toMatchObject({ error: expect.any(String) });
    expect(changePersonSettings({}, {})).toMatchObject({ error: expect.stringContaining('nothing to change') });
  });
});

describe("the hints switch in a person's settings", () => {
  it('is read only as true or false, and a missing field is no field', () => {
    expect(parsePersonSettings({ prototypeHints: false })).toEqual({ prototypeHints: false });
    expect(parsePersonSettings({ prototypeHints: true })).toEqual({ prototypeHints: true });
    expect(parsePersonSettings({ prototypeHints: 'no' })).toEqual({});
    expect(parsePersonSettings({})).toEqual({});
  });

  it('is set alone, taken away with null, and refused when it is not true or false', () => {
    const off = changePersonSettings({ name: 'Ola', theme: 'dark' }, { prototypeHints: false });

    expect(off).toEqual({ raw: { name: 'Ola', theme: 'dark', prototypeHints: false } });
    expect(changePersonSettings((off as { raw: object }).raw, { prototypeHints: null })).toEqual({
      raw: { name: 'Ola', theme: 'dark' },
    });
    expect(changePersonSettings({}, { prototypeHints: 'off' })).toEqual({
      error: 'prototypeHints must be true or false',
    });
  });
});

describe('where the settings live', () => {
  it('the team in the repository, the person on this computer', () => {
    expect(TEAM_SETTINGS_PATH).toBe('.orbito/settings.json');
    expect(PERSON_SETTINGS_PATH).toBe('.orbito/local/settings.json');
  });

  it("a person's model mode is in their own folder, in a file apart from their name and role", () => {
    expect(MODEL_SETTINGS_PATH).toBe('.orbito/local/models.json');
    expect(MODEL_SETTINGS_PATH).not.toBe(PERSON_SETTINGS_PATH);
  });
});

describe("a person's model mode", () => {
  it('is read only when it is one Orbito knows, from anything that can be in the file', () => {
    expect(parseModelChoice({ models: 'high' })).toBe('high');
    expect(parseModelChoice({ models: 'optimal', theme: 'dark' })).toBe('optimal');
    for (const raw of [undefined, null, 'x', [], 3, {}, { models: 'turbo' }, { models: 1 }])
      expect(parseModelChoice(raw)).toBeUndefined();
  });

  it('is written by setModelMode, which keeps the other fields and refuses a file that is not an object', () => {
    expect(setModelMode({ theme: 'dark' }, 'high')).toEqual({ raw: { theme: 'dark', models: 'high' } });
    expect(setModelMode({}, 'optimal')).toEqual({ raw: { models: 'optimal' } });
    expect(setModelMode([], 'high')).toMatchObject({ error: expect.any(String) });
    expect(setModelMode({}, 'turbo')).toMatchObject({ error: expect.any(String) });
  });
});

describe('a file that is JSON but not an object', () => {
  it('is refused by every writer, never read as empty and overwritten', () => {
    for (const value of ['just a string', 42, true, [1, 2], null]) {
      expect(changeTeamSettings(value, { workStatus: true })).toMatchObject({ unusable: true });
      expect(changePersonSettings(value, { name: 'Ola' })).toMatchObject({ unusable: true });
      expect(setModelMode(value, 'high')).toMatchObject({ unusable: true });
    }
  });
});
