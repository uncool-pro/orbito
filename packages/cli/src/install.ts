/**
 * What Orbito owns inside a project: the skills (`.claude/skills/<name>`), the agents (`.claude/agents`) and Orbito's
 * commands (`.claude/commands`). One way to put them there, for a new project and for every update. What Orbito
 * installed is listed in `.orbito/managed.json` with a fingerprint of each item, so it can tell Orbito's items from the
 * person's own:
 * - an item of the person's with a name Orbito uses is never overwritten (reported as a conflict);
 * - an Orbito item edited in the project is saved to `.orbito/backup/<date>/` before it is replaced;
 * - retired Orbito items are removed only if Orbito installed them;
 * - in a project without that list (made before it existed), a retired item is saved the same way before it goes.
 * Uses Node's own modules only: a new project is made before Orbito's packages are installed.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { copyTree } from './files.ts';
import {
  PROJECT_FILE,
  PROJECT_SATELLITES,
  projectVersionOf,
  readProjectVersion,
  readSatellite,
  resolveSatellites,
  SATELLITE_FILE,
} from '@uncool-pro/orbito-core';
import type { Satellite, SatelliteChoice, SatelliteSource } from '@uncool-pro/orbito-core';

import { fingerprint, LOCAL_RULES, LOCAL_SETTINGS, MANIFEST, PROFILES } from './manifest.ts';
import type { InstalledSatellite, Manifest } from './manifest.ts';

/** Where Orbito's satellites live in the Orbito folder, and a team's own in its project. */
export const SATELLITES_DIR = 'satellites';
/** A newer version of an item the person changed is left here for them to compare, never over their copy. */
export const INCOMING_DIR = '.orbito/incoming';

/** Files that are personal to each person and never shared through git. */
const PERSONAL_FILES = [LOCAL_SETTINGS, 'feedback.md'];

/** Skills renamed or removed in Orbito: deleted from projects so two versions do not compete. */
const RETIRED_SKILLS = [
  'orbito-lead',
  'ux-design',
  'requirements',
  'rapid-prototyping',
  'landing-page',
  'sales-copy',
  'ux-review',
];
/** Agents whose work moved to other roles. */
const RETIRED_AGENTS = ['prototyper', 'copywriter'];

export const toolVersion = (root: string) => {
  try {
    return (JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version?: string }).version ?? '?';
  } catch {
    return '?';
  }
};

/**
 * What the `admin` container (the one that writes the whole project: update, models) must not see: the git history
 * (a planted hook would run on the person's computer), `raw/` (often confidential) and `.env` files (keys). Each is
 * covered only if this project has it: covering a path that does not exist would make Docker create it, an empty
 * folder in the person's project. Inside the container, a covered path still exists (an empty folder, or an empty
 * file for `.env` and a `.git` file), so the next update keeps covering it.
 */
export const adminHidden = (root: string): { folders: string[]; files: string[] } => {
  const folders: string[] = [];
  const files: string[] = [];
  const add = (name: string) => {
    const path = join(root, name);

    if (!existsSync(path)) return;
    (statSync(path).isDirectory() ? folders : files).push(`/project/${name}`);
  };

  add('.git');
  add('raw');
  for (const name of readdirSync(root).sort()) if (/^\.env(\..+)?$/.test(name)) add(name);

  return { folders, files };
};

/**
 * The image a project's compose.yaml pins: the version, and the image digest when the update was given one
 * (`ORBITO_IMAGE_DIGEST`, read by the update command from the image it pulled), so the number always means exactly
 * that image. Without a new digest, the one already pinned for the same version is kept.
 */
export const pinnedImage = (version: string, digest: string | undefined, current: string): string => {
  const given = /(?:^|@)(sha256:[0-9a-f]{64})$/.exec(digest?.trim() ?? '')?.[1];
  const kept = new RegExp(`orbito:${version.replaceAll('.', '\\.')}@(sha256:[0-9a-f]{64})`).exec(current)?.[1];
  const pin = given ?? kept;

  return pin ? `${version}@${pin}` : version;
};

