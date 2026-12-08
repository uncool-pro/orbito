/**
 * `orbito models [optimal|high] [--team]` — shows or switches how the agents use models (see core `models.ts`).
 * Without `--team` the choice is personal (`.orbito/settings.local.json`, git-ignored); with `--team` it becomes the
 * team's default (`.orbito/settings.json`, committed). Nothing else changes: agent files stay as Orbito ships them.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { resolveMode, setModelMode, TEAM_SETTINGS_PATH } from '@uncool-pro/orbito-core';
import type { ModelMode, ModelProfiles, ModeSource, OrbitoSettings } from '@uncool-pro/orbito-core';

import { notAFileHint, readJson, readJsonForWrite, readJsonState, readProjectJson, safeProjectFile } from './files.ts';
import { LOCAL_SETTINGS, PROFILES } from './manifest.ts';

export { LOCAL_SETTINGS, PROFILES };

export const TEAM_SETTINGS = TEAM_SETTINGS_PATH;

/** The profiles of the project (`.orbito/models.json`, refreshed by `orbito update`), or the tool's own. */
export const readProfiles = (root: string, toolOrbit: string): ModelProfiles | undefined =>
  readProjectJson<ModelProfiles | undefined>(root, PROFILES, undefined) ??
  readJson<ModelProfiles | undefined>(join(toolOrbit, 'models.json'), undefined);

/** A settings file as a plain object for reading: `{}` when it is missing, a link, a folder or cannot be read. */
const readSettingsFile = (root: string, rel: string): OrbitoSettings => {
  const safe = safeProjectFile(root, rel);
  const read = 'file' in safe ? readJsonState(safe.file) : undefined;

  return read?.state === 'ok' && read.raw && typeof read.raw === 'object' && !Array.isArray(read.raw)
    ? (read.raw as OrbitoSettings)
    : {};
};

/** The mode in use for the person running this, and where it comes from. */
export const currentMode = (root: string): { mode: ModelMode; source: ModeSource } =>
  resolveMode({
    env: process.env.ORBITO_MODELS,
    local: readSettingsFile(root, LOCAL_SETTINGS),
    team: readSettingsFile(root, TEAM_SETTINGS),
  });

/**
 * Saves a mode: personal by default, the team's default with `team`. The team's file is also written by the board, so
 * it is changed through `core/src/settings.ts` like there: a file that cannot be read, that is a folder or a link, is
 * refused with a message and left as it is, never overwritten.
 */
export const saveMode = (root: string, mode: ModelMode, team = false) => {
  const shown = team ? TEAM_SETTINGS : LOCAL_SETTINGS;
  const read = readJsonForWrite(root, shown);

  if ('refused' in read) {
    if (read.refused === 'not-a-file') throw new Error(notAFileHint(shown));
    throw new Error(
      read.refused === 'unreadable'
        ? `${shown} cannot be read: fix the file (is there a merge conflict?), then run the command again`
        : `${shown} is a link, or sits behind one: Orbito does not write through links. Make it a normal file first`,
    );
  }
  const result = setModelMode(read.raw, mode);

  if ('error' in result) throw new Error(`${shown}: ${result.error}`);
  mkdirSync(dirname(read.file), { recursive: true });
  writeFileSync(
    read.file,
    `${JSON.stringify(result.raw, null, 2)}
`,
  );
};
