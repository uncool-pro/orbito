/**
 * `orbito models [optimal|high] [--team]` — shows or switches how the agents use models (see core `models.ts`).
 * Without `--team` the choice is personal (`.orbito/settings.local.json`, git-ignored); with `--team` it becomes the
 * team's default (`.orbito/settings.json`, committed). Nothing else changes: agent files stay as Orbito ships them.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { resolveMode, setModelMode } from '@uncool-pro/orbito-core';
import type { ModelMode, ModelProfiles, ModeSource, OrbitoSettings } from '@uncool-pro/orbito-core';

import { readJson, safeProjectFile } from './files.ts';
import { LOCAL_SETTINGS, PROFILES } from './manifest.ts';

export { LOCAL_SETTINGS, PROFILES };

export const TEAM_SETTINGS = '.orbito/settings.json';

/** The profiles of the project (`.orbito/models.json`, refreshed by `orbito update`), or the tool's own. */
export const readProfiles = (root: string, toolOrbit: string): ModelProfiles | undefined =>
  readJson<ModelProfiles | undefined>(join(root, PROFILES), undefined) ??
  readJson<ModelProfiles | undefined>(join(toolOrbit, 'models.json'), undefined);

/** The mode in use for the person running this, and where it comes from. */
export const currentMode = (root: string): { mode: ModelMode; source: ModeSource } =>
  resolveMode({
    env: process.env.ORBITO_MODELS,
    local: readJson<OrbitoSettings>(join(root, LOCAL_SETTINGS), {}),
    team: readJson<OrbitoSettings>(join(root, TEAM_SETTINGS), {}),
  });

/** The content of a settings file for a write: `{}` for a missing or empty one; anything that cannot be read stops the save. */
const readForWrite = (file: string, shown: string): unknown => {
  if (!existsSync(file)) return {};
  const text = readFileSync(file, 'utf8');

  if (!text.trim()) return {};
  try {
    if (!/^(<{7}|>{7}|={7})( |$)/m.test(text)) return JSON.parse(text) as unknown;
  } catch {
    /* refused below */
  }
  throw new Error(`${shown} cannot be read: fix the file (is there a merge conflict?), then run the command again`);
};

/**
 * Saves a mode: personal by default, the team's default with `team`. The team's file is also written by the board, so
 * it is changed through `core/src/settings.ts` like there: a file that cannot be read, or that is a link, is refused
 * with a message and left as it is, never overwritten.
 */
export const saveMode = (root: string, mode: ModelMode, team = false) => {
  const shown = team ? TEAM_SETTINGS : LOCAL_SETTINGS;
  const safe = safeProjectFile(root, shown);

  if ('refused' in safe)
    throw new Error(
      `${shown} is a link, or sits behind one: Orbito does not write through links. Make it a normal file first`,
    );
  const result = setModelMode(readForWrite(safe.file, shown), mode);

  if ('error' in result) throw new Error(`${shown}: ${result.error}`);
  mkdirSync(dirname(safe.file), { recursive: true });
  writeFileSync(
    safe.file,
    `${JSON.stringify(result.raw, null, 2)}
`,
  );
};