/** compose.yaml for this project, from Orbito's template. */
export const fillCompose = (template: string, image: string, hidden: { folders: string[]; files: string[] }): string =>
  template
    .split('{{version}}')
    .join(image)
    .replace(/^( *)# \{\{admin-hidden-folders\}\}\r?\n/m, (_, indent: string) =>
      hidden.folders.map((p) => `${indent}- ${p}\n`).join(''),
    )
    .replace(/^( *)# \{\{admin-hidden-files\}\}\r?\n/m, (_, indent: string) =>
      hidden.files.map((p) => `${indent}- /dev/null:${p}:ro\n`).join(''),
    );

/** The list of what Orbito installed, or `null` in a project made before the list existed. */
const readManifest = (file: string): Manifest | null => {
  if (!existsSync(file)) return null;
  try {
    const manifest = JSON.parse(readFileSync(file, 'utf8')) as Partial<Manifest> | null;

    if (manifest && typeof manifest.items === 'object' && manifest.items)
      return { version: manifest.version ?? '?', items: manifest.items, satellites: manifest.satellites };
  } catch {
    /* reported below */
  }
  throw new Error(
    `${MANIFEST} cannot be read (is there a merge conflict?): fix the file or restore it from git, then run the update again`,
  );
};

/** Same files with the same content? (folders compared file by file; a skill folder's LOCAL.md does not count) */
const same = (a: string, b: string, top = true): boolean => {
  if (!existsSync(b)) return false;
  if (statSync(a).isDirectory()) {
    const names = (dir: string) => readdirSync(dir).filter((n) => !(top && n === LOCAL_RULES));
    const mine = names(a);

    return (
      statSync(b).isDirectory() &&
      mine.length === names(b).length &&
      mine.every((n) => same(join(a, n), join(b, n), false))
    );
  }

  return readFileSync(a).equals(readFileSync(b));
};

/** The satellites in a folder (`<dir>/<id>/satellite.json`), each with the folder it came from. */
const readSatellites = (
  dir: string,
  source: SatelliteSource,
): { satellites: Satellite[]; dirs: Map<string, string>; errors: string[] } => {
  const satellites: Satellite[] = [];
  const dirs = new Map<string, string>();
  const errors: string[] = [];

  if (!existsSync(dir)) return { satellites, dirs, errors };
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
    const { satellite, error } = readSatellite(json, d.name, source);

    if (error || !satellite) errors.push(error ?? `satellite ${d.name} cannot be read`);
    else {
      satellites.push(satellite);
      dirs.set(satellite.id, join(dir, d.name));
    }
  }

  return { satellites, dirs, errors };
};

