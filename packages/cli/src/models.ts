/**
 * `orbito models [optimal|high] [--team] [--agent <tool>]` — shows or switches how the agents use models (see core
 * `models.ts`); the models are named as the agent tool it runs in names them (`--agent`, `ORBITO_AGENT`, else found from the
 * tool's own variable), so the same profile works in Claude Code, Codex, Gemini CLI or Cursor.
 * Without `--team` the choice is personal (`.orbito/local/models.json`, git-ignored); with `--team` it becomes the
 * team's default (`.orbito/settings.json`, committed). Nothing else changes: agent files stay as Orbito ships them.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

import { MODEL_SETTINGS_PATH, resolveMode, setModelMode, TEAM_SETTINGS_PATH } from '@uncool-pro/orbito-core';
import type { AgentTools, ModelMode, ModelProfiles, ModeSource, OrbitoSettings } from '@uncool-pro/orbito-core';

import { notAFileHint, readJson, readJsonState, readProjectJson, safeProjectFile } from './files.ts';
import { AGENT_TOOLS, PROFILES } from './manifest.ts';
import { personalSource, readPersonalForWrite } from './personal.ts';

export { PROFILES };

export const TEAM_SETTINGS = TEAM_SETTINGS_PATH;

/**
 * What the tiers of the profiles are in each agent tool: the project's copy (`.orbito/model-tools.json`, refreshed by
 * `orbito update`, kept when the team corrected it), or the tool's own (`satellites/orbit/model-tools.json`).
 */
export const readAgentTools = (root: string, toolOrbit: string): AgentTools | undefined =>
  readProjectJson<AgentTools | undefined>(root, AGENT_TOOLS, undefined) ??
  readJson<AgentTools | undefined>(join(toolOrbit, 'model-tools.json'), undefined);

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

/** The mode in use for the person running this, and where it comes from (a project not updated yet: the old personal file). */
export const currentMode = (root: string): { mode: ModelMode; source: ModeSource } =>
  resolveMode({
    env: process.env.ORBITO_MODELS,
    local: readSettingsFile(root, personalSource(root, MODEL_SETTINGS_PATH)),
    team: readSettingsFile(root, TEAM_SETTINGS),
  });

/**
 * Saves a mode: personal by default, the team's default with `team`. Both files are also written by the board, so they
 * are changed through `core/src/settings.ts` like there: a file that cannot be read, that is a folder or a link, is
 * refused with a message and left as it is, never overwritten. The personal mode is written only to its new place; a
 * project not updated yet starts from the old file (`personal.ts`).
 */
export const saveMode = (root: string, mode: ModelMode, team = false) => {
  const read = readPersonalForWrite(root, team ? TEAM_SETTINGS : MODEL_SETTINGS_PATH);

  if ('refused' in read) {
    // the file the refusal is about: the old personal file when that is the one in the way
    const shown = relative(resolve(root), read.file).split(sep).join('/');

    if (read.refused === 'not-a-file') throw new Error(notAFileHint(shown));
    throw new Error(
      read.refused === 'unreadable'
        ? `${shown} cannot be read: fix the file (is there a merge conflict?), then run the command again`
        : `${shown} is a link, or sits behind one: Orbito does not write through links. Make it a normal file first`,
    );
  }
  const result = setModelMode(read.raw, mode);

  if ('error' in result) throw new Error(`${team ? TEAM_SETTINGS : MODEL_SETTINGS_PATH}: ${result.error}`);
  mkdirSync(dirname(read.file), { recursive: true });
  // written in place, never through a temporary file and a rename: in Docker the team's file is mounted on its own
  writeFileSync(read.file, `${JSON.stringify(result.raw, null, 2)}\n`);
};
