/**
 * Reading the satellites of a project from disk: the shelf (Orbito's folders and the team's own, in git), the team's
 * choice (`.orbito/satellites.json`) and one person's launch (`.orbito/local/satellites.json`, never committed), and the
 * block in `.git/info/exclude` that keeps a person's own satellites out of `git status`. Node's own modules only.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

import { PERSONAL_SATELLITES, PROJECT_SATELLITES, readSatellite, SATELLITE_FILE } from '@uncool-pro/orbito-core';
import type { Satellite, SatelliteChoice, SatellitePersonal, SatelliteSource } from '@uncool-pro/orbito-core';

import { notAFileHint, readJsonState, safeProjectFile } from './files.ts';
import { personalSource } from './personal.ts';

/** The satellites in a folder (`<dir>/<id>/satellite.json`), each with the folder it came from. */
export const readSatellites = (
  dir: string,
  source: SatelliteSource,
): { satellites: Satellite[]; dirs: Map<string, string>; errors: string[]; warnings: string[] } => {
  const satellites: Satellite[] = [];
  const dirs = new Map<string, string>();
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!existsSync(dir)) return { satellites, dirs, errors, warnings };
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, d.name, SATELLITE_FILE);

    if (!d.isDirectory() || !existsSync(file)) continue;
    let json: unknown;

    try {
      json = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      errors.push(`satellite ${d.name}: ${SATELLITE_FILE} is not valid JSON`);
      continue;
    }
    const { satellite, error, warnings: w } = readSatellite(json, d.name, source);

    warnings.push(...(w ?? []));
    if (error || !satellite) errors.push(error ?? `satellite ${d.name} cannot be read`);
    else {
      satellites.push(satellite);
      dirs.set(satellite.id, join(dir, d.name));
    }
  }

  return { satellites, dirs, errors, warnings };
};

const isIds = (v: unknown): v is string[] | undefined =>
  v === undefined || (Array.isArray(v) && v.every((s) => typeof s === 'string'));

/** The team's choice of satellites, or `null` when it has made none (then every satellite is on). */
export const readChoice = (root: string): SatelliteChoice | null => {
  const file = join(root, PROJECT_SATELLITES);

  if (!existsSync(file)) return null;
  try {
    const value = JSON.parse(readFileSync(file, 'utf8')) as SatelliteChoice;

    if (value && Array.isArray(value.satellites) && value.satellites.every((s) => typeof s === 'string')) return value;
  } catch {
    /* reported below */
  }
  throw new Error(
    `${PROJECT_SATELLITES} must look like {"satellites": ["ux-design", "ui-design"]}: fix it and run the update again`,
  );
};

/**
 * One person's launch, or `null` when they have none. A file that cannot be read is the person's own problem, not the
 * team's: it is reported as a warning and ignored, so the team's update still runs. A project not updated yet has it in
 * its old place, read while the new one is not there (`personal.ts`); the messages name the file read.
 */
export const readPersonal = (root: string): { personal: SatellitePersonal | null; warnings: string[] } => {
  const rel = personalSource(root, PERSONAL_SATELLITES);
  const file = join(root, rel);

  // a link (even a broken one) is never read: it may point out of the project
  if ('refused' in safeProjectFile(root, rel))
    return {
      personal: null,
      warnings: [`${rel} is a link, or sits behind one: ignored until it is a normal file`],
    };
  const read = readJsonState(file);

  if (read.state === 'missing') return { personal: null, warnings: [] };
  if (read.state === 'not-a-file') return { personal: null, warnings: [notAFileHint(rel)] };
  try {
    if (read.state !== 'ok') throw new Error('unreadable');
    const value = read.raw as SatellitePersonal;

    if (value && typeof value === 'object' && !Array.isArray(value) && isIds(value.satellites) && isIds(value.off))
      return { personal: { satellites: value.satellites, off: value.off }, warnings: [] };
  } catch {
    /* reported below */
  }

  return {
    personal: null,
    warnings: [`${rel} must look like {"satellites": ["dev"], "off": ["ui-design"]}: ignored until it is fixed`],
  };
};