/** The project's choice of satellites, or `null` when it has made none (then every satellite is on). */
const readChoice = (root: string): SatelliteChoice | null => {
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

export type InstallResult = {
  added: string[];
  updated: string[];
  removed: string[];
  /** The person's own items with a name Orbito uses: left as they are, Orbito's version not installed. */
  conflicts: string[];
  /** Items saved here before they were replaced or removed (projects from before the list, retired items the person changed). */
  backedUp: string[];
  /** Items the person changed where Orbito has a newer version: theirs kept, the new one waits in `.orbito/incoming/`. */
  incoming: string[];
  /** The satellites on in the project after this update. */
  satellites: string[];
};

export const installTeam = ({
  root,
  tool,
  today = new Date().toISOString().slice(0, 10),
}: {
  root: string;
  tool: string;
  today?: string;
}): InstallResult => {
  root = resolve(root);
  const result: InstallResult = {
    added: [],
    updated: [],
    removed: [],
    conflicts: [],
    backedUp: [],
    incoming: [],
    satellites: [],
  };
  const manifestFile = join(root, MANIFEST);
  const before = readManifest(manifestFile);
  const after: Manifest = { version: toolVersion(tool), items: {}, satellites: {} };

  // which satellites are on, and what each brings; anything wrong stops the update before a file is touched
  const official = readSatellites(join(tool, SATELLITES_DIR), 'official');
  const local = readSatellites(join(root, SATELLITES_DIR), 'local');
  const { on, errors } = resolveSatellites({
    official: official.satellites,
    local: local.satellites,
    choice: readChoice(root),
  });
  const items: { kind: 'skill' | 'agent'; name: string; from: string; satellite: string }[] = [];
  const owner = new Map<string, string>();

  errors.unshift(...official.errors, ...local.errors);
  for (const s of on) {
    const dir = (s.source === 'official' ? official.dirs : local.dirs).get(s.id) as string;
    const entry: InstalledSatellite = {
      title: s.title,
      description: s.description,
      source: s.source,
      skills: [],
      agents: [],
    };
    const add = (kind: 'skill' | 'agent', name: string, from: string) => {
      const key = `${kind} ${name}`;
      const other = owner.get(key);

      if (other) errors.push(`the ${kind} ${name} is in two satellites, ${other} and ${s.id}: one name, one place`);
      owner.set(key, s.id);
      items.push({ kind, name, from, satellite: s.id });
      (kind === 'skill' ? entry.skills : entry.agents).push(name);
    };

    if (existsSync(join(dir, 'skills')))
      for (const d of readdirSync(join(dir, 'skills'), { withFileTypes: true }))
        if (d.isDirectory() && existsSync(join(dir, 'skills', d.name, 'SKILL.md')))
          add('skill', d.name, join(dir, 'skills', d.name));
    if (existsSync(join(dir, 'agents')))
      for (const f of readdirSync(join(dir, 'agents')))
        if (f.endsWith('.md')) add('agent', f.replace(/\.md$/, ''), join(dir, 'agents', f));
    (after.satellites as Record<string, InstalledSatellite>)[s.id] = entry;
    result.satellites.push(s.id);
  }
  if (errors.length) throw new Error(`the satellites of this project need fixing first:\n  - ${errors.join('\n  - ')}`);
  const rel = (p: string) =>
    p
      .slice(root.length + 1)
      .split('\\')
      .join('/');
  const backup = (path: string) => {
    const to = join(root, '.orbito', 'backup', today, rel(path));

    mkdirSync(dirname(to), { recursive: true });
    copyTree(path, to);
    result.backedUp.push(rel(to));
  };
  /**
   * Installs one Orbito item (a skill folder, an agent file, a command file) without losing anything of the person's:
   * - an item the person changed stays as it is; when Orbito's version is newer than the one the change was made on,
   *   the new version waits in `.orbito/incoming/` to be compared (`/orbito-update` walks the person through it);
   * - a skill's LOCAL.md (the team's own rules for it) is never replaced or removed.
   */
  const copy = (from: string, to: string, label: string) => {
    const key = rel(to);
    const waiting = join(root, INCOMING_DIR, key);
    const upstream = fingerprint(from);

    if (existsSync(to)) {
      const known = before?.items[key];

      // a project from before the manifest: an existing item with Orbito's name is taken as Orbito's
      if (before && !known) {
        result.conflicts.push(label);

        return;
      }
      if (known && fingerprint(to) !== known && !same(from, to)) {
        // changed by the person: theirs stays; a newer version from Orbito waits next to it
        if (upstream !== known) {
          rmSync(waiting, { recursive: true, force: true });
          copyTree(from, waiting);
          result.incoming.push(label);
        }
        after.items[key] = upstream !== known ? upstream : known;

        return;
      }
      if (!same(from, to) && !before) backup(to);
    }
    rmSync(waiting, { recursive: true, force: true });
    after.items[key] = upstream;
    if (same(from, to)) return;
    (existsSync(to) ? result.updated : result.added).push(label);
    const rules = join(to, LOCAL_RULES);
    const kept = existsSync(rules) && statSync(to).isDirectory() ? readFileSync(rules) : undefined;

    rmSync(to, { recursive: true, force: true });
    mkdirSync(dirname(to), { recursive: true });
    copyTree(from, to);
    if (kept) writeFileSync(rules, kept);
  };
  /** Removes a retired Orbito item, only if Orbito installed it; a project without the list cannot tell, so a copy is saved first. */
  const retire = (path: string, label: string) => {
    if (!existsSync(path)) return;
    const known = before?.items[rel(path)];

    if (before && !known) return;
    if (!before || fingerprint(path) !== known) backup(path);
    rmSync(path, { recursive: true, force: true });
    result.removed.push(label);
  };
  const claude = join(root, '.claude');

  // the skills and agents of every satellite that is on; agents exactly as shipped (personal model modes never touch them)
  for (const i of items) {
    const to = i.kind === 'skill' ? join(claude, 'skills', i.name) : join(claude, 'agents', `${i.name}.md`);

    copy(i.from, to, `${i.kind} ${i.name}`);
  }
  // the two model profiles belong to the orbit; the settings that pick one (team and personal) are never touched
  copy(join(tool, SATELLITES_DIR, 'orbit', 'models.json'), join(root, PROFILES), 'model profiles');
  // personal files stay out of the team's repository
  const ignore = join(root, '.gitignore');

  if (existsSync(ignore)) {
    const text = readFileSync(ignore, 'utf8');
    const missing = PERSONAL_FILES.filter((p) => !text.split(/\r?\n/).includes(p));

    if (missing.length) {
      writeFileSync(
        ignore,
        `${text.replace(/\s*$/, '\n')}\n# personal: each person's own Orbito settings and feedback notes\n${missing.join('\n')}\n`,
      );
      result.added.push(`.gitignore: ${missing.join(', ')}`);
    }
  }
  const commands = join(tool, 'templates/base/.claude/commands');

  if (existsSync(commands)) {
    for (const f of readdirSync(commands))
      copy(join(commands, f), join(claude, 'commands', f), `command /${f.replace(/\.md$/, '')}`);
  }
  // the container setup, pinned to this version of Orbito, only where it is used; a project moves to a container by running the update from the image
  const composeTemplate = join(tool, 'templates/base/compose.yaml');
  const runtimeFile = join(root, '.orbito', 'runtime');
  const inContainer =
    !!process.env.ORBITO_CONTAINER ||
    (existsSync(runtimeFile) && readFileSync(runtimeFile, 'utf8').trim() === 'docker');

  if (inContainer && existsSync(composeTemplate)) {
    const dir = mkdtempSync(join(tmpdir(), 'orbito-'));
    const filled = join(dir, 'compose.yaml');

    const composeFile = join(root, 'compose.yaml');
    const image = pinnedImage(
      toolVersion(tool),
      process.env.ORBITO_IMAGE_DIGEST,
      existsSync(composeFile) ? readFileSync(composeFile, 'utf8') : '',
    );

    writeFileSync(filled, fillCompose(readFileSync(composeTemplate, 'utf8'), image, adminHidden(root)));
    copy(filled, join(root, 'compose.yaml'), 'compose.yaml');
    rmSync(dir, { recursive: true, force: true });
    // every folder compose.yaml mounts must exist: a missing one would be created by Docker, owned by root on Linux
    for (const folder of ['public', 'src', 'content', 'reviews', 'requirements', 'comments']) {
      if (existsSync(join(root, folder))) continue;
      mkdirSync(join(root, folder));
      writeFileSync(join(root, folder, '.gitkeep'), '');
    }
    mkdirSync(join(root, 'site'), { recursive: true });
    // the status file is mounted on its own: it must exist, or Docker makes a folder in its place
    if (!existsSync(join(root, '.orbito/status.json'))) writeFileSync(join(root, '.orbito/status.json'), '{}\n');
  }
  for (const name of RETIRED_SKILLS) retire(join(claude, 'skills', name), `skill ${name}`);
  for (const name of RETIRED_AGENTS) retire(join(claude, 'agents', `${name}.md`), `agent ${name}`);
  // skills and agents of a satellite switched off (or gone): removed like retired ones, a changed one saved first
  for (const key of Object.keys(before?.items ?? {})) {
    const m = /^\.claude\/(skills|agents)\/([^/]+?)(\.md)?$/.exec(key);

    if (m && !(key in after.items)) retire(join(root, key), `${m[1] === 'skills' ? 'skill' : 'agent'} ${m[2]}`);
  }
  mkdirSync(dirname(manifestFile), { recursive: true });
  writeFileSync(manifestFile, `${JSON.stringify(after, null, 2)}\n`);
  // which Orbito left the project like this, for the board to compare with the engine it runs on; a format written by a
  // newer Orbito stays as it is (an older one must not claim to have lowered it)
  const projectFile = join(root, PROJECT_FILE);
  const known = readProjectVersion(existsSync(projectFile) ? readFileSync(projectFile, 'utf8') : null);

  writeFileSync(projectFile, `${JSON.stringify(projectVersionOf(after.version, known?.format), null, 2)}\n`);

  return result;
};
