// The settings files and nothing else (format and meaning in core/src/settings.ts):
//   `.orbito/local/settings.json`  one person's name and role: this computer only, never in git
//   `.orbito/settings.json`        what the team shares, saved in the repository
//   `.orbito/local/models.json`    one person's model mode (`orbito models`, the switch on the board)
// Reading never throws. Writing changes only the fields the board may set; whatever else is in the file (the model mode, a
// field a newer Orbito wrote) stays as it is. In a container the team's file is mounted on its own and writable, so it
// is written in place, never replaced by a rename (the person's folder is mounted as a folder). A project not updated yet
// keeps the model mode in its old place: read from there while the new file is not there, written only to the new one.
import { accessSync, constants, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import {
  changePersonSettings,
  changeTeamSettings,
  isModelMode,
  MODEL_SETTINGS_PATH,
  parseModelChoice,
  parsePersonSettings,
  parseTeamSettings,
  PERSON_SETTINGS_PATH,
  PERSONAL_FOLDER,
  PERSONAL_SATELLITES,
  modeInUse,
  setModelMode,
  STATUS_PATH,
  TEAM_SETTINGS_PATH,
} from '@uncool-pro/orbito-core';
import type {
  ModeChoices,
  ProjectProblem,
  PersonChange,
  PersonSettings,
  SettingsResult,
  TeamChange,
  TeamSettings,
} from '@uncool-pro/orbito-core';

import { personalSource } from '@uncool-pro/orbito-cli/personal';

import { RequestError } from './errors.ts';
import { notAFileHint, notFiles, readablePath, readForWrite, readJsonState } from './files.ts';

export type SettingsChange = { scope?: unknown; set?: unknown };
export type SettingsState = { team: TeamSettings; local: PersonSettings; models: ModeChoices };

/**
 * The parsed content of a settings file: `{}` for a missing, empty, link or not-a-file one (a link is never read, see
 * `writablePath`; a folder where the file belongs is reported by `mountProblems`), `null` for one that cannot be read.
 */
const readRaw = (file: string | undefined): unknown => {
  if (!file) return {};
  const read = readJsonState(file);

  if (read.state === 'unreadable') return null;

  return read.state === 'ok' ? read.raw : {};
};

/**
 * The files the board writes that a container mounts on their own: where one is missing, Docker makes a folder in its
 * place. A person's files are mounted as a folder now, but a compose from before 0.9.80 mounted each on its own, so a
 * folder may still stand where one belongs: they stay on the list until 1.0 (`orbito update` removes an empty one).
 */
const MOUNTED = [TEAM_SETTINGS_PATH, STATUS_PATH, PERSON_SETTINGS_PATH, MODEL_SETTINGS_PATH, PERSONAL_SATELLITES];

/**
 * A problem for the board for each of those files that is a folder (Docker makes one at a single-file mount whose file did
 * not exist yet, e.g. on a fresh clone): the board then opens as if the file were empty, saving is refused, and the
 * message says how to fix it. Never throws.
 */
export const mountProblems = (root: string): ProjectProblem[] => [
  ...personalFolderProblem(root),
  ...notFiles(root, MOUNTED).map((file) => ({ level: 'warning' as const, file, message: notAFileHint(file) })),
];

/**
 * In a container, the person's folder must be writable: a compose.yaml from before 0.9.80 does not mount it, so the
 * whole of `.orbito/` is read-only there and the board could save neither the name nor any setting of this person.
 */
const personalFolderProblem = (root: string): ProjectProblem[] => {
  if (!process.env.ORBITO_CONTAINER) return [];
  const folder = join(root, PERSONAL_FOLDER);

  try {
    accessSync(existsSync(folder) ? folder : join(root, '.orbito'), constants.W_OK);

    return [];
  } catch {
    return [
      {
        level: 'warning',
        file: PERSONAL_FOLDER,
        message: `your name and settings cannot be saved: this project's compose.yaml does not mount ${PERSONAL_FOLDER}/ (it is from before 0.9.80). Run the update through the admin service (DOCKER.md, "Update"), then docker compose up -d`,
      },
    ];
  }
};

/** The model mode people chose, apart from the rest of the settings: what `resolveMode` (core) works the mode in use out from. */
export const readModelChoices = (root: string): ModeChoices => {
  const personal = parseModelChoice(readRaw(readablePath(root, personalSource(root, MODEL_SETTINGS_PATH))));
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
 * them as they stand. Refused, with a message for the person: another scope (400), a value the board may not set (400),
 * a path that is not inside the project once links are followed (403), a file that cannot be read, is a folder or is not
 * a JSON object (409: writing would lose what is in it).
 */
export const saveSettings = (root: string, { scope, set }: SettingsChange): SettingsState => {
  if (scope !== 'local' && scope !== 'team' && scope !== 'models')
    throw new RequestError('scope must be local, team or models');
  if (!set || typeof set !== 'object' || Array.isArray(set)) throw new RequestError('set must be an object');
  const path = PATHS[scope];
  // the file and the folders on the way are the project's own, also once links are followed (a broken link included):
  // nothing is written through a link out; a file that cannot be read stops the save
  const { file, raw } = readForWrite(root, path);
  const folder = dirname(file);
  const result: SettingsResult =
    scope === 'team'
      ? changeTeamSettings(raw, set as TeamChange)
      : scope === 'models'
        ? setModelMode(raw, (set as { models?: unknown }).models)
        : changePersonSettings(raw, set as PersonChange);

  // a file that is JSON but not an object is never overwritten, in any scope
  if ('error' in result)
    throw new RequestError(
      result.unusable ? `${path} cannot be read: it is not a JSON object. Fix the file, then try again` : result.error,
      result.unusable ? 409 : 400,
    );
  const text = `${JSON.stringify(result.raw, null, 2)}\n`;

  if (!existsSync(file) || readFileSync(file, 'utf8') !== text) {
    try {
      mkdirSync(folder, { recursive: true });
      writeFileSync(file, text);
    } catch (e) {
      // in Docker: a compose.yaml older than this Orbito (the folder is read-only there), or on Linux a personal folder
      // Docker made for root on a fresh clone; the update brings both in order
      if (e instanceof Error && 'code' in e && (e.code === 'EROFS' || e.code === 'EACCES'))
        throw new RequestError(
          'This file is read-only here. In Docker, run the update (docker compose run --rm admin update) and start the board again; see DOCKER.md',
          409,
        );
      throw e;
    }
  }

  return readSettings(root);
};