/**
 * True when the project has a `.git` that is not a repository: in the `admin` container the history is covered by an
 * empty folder (or an empty file), so there is nothing to write an exclusion to.
 */
export const gitCovered = (root: string): boolean => {
  const dot = join(root, '.git');

  if (!existsSync(dot)) return false;

  return statSync(dot).isDirectory() ? !existsSync(join(dot, 'HEAD')) : !/^gitdir:/m.test(readFileSync(dot, 'utf8'));
};

const BEGIN = '# orbito: local satellites';
const END = '# /orbito';

/** The repository's `info/exclude` for a project, and the project's path inside the repository; `undefined` outside git. */
const excludeFile = (root: string): { file: string; prefix: string } | undefined => {
  for (let dir = resolve(root), i = 0; i < 6; i++, dir = dirname(dir)) {
    const dot = join(dir, '.git');

    if (existsSync(dot)) {
      let gitDir = dot;

      if (statSync(dot).isFile()) {
        // a linked worktree or a submodule: `.git` is a file that points at the real folder
        const m = /^gitdir:\s*(.+)$/m.exec(readFileSync(dot, 'utf8'));

        if (!m) return undefined;
        gitDir = resolve(dir, (m[1] as string).trim());
        const common = join(gitDir, 'commondir');

        if (existsSync(common)) gitDir = resolve(gitDir, readFileSync(common, 'utf8').trim());
      }
      const prefix = relative(dir, resolve(root)).split(sep).join('/');

      return { file: join(gitDir, 'info', 'exclude'), prefix };
    }
    if (dirname(dir) === dir) break;
  }

  return undefined;
};

/**
 * Keeps the given paths (relative to the project: everything whose scope is local) out of `git status`, in a block Orbito owns in `.git/info/exclude`:
 * rewritten on every update, removed when nothing is personal any more. The rest of the file is never touched, and the
 * shared `.gitignore` never is. Without git there is nothing to do. Returns whether the file changed.
 */
export const writeLocalExclude = (root: string, paths: string[]): boolean => {
  const target = excludeFile(root);

  // only into a real repository: a `.git` file that points somewhere without one is not followed
  if (!target || !existsSync(join(dirname(dirname(target.file)), 'HEAD'))) return false;
  const old = existsSync(target.file) ? readFileSync(target.file, 'utf8') : '';
  const block = new RegExp(`(?:^|\\r?\\n)${BEGIN}\\r?\\n[\\s\\S]*?${END}[ \\t]*(?=\\r?\\n|$)`);
  const without = old.replace(block, '').replace(/^\r?\n/, '');
  const lines = paths.map((p) => `/${target.prefix ? `${target.prefix}/` : ''}${p}`);
  const next = lines.length
    ? `${without.replace(/\s*$/, '')}${without.trim() ? '\n' : ''}${BEGIN}\n${lines.join('\n')}\n${END}\n`
    : without;

  if (next === old) return false;
  if (!old && !next) return false;
  if (!existsSync(dirname(target.file))) mkdirSync(dirname(target.file));
  writeFileSync(target.file, next);

  return true;
};

/** The skills and agents a satellite folder holds, by name. */
export const itemsIn = (dir: string): { skills: string[]; agents: string[] } => {
  const skills = existsSync(join(dir, 'skills'))
    ? readdirSync(join(dir, 'skills'), { withFileTypes: true })
        .filter((d) => d.isDirectory() && existsSync(join(dir, 'skills', d.name, 'SKILL.md')))
        .map((d) => d.name)
        .sort()
    : [];
  const agents = existsSync(join(dir, 'agents'))
    ? readdirSync(join(dir, 'agents'))
        .filter((f) => f.endsWith('.md'))
        .map((f) => f.replace(/\.md$/, ''))
        .sort()
    : [];

  return { skills, agents };
};
