/**
 * Migration guides: for a version that changes how screens, flows or the board work, a guide for the person's AI says
 * what changed and how to bring an existing project in step, asking the person before anything changes. They live in
 * the `orbito-workspace` skill (`migrations/<version>.md`), so every project has them after an update, Docker included.
 */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Where the guides are in Orbito's folder, and where the update installs them in a project. */
export const MIGRATIONS_IN_TOOL = join('satellites', 'orbit', 'skills', 'orbito-workspace', 'migrations');
export const MIGRATIONS_IN_PROJECT = '.claude/skills/orbito-workspace/migrations';

const GUIDE = /^(\d+)\.(\d+)\.(\d+)\.md$/;

/** `0.9.80`, `0.9.80-beta.2`, `0.9.80-alpha.1` → [0, 9, 80]; a pre-release counts as its version. */
const base = (version: string): number[] | undefined => {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(version);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : undefined;
};

const before = (a: number[], b: number[]) => {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return (a[i] ?? 0) < (b[i] ?? 0);
  return false;
};

/**
 * The guides a project needs, oldest first: every guide for a version after the one that last updated the project, up
 * to the Orbito doing the update. `last` is absent for a project with no `.orbito/project.json` (made with 0.9.70 or older):
 * then every guide up to this Orbito applies.
 */
export const migrationsSince = (tool: string, last: string | undefined, now: string): string[] => {
  const dir = join(tool, MIGRATIONS_IN_TOOL);
  if (!existsSync(dir)) return [];
  const from = last ? base(last) : [0, 0, 0];
  const to = base(now);
  if (!from) return [];

  return readdirSync(dir)
    .map((name) => ({ name, m: GUIDE.exec(name) }))
    .filter((g): g is { name: string; m: RegExpExecArray } => !!g.m)
    .map(({ name, m }) => ({ name, v: [Number(m[1]), Number(m[2]), Number(m[3])] }))
    .filter(({ v }) => before(from, v) && (!to || !before(to, v)))
    .sort((a, b) => (before(a.v, b.v) ? -1 : 1))
    .map(({ name }) => `${MIGRATIONS_IN_PROJECT}/${name}`);
};

/** The line the update shows for the guides a project needs. */
export const migrationNote = (guides: string[]): string =>
  `this update changes how screens, flows or the board work: ask your AI to go through ${guides.join(', then ')} with you (it shows what changed in your project and asks before it changes anything)`;
