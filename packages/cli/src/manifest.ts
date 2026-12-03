/**
 * The list of what Orbito installed in a project, with a fingerprint of each item, so an update can tell Orbito's items
 * from the person's own. Node built-ins only: `create` writes the first list before anything is installed in the project.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const MANIFEST = '.orbito/managed.json';
export const PROFILES = '.orbito/models.json';
export const LOCAL_SETTINGS = '.orbito/settings.local.json';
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
  /** The satellites on in this project when it was last updated (from 0.9.71). */
  satellites?: Record<string, InstalledSatellite>;
  /** Orbito's satellites the team replaced with its own version: by which, and a fingerprint of Orbito's version then. */
  replaced?: Record<string, { by: string; fingerprint: string }>;
};

/** The team's own rules next to an Orbito skill: never part of the skill's fingerprint, never replaced or removed. */
export const LOCAL_RULES = 'LOCAL.md';

/** Fingerprint of a file or a folder (names and contents, in a stable order); a folder's own LOCAL.md is left out. */
export const fingerprint = (path: string): string => {
  const h = createHash('sha1');
  const walk = (p: string, rel: string) => {
    if (rel === `/${LOCAL_RULES}`) return;
    if (statSync(p).isDirectory()) {
      for (const n of readdirSync(p).sort()) walk(join(p, n), `${rel}/${n}`);
    } else {
      h.update(rel);
      h.update(readFileSync(p));
    }
  };

  walk(path, '');

  return h.digest('hex').slice(0, 16);
};
