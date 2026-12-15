// The satellites for the board (`satellites` in the virtual project): which are on for this person, where each comes
// from and lives, what it brings, and how each of Orbito's skills and agents stands in this project.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { PERSONAL_SATELLITES, PROJECT_SATELLITES, resolveSatellites, satelliteViews } from '@uncool-pro/orbito-core';
import type { ProjectProblem, SatelliteItem, SatelliteView } from '@uncool-pro/orbito-core';
import { fingerprint, readManaged } from '@uncool-pro/orbito-cli/manifest';
import { itemsIn, readChoice, readPersonal, readSatellites } from '@uncool-pro/orbito-cli/shelf';

/**
 * The satellites of the project and what is wrong with them. Never throws: a file that cannot be read is a problem on
 * the board, not an empty page. `tool` is the Orbito folder whose satellites ship with it.
 */
export const readSatelliteViews = (
  root: string,
  tool: string,
): { satellites: SatelliteView[]; problems: ProjectProblem[] } => {
  const problems: ProjectProblem[] = [];
  const official = readSatellites(resolve(tool, 'satellites'), 'official');
  const local = readSatellites(resolve(root, 'satellites'), 'local');
  let choice = null;

  try {
    choice = readChoice(root);
  } catch (e) {
    problems.push({ level: 'error', file: PROJECT_SATELLITES, message: e instanceof Error ? e.message : String(e) });
  }
  const { personal, warnings } = readPersonal(root);
  const resolved = resolveSatellites({ official: official.satellites, local: local.satellites, choice, personal });
  const at = (file: string) => (message: string, level: ProjectProblem['level']) =>
    problems.push({ level, file, message });

  for (const m of [...official.errors, ...local.errors, ...resolved.errors]) at(PROJECT_SATELLITES)(m, 'error');
  for (const m of [...official.warnings, ...local.warnings]) at(PROJECT_SATELLITES)(m, 'warning');
  for (const m of [...resolved.warnings, ...warnings]) at(PERSONAL_SATELLITES)(m, 'warning');

  // what each folder holds
  const contents: Record<string, { skills: string[]; agents: string[] }> = {};
  const where = new Map<string, string>();

  for (const [id, dir] of official.dirs) contents[id] = itemsIn(dir);
  for (const [id, dir] of local.dirs) contents[id] = itemsIn(dir);
  for (const [id, dir] of official.dirs) {
    for (const s of contents[id]?.skills ?? []) where.set(`.claude/skills/${s}`, resolve(dir, 'skills', s));
    for (const a of contents[id]?.agents ?? []) where.set(`.claude/agents/${a}.md`, resolve(dir, 'agents', `${a}.md`));
  }

  // the list of what Orbito installed (shared and personal): which satellites are in the project, each item's fingerprint
  const managed = readManaged(root);
  const installed = managed.satellites ? new Set(Object.keys(managed.satellites)) : null;
  const inProject = existsSync(resolve(root, '.claude'));
  const stateOf = (kind: 'skill' | 'agent', name: string): { state?: SatelliteItem['state']; rules?: boolean } => {
    const key = kind === 'skill' ? `.claude/skills/${name}` : `.claude/agents/${name}.md`;
    const known = managed.items?.[key];
    const mine = resolve(root, key);
    const shipped = where.get(key);

    if (!inProject || !known || !shipped || !existsSync(mine)) return {};
    const rules = kind === 'skill' && existsSync(resolve(mine, 'LOCAL.md'));
    let now: string;
    let upstream: string;

    try {
      now = fingerprint(mine);
      upstream = fingerprint(shipped);
    } catch (e) {
      // a broken link or an unreadable file inside a skill folder: a problem on the board, never a failed module load
      problems.push({
        level: 'warning',
        file: key,
        message: `${key} cannot be read (${e instanceof Error ? e.message : String(e)}): fix or remove what is broken inside it`,
      });

      return {};
    }
    const state =
      now !== known && now !== upstream ? 'customised' : upstream !== known ? 'update-available' : 'official';

    return { state, ...(rules ? { rules } : {}) };
  };

  return { satellites: satelliteViews({ resolved, installed, contents, stateOf }), problems };
};
