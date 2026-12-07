// The two settings files and nothing else (format and meaning in core/src/settings.ts):
//   `.orbito/local/settings.json`  one person's name and role: this computer only, never in git
//   `.orbito/settings.json`        what the team shares, saved in the repository
// Reading never throws. Writing changes only the fields the board may set; whatever else is in the file (the model mode, a
// field a newer Orbito wrote) stays as it is. In a container both files are mounted on their own and writable, so a file
// is written in place, never replaced by a rename.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import {
  changePersonSettings,
  changeTeamSettings,
  parsePersonSettings,
  parseTeamSettings,
  PERSON_SETTINGS_PATH,
  TEAM_SETTINGS_PATH,
} from '@uncool-pro/orbito-core';
import type { PersonChange, PersonSettings, TeamChange, TeamSettings } from '@uncool-pro/orbito-core';

import { RequestError } from './errors.ts';
import { inside, insideForReal } from './files.ts';

export type SettingsChange = { scope?: unknown; set?: unknown };
export type SettingsState = { team: TeamSettings; local: PersonSettings };

const CONFLICT = /^(<{7}|>{7}|={7})( |$)/m;

/** The parsed content of a settings file: `{}` for a missing or empty one, `null` for one that cannot be read. */
const readRaw = (file: string): unknown => {
  if (!existsSync(file)) return {};
  const text = readFileSync(file, 'utf8');

  if (!text.trim()) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
};

/** Both files, as the board uses them (a file that cannot be read counts as empty here; saving refuses it). */
export const readSettings = (root: string): SettingsState => ({
  team: parseTeamSettings(readRaw(resolve(root, TEAM_SETTINGS_PATH))),
  local: parsePersonSettings(readRaw(resolve(root, PERSON_SETTINGS_PATH))),
});

/**
 * Changes one of the two files, the one `scope` names (`team` or `local`), and returns both as they stand. Refused,
 * with a message for the person: another scope (400), a value the board may not set (400), a path that is not inside
 * the project once links are followed (403), a file that cannot be read, e.g. a merge conflict (409: writing would lose
 * what is in it).
 */
export const saveSettings = (root: string, { scope, set }: SettingsChange): SettingsState => {
  if (scope !== 'local' && scope !== 'team') throw new RequestError('scope must be local or team');
  if (!set || typeof set !== 'object' || Array.isArray(set)) throw new RequestError('set must be an object');
  const path = scope === 'team' ? TEAM_SETTINGS_PATH : PERSON_SETTINGS_PATH;
  const file = resolve(root, path);
  const folder = dirname(file);

  // the file and the folders on the way are the project's own, also once links are followed: nothing is written through a link out
  if (!inside(root, file)) throw new RequestError(`${path} is not inside the project`, 403);
  for (const dir of [resolve(root, '.orbito'), folder])
    if (existsSync(dir) && !insideForReal(root, dir)) throw new RequestError(`${path} is not inside the project`, 403);
  if (existsSync(file) && !insideForReal(root, file)) throw new RequestError(`${path} is not inside the project`, 403);
  const raw = readRaw(file);

  if (raw === null || (existsSync(file) && CONFLICT.test(readFileSync(file, 'utf8'))) || Array.isArray(raw))
    throw new RequestError(`${path} cannot be read: fix the file (is there a merge conflict?), then try again`, 409);
  const result =
    scope === 'team' ? changeTeamSettings(raw, set as TeamChange) : changePersonSettings(raw, set as PersonChange);

  if ('error' in result) throw new RequestError(result.error);
  const text = `${JSON.stringify(result.raw, null, 2)}\n`;

  if (!existsSync(file) || readFileSync(file, 'utf8') !== text) {
    mkdirSync(folder, { recursive: true });
    writeFileSync(file, text);
  }

  return readSettings(root);
};
