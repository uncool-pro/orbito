/**
 * The list of what Orbito installed in a project, with a fingerprint of each item, so an update can tell Orbito's items
 * from the person's own. Node built-ins only: `create` writes the first list before anything is installed in the project.
 *
 * Two files: `.orbito/managed.json`, shared through git, holds what the team's choice installed; `managed.local.json`
 * next to it (never committed: `*.local.*`) holds what is on only on this computer (a satellite this person launched,
 * a satellite whose folder is marked local). So one person's launch never changes a file the whole team commits.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { readProjectJson } from './files.ts';

export const MANIFEST = '.orbito/managed.json';
/** What Orbito installed only for this person (from 0.9.80). */
export const LOCAL_MANIFEST = '.orbito/managed.local.json';
export const PROFILES = '.orbito/models.json';
/** What the profiles' tiers are in each agent tool (Codex, Gemini CLI, Cursor…), copied from the orbit like the profiles. */
export const AGENT_TOOLS = '.orbito/model-tools.json';
/** What one satellite put into the project, for the skills map. */
export type InstalledSatellite = {
  title: string;
  description: string;
  source: 'official' | 'local';
  /** `local`: only on this computer (its folder says so, or only the personal file turns it on); kept out of `git status`. */
  scope?: 'team' | 'local';
  /** The official satellite it extends. */
  extends?: string;
  skills: string[];
  agents: string[];
};
export type Manifest = {
  version: string;
  items: Record<string, string>;
  /** The satellites on in this project when it was last updated (from 0.9.80). */
  satellites?: Record<string, InstalledSatellite>;
  /** Orbito's satellites the team replaced with its own version: by which, and a fingerprint of Orbito's version then. */
  replaced?: Record<string, { by: string; fingerprint: string }>;
};

/** The team's own rules next to an Orbito skill: never part of the skill's fingerprint, never replaced or removed. */
export const LOCAL_RULES = 'LOCAL.md';

/**
 * A file's content as compared: a text file with Windows line endings (CRLF) counts the same as with LF, so a checkout
 * by Git for Windows (`core.autocrlf`) is not taken for the team's change. A file with a zero byte is binary, as is.
 */
export const comparable = (content: Buffer): Buffer =>
  content.includes(0) || !content.includes(13)
    ? content
    : Buffer.from(content.toString('latin1').replaceAll('\r\n', '\n'), 'latin1');

/** Fingerprint of a file or a folder (names and contents, in a stable order); a folder's own LOCAL.md is left out. */
export const fingerprint = (path: string): string => {
  const h = createHash('sha1');
  const walk = (p: string, rel: string) => {
    if (rel === `/${LOCAL_RULES}`) return;
    if (statSync(p).isDirectory()) {
      for (const n of readdirSync(p).sort()) walk(join(p, n), `${rel}/${n}`);
    } else {
      h.update(rel);
      h.update(comparable(readFileSync(p)));
    }
  };

  walk(path, '');

  return h.digest('hex').slice(0, 16);
};

/**
 * One list from the shared file and the personal one (the personal one wins for an item in both). `null` when neither
 * exists: a project made before the list.
 */
export const mergeManifests = (team: Manifest | null, local: Manifest | null): Manifest | null => {
  if (!team && !local) return null;
  const satellites = team?.satellites || local?.satellites ? { ...team?.satellites, ...local?.satellites } : undefined;
  const replaced = team?.replaced || local?.replaced ? { ...team?.replaced, ...local?.replaced } : undefined;

  return {
    version: team?.version ?? local?.version ?? '?',
    items: { ...team?.items, ...local?.items },
    ...(satellites ? { satellites } : {}),
    ...(replaced ? { replaced } : {}),
  };
};

/**
 * What Orbito installed in this project, both files together, for reading only (the board): a file that is missing or
 * cannot be read counts as empty, never an error.
 */
export const readManaged = (root: string): Partial<Manifest> => {
  // read like every file whose content reaches the board: a link, a folder or text that is not JSON counts as empty
  const read = (file: string): Manifest | null => {
    const m = readProjectJson<Partial<Manifest> | null>(root, file, null);

    return m && typeof m === 'object' ? { version: '?', items: {}, ...m } : null;
  };

  return mergeManifests(read(MANIFEST), read(LOCAL_MANIFEST)) ?? {};
};
