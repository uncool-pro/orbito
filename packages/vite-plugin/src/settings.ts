// The settings files and nothing else (format and meaning in core/src/settings.ts):
//   `.orbito/local/settings.json`  one person's name and role: this computer only, never in git
//   `.orbito/settings.json`        what the team shares, saved in the repository
//   `.orbito/settings.local.json`  the older personal file: one person's model mode (`orbito models`, the switch on the board)
// Reading never throws. Writing changes only the fields the board may set; whatever else is in the file (the model mode, a
// field a newer Orbito wrote) stays as it is. In a container the files are mounted on their own and writable, so a file
// is written in place, never replaced by a rename.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import {
  changePersonSettings,
  changeTeamSettings,
  isModelMode,
  MODEL_SETTINGS_PATH,
  parseModelChoice,
  parsePersonSettings,
  parseTeamSettings,
  PERSON_SETTINGS_PATH,
  modeInUse,
  setModelMode,
  TEAM_SETTINGS_PATH,
} from '@uncool-pro/orbito-core';
import type {
  ModeChoices,
  PersonChange,
  PersonSettings,
  SettingsResult,
  TeamChange,
  TeamSettings,
} from '@uncool-pro/orbito-core';

import { RequestError } from './errors.ts';
import { readablePath, writablePath } from './files.ts';

export type SettingsChange = { scope?: unknown; set?: unknown };
export type SettingsState = { team: TeamSettings; local: PersonSettings; models: ModeChoices };

const CONFLICT = /^(<{7}|>{7}|={7})( |$)/m;

/**
 * The parsed content of a settings file: `{}` for a missing, empty or link file (a link is never read, see
 * `writablePath`), `null` for one that cannot be read.
 */
const readRaw = (file: string | undefined): unknown => {
  if (!file || !existsSync(file)) return {};
  const text = readFileSync(file, 'utf8');

  if (!text.trim()) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
};

/** The model mode people chose, apart from the rest of the settings: what `resolveMode` (core) works the mode in use out from. */
export const readModelChoices = (root: string): ModeChoices => {
  const personal = parseModelChoice(readRaw(readablePath(root, MODEL_SETTINGS_PATH)));
  const env = process.env.ORBITO_MODELS;

  return { ...(personal ? { personal } : {}), ...(isModelMode(env) ? { env } : {}) };
};

/** The files, as the board uses them (a file that cannot be read counts as empty here; saving refuses it). */
export const readSettings = (root: string): SettingsState => ({
  team: parseTeamSettings(readRaw(readablePath(root, TEAM_SETTINGS_PATH))),
  local: parsePersonSettings(readRaw(readablePath(root, PERSON_SETTINGS_PATH))),
  models: readModelChoices(root),
});

/** The mode in use on this computer and where it comes from: `ORBITO_MODELS` → this person's file → the team's default → optimal. */
export const modeOf = (root: string) => {
  const { team, models } = readSettings(root);

  return modeInUse(models, team.models);
};

const PATHS = { team: TEAM_SETTINGS_PATH, local: PERSON_SETTINGS_PATH, models: MODEL_SETTINGS_PATH } as const;

/**
 * Changes one of the files, the one `scope` names (`team`, `local` or `models`: the person's own model mode), and returns
 * them as they stand. Refused,
 * with a message for the person: another scope (400), a value the board may not set (400), a path that is not inside
 * the project once links are followed (403), a file that cannot be read, e.g. a merge conflict (409: writing would lose
 * what is in it).
 */
export const saveSettings = (root: string, { scope, set }: SettingsChange): SettingsState => {
  if (scope !== 'local' && scope !== 'team' && scope !== 'models')
    throw new RequestError('scope must be local, team or models');
  if (!set || typeof set !== 'object' || Array.isArray(set)) throw new RequestError('set must be an object');
  const path = PATHS[scope];
  // the file and the folders on the way are the project's own, also once links are followed (a broken link included):
  // nothing is written through a link out
  const file = writablePath(root, path);
  const folder = dirname(file);
  const raw = readRaw(file);

  // the model mode is written into whatever object is there: a file that is something else is not overwritten
  const unusable = scope === 'models' && (typeof raw !== 'object' || raw === null);

  if (raw === null || unusable || (existsSync(file) && CONFLICT.test(readFileSync(file, 'utf8'))) || Array.isArray(raw))
    throw new RequestError(`${path} cannot be read: fix the file (is there a merge conflict?), then try again`, 409);
  const result: SettingsResult =
    scope === 'team'
      ? changeTeamSettings(raw, set as TeamChange)
      : scope === 'models'
        ? setModelMode(raw, (set as { models?: unknown }).models)
        : changePersonSettings(raw, set as PersonChange);

  if ('error' in result) throw new RequestError(result.error);
  const text = `${JSON.stringify(result.raw, null, 2)}\n`;

  if (!existsSync(file) || readFileSync(file, 'utf8') !== text) {
    try {
      mkdirSync(folder, { recursive: true });
      writeFileSync(file, text);
    } catch (e) {
      // a project in Docker made before the settings files were mounted: the folder is read-only there
      if (e instanceof Error && 'code' in e && (e.code === 'EROFS' || e.code === 'EACCES'))
        throw new RequestError(
          'This file is read-only here. In Docker, add the settings lines to compose.yaml (see UPGRADE_NOTES.md)',
          409,
        );
      throw e;
    }
  }

  return readSettings(root);
};
