/**
 * What Orbito owns inside a project: the skills (`.claude/skills/<name>`), the agents (`.claude/agents`) and Orbito's
 * commands (`.claude/commands`). One way to put them there, for a new project and for every update. What Orbito
 * installed is listed in `.orbito/managed.json` with a fingerprint of each item, so it can tell Orbito's items from the
 * person's own:
 * - an item of the person's with a name Orbito uses is never overwritten (reported as a conflict);
 * - an Orbito item the person changed stays as it is: the new version waits in `.orbito/incoming/` to be compared;
 * - retired Orbito items are removed only if Orbito installed them, and never one this update has just installed (a
 *   team's own satellite may use a name Orbito gave up);
 * - in a project without that list (made before it existed), a retired item is saved the same way before it goes;
 * - a skill's LOCAL.md (the team's own rules) is never deleted: a skill that goes with one is saved first.
 * What is on only for this person is listed in `.orbito/managed.local.json`, never in the shared list.
 * Uses Node's own modules only: a new project is made before Orbito's packages are installed.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { clearFolderInPlace, copyTree, readProjectText, safeProjectFile } from './files.ts';
import { migrationNote, migrationsSince } from './migrations.ts';
import { isNewerVersion } from './releases.ts';
import {
  PERSONAL_FOLDER,
  PROJECT_FILE,
  PROJECT_FORMAT,
  projectVersionOf,
  readProjectVersion,
  resolveSatellites,
  STATUS_PATH,
  TEAM_SETTINGS_PATH,
} from '@uncool-pro/orbito-core';

import {
  comparable,
  fingerprint,
  LOCAL_MANIFEST,
  LOCAL_RULES,
  MANIFEST,
  mergeManifests,
  AGENT_TOOLS,
  PROFILES,
} from './manifest.ts';
import type { InstalledSatellite, Manifest } from './manifest.ts';
import { ensurePersonalFolder, ignorePersonalFiles, movePersonalFiles } from './personal.ts';
import { gitCovered, readChoice, readPersonal, readSatellites, writeLocalExclude } from './shelf.ts';

/** Where Orbito's satellites live in the Orbito folder, and a team's own in its project. */
export const SATELLITES_DIR = 'satellites';
/** A newer version of an item the person changed is left here for them to compare, never over their copy. */
export const INCOMING_DIR = '.orbito/incoming';

/**
 * The files the board writes in a container that are mounted each on its own (compose.yaml): they must exist, or Docker
 * makes a folder in their place. Both are committed: the status file and the team's settings. A file that is there is
 * not touched. (A person's own files are in one folder, mounted as a folder: `personal.ts`.)
 */
const MOUNTED_FILES = [STATUS_PATH, TEAM_SETTINGS_PATH];

/**
 * Stops with a plain message when one of the paths the container mounts writable (those files and the personal folder)
 * is a link (a broken one too), or sits behind one: it would be written through to a place outside the project, and the
 * container would mount that place. Nothing is written first.
 */
export const checkMountedFiles = (root: string): void => {
  for (const file of [...MOUNTED_FILES, PERSONAL_FOLDER]) {
    if (!('refused' in safeProjectFile(root, file))) continue;
    throw new Error(
      `${file} is a link, or sits behind one. Orbito does not write through links, so the update stops here: remove the link, make it a normal file (or folder), and run the update again`,
    );
  }
};

/** Whether the project runs in the container (the update runs in it, or the project says so). */
const runsInContainer = (root: string): boolean => {
  const runtimeFile = join(root, '.orbito', 'runtime');

  return (
    !!process.env.ORBITO_CONTAINER || (existsSync(runtimeFile) && readFileSync(runtimeFile, 'utf8').trim() === 'docker')
  );
};

/** What the board writes in a container exists before it starts: the files mounted on their own, and the personal folder. */
export const ensureMountedFiles = (root: string): void => {
  checkMountedFiles(root);
  ensurePersonalFolder(root);
  for (const file of MOUNTED_FILES) {
    const path = join(root, file);

    // Docker made an empty folder where the file was missing: it is the file's place, so the update puts the file there.
    // A folder with something in it is the person's: stop, and say so
    if (existsSync(path) && statSync(path).isDirectory()) {
      if (readdirSync(path).length)
        throw new Error(
          `${file} is a folder with files in it, where Orbito keeps a file: move them away, then run the update again`,
        );
      rmdirSync(path);
    }
    if (existsSync(path)) continue;
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), '{}\n');
  }
};

/** Skills renamed or removed in Orbito: deleted from projects so two versions do not compete. */
const RETIRED_SKILLS = [
  'orbito-lead',
  'ux-design',
  'requirements',
  'rapid-prototyping',
  'landing-page',
  'sales-copy',
  'ux-review',
  'requirements-sync',
  // the hi-fi screens' skill had the name of its satellite, the UI Design moon
  'ui-design',
  // synthetic users: nobody used them; a research satellite will do research properly
  'synthetic-usability',
];
/** Skills that moved from the retired `requirements` satellite into `ux-design`: a team's own copy needs another name. */
const MOVED_TO_UX = ['user-stories', 'prototype-scope', 'value-proposition'];
/** Agents whose work moved to other roles. */
const RETIRED_AGENTS = ['prototyper', 'copywriter', 'business-analyst', 'synthetic-user'];

/**
 * The retired skills and agents a project's own text still names, so the person's AI is not sent to something gone. A
 * name with a dash counts on its own; a plain word ("requirements") only as a name: in backticks, after / or @.
 */
export const retiredNamed = (text: string, names: string[]): string[] =>
  names.filter((name) => {
    const n = name.replaceAll('-', '\\-');

    return new RegExp(name.includes('-') ? `(?<![\\w-])${n}(?![\\w-])` : `(?:\`|/|@)${n}(?![\\w-])`).test(text);
  });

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

/** The fields of the list this Orbito writes itself; any other is kept as it was. */
const MANIFEST_FIELDS = ['version', 'items', 'satellites', 'replaced'];

/**
 * Stops an update that would take a project back to what an older Orbito understands: a project format newer than this
 * one reads is refused before anything is touched. A project last updated by a newer Orbito is only a warning: going
 * back to an older version is an update with the older number, on purpose.
 */
const checkProject = (root: string, version: string): string[] => {
  const file = join(root, PROJECT_FILE);
  const known = readProjectVersion(existsSync(file) ? readFileSync(file, 'utf8') : null);

  if (!known) return [];
  if (known.format > PROJECT_FORMAT)
    throw new Error(
      `this project was left by a newer Orbito (${known.orbito}, project format ${known.format}; this Orbito, ${version}, reads up to ${PROJECT_FORMAT}): run the update with --pull to move Orbito to the newest release first`,
    );
  if (version !== '?' && isNewerVersion(known.orbito, version))
    return [
      `this project was last updated with Orbito ${known.orbito}, newer than this one (${version}): Orbito's skills and agents go back to ${version}'s versions`,
    ];

  return [];
};

/** One file of the list of what Orbito installed, or `null` when it does not exist. */
const readManifest = (file: string, name: string): { manifest: Manifest; extra: [string, unknown][] } | null => {
  if (!existsSync(file)) return null;
  try {
    const manifest = JSON.parse(readFileSync(file, 'utf8')) as Partial<Manifest> | null;

    if (manifest && typeof manifest.items === 'object' && manifest.items)
      return {
        manifest: {
          version: manifest.version ?? '?',
          items: manifest.items,
          satellites: manifest.satellites,
          replaced: manifest.replaced,
        },
        // fields a newer Orbito wrote: written back as they are, the file grows only
        extra: Object.entries(manifest).filter(([field]) => !MANIFEST_FIELDS.includes(field)),
      };
  } catch {
    /* reported below */
  }
  throw new Error(
    `${name} cannot be read (is there a merge conflict?): fix the file or restore it from git, then run the update again`,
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

  return comparable(readFileSync(a)).equals(comparable(readFileSync(b)));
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
  /** Of those, the ones on only because of this person's own file (`PERSONAL_SATELLITES`). */
  personal: string[];
  /**
   * Orbito's satellites the team replaced with its own version: Orbito's is not installed, the team's works in its
   * place. `changed`: Orbito's version is new since the last update, worth comparing with the team's (`path`).
   */
  replaced: { id: string; by: string; path: string; changed: boolean }[];
  /** Things Orbito ignored and the person should know (a mistake in their own file, features a team satellite declared). */
  warnings: string[];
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
    personal: [],
    replaced: [],
    warnings: [],
  };
  const manifestFile = join(root, MANIFEST);
  const localManifestFile = join(root, LOCAL_MANIFEST);
  // both lists together: an item this person launched is Orbito's here even when the shared list (a colleague's) lacks it
  result.warnings.push(...checkProject(root, toolVersion(tool)));
  // the migration guides this project needs, from the version that last updated it (read before it is rewritten below)
  const lastFile = join(root, PROJECT_FILE);
  const guides = migrationsSince(
    tool,
    readProjectVersion(existsSync(lastFile) ? readFileSync(lastFile, 'utf8') : null)?.orbito,
    toolVersion(tool),
  );
  if (guides.length && existsSync(join(root, MANIFEST))) result.warnings.push(migrationNote(guides));
  const teamList = readManifest(manifestFile, MANIFEST);
  const localList = readManifest(localManifestFile, LOCAL_MANIFEST);
  const before = mergeManifests(teamList?.manifest ?? null, localList?.manifest ?? null);
  const after: Manifest = { version: toolVersion(tool), items: {}, satellites: {} };

  // a link where the container will mount a file stops the update before anything is written
  if (runsInContainer(root)) checkMountedFiles(root);

  // which satellites are on, and what each brings; anything wrong stops the update before a file is touched
  const official = readSatellites(join(tool, SATELLITES_DIR), 'official');
  const local = readSatellites(join(root, SATELLITES_DIR), 'local');
  const { personal, warnings: personalWarnings } = readPersonal(root);
  const {
    all,
    on,
    errors,
    warnings,
    personal: launched,
    replaced,
  } = resolveSatellites({
    official: official.satellites,
    local: local.satellites,
    choice: readChoice(root),
    personal,
  });

  result.warnings.push(...official.warnings, ...local.warnings, ...personalWarnings, ...warnings);
  result.personal = launched.on;
  // local: the satellite's own folder says so, or only this person's file turns it on
  const isLocal = (s: { id: string; scope?: string }) => s.scope === 'local' || launched.on.includes(s.id);
  const items: { kind: 'skill' | 'agent'; name: string; from: string; satellite: string }[] = [];
  const owner = new Map<string, string>();

  errors.unshift(...official.errors, ...local.errors);
  // what the person turned off for themselves stays installed: it is the team's, and deleting a committed file here is one
  // careless commit away from deleting it for everyone (the AI is told not to use it, see the orbito skill)
  const installing = all.filter((s) => on.includes(s) || launched.off.includes(s.id));

  for (const s of installing) {
    const dir = (s.source === 'official' ? official.dirs : local.dirs).get(s.id) as string;
    const entry: InstalledSatellite = {
      title: s.title,
      description: s.description,
      source: s.source,
      scope: isLocal(s) ? 'local' : 'team',
      ...(s.extends ? { extends: s.extends } : {}),
      skills: [],
      agents: [],
    };
    const add = (kind: 'skill' | 'agent', name: string, from: string) => {
      const key = `${kind} ${name}`;
      const other = owner.get(key);

      if (other)
        errors.push(
          `the ${kind} ${name} is in two satellites, ${other} and ${s.id}: one name, one place${kind === 'skill' && MOVED_TO_UX.includes(name) ? ` (${name} moved into ux-design when the requirements satellite was retired: give yours another name, or put your rules in a LOCAL.md next to Orbito's skill)` : ''}`,
        );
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
    if (on.includes(s)) result.satellites.push(s.id);
  }
  // the process the project follows comes with a satellite that is off: it would go without a word, so say how to keep it
  const following = /^process\s*:\s*`?(process-[a-z0-9-]+)`?\s*$/im.exec(
    readProjectText(root, '.orbito/process.md') ?? '',
  )?.[1];

  if (following && !items.some((i) => i.kind === 'skill' && i.name === following.toLowerCase())) {
    const holder = all.find((s) =>
      existsSync(
        join(
          (s.source === 'official' ? official.dirs : local.dirs).get(s.id) ?? '',
          'skills',
          following.toLowerCase(),
          'SKILL.md',
        ),
      ),
    );

    if (holder)
      result.warnings.push(
        `the project follows ${following} (.orbito/process.md), which comes with the ${holder.title} satellite, and that satellite is off, so the process is not installed: add "${holder.id}" to .orbito/satellites.json (for the team) or switch it on for yourself on the Satellites page, then update again`,
      );
  }
  // Orbito's version of a replaced satellite stays in the Orbito folder, for the team to compare with its own
  for (const [id, by] of Object.entries(replaced)) {
    const path = official.dirs.get(id) as string;
    const print = fingerprint(path);
    const was = before?.replaced?.[id];

    after.replaced = { ...after.replaced, [id]: { by, fingerprint: print } };
    result.replaced.push({ id, by, path, changed: !!was && was.fingerprint !== print });
  }
  if (errors.length) throw new Error(`the satellites of this project need fixing first:\n  - ${errors.join('\n  - ')}`);
  // a person's own files from before 0.9.80 move into their folder (the readers above found them in either place)
  const personalMove = movePersonalFiles(root);

  result.updated.push(...personalMove.moved);
  result.warnings.push(...personalMove.warnings);
  // an empty folder Docker left where a file mounted on its own belongs, in a container or not (the board's hint for a
  // folder in a file's place sends people to the update)
  for (const file of MOUNTED_FILES)
    if (clearFolderInPlace(root, file) === 'removed')
      result.updated.push(`${file}: the empty folder in the file's place removed`);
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
        after.items[key] = upstream;

        return;
      }
      if (!same(from, to) && !before) backup(to);
    }
    rmSync(waiting, { recursive: true, force: true });
    after.items[key] = upstream;
    if (same(from, to)) return;
    (existsSync(to) ? result.updated : result.added).push(label);
    // a skill folder is emptied around its LOCAL.md, which never leaves the disk, not even for a moment
    const keepsRules = existsSync(join(to, LOCAL_RULES)) && statSync(to).isDirectory() && statSync(from).isDirectory();

    if (keepsRules) {
      for (const n of readdirSync(to)) if (n !== LOCAL_RULES) rmSync(join(to, n), { recursive: true, force: true });
    } else rmSync(to, { recursive: true, force: true });
    mkdirSync(dirname(to), { recursive: true });
    copyTree(from, to, keepsRules ? (src) => src !== join(from, LOCAL_RULES) : undefined);
  };
  /**
   * Removes a retired Orbito item, only if Orbito installed it and this update did not just install it again (a team's
   * satellite with a name Orbito gave up). A copy is saved first when the project cannot tell (no list), when the item
   * was changed, and when a skill has the team's own rules (LOCAL.md), which an update never deletes.
   */
  const retire = (path: string, label: string) => {
    if (!existsSync(path) || rel(path) in after.items) return;
    const known = before?.items[rel(path)];

    if (before && !known) return;
    if (!before || fingerprint(path) !== known || existsSync(join(path, LOCAL_RULES))) backup(path);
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
  // and what their tiers are in other agent tools: a team that corrects a model id keeps its version, Orbito's waits beside it
  const agentTools = join(tool, SATELLITES_DIR, 'orbit', 'model-tools.json');

  if (existsSync(agentTools)) copy(agentTools, join(root, AGENT_TOOLS), 'model tools');
  // everything whose scope is local stays out of `git status` (the managed block in `.git/info/exclude`), never out of `.gitignore`
  const localSatellites = new Set(on.filter(isLocal).map((s) => s.id));
  const localPaths = [
    // a satellite folder of the team's own that is marked local, on or not: it is never committed
    ...local.satellites.filter((s) => s.scope === 'local').map((s) => `${SATELLITES_DIR}/${s.id}/`),
    ...items
      .filter((i) => localSatellites.has(i.satellite) && !result.conflicts.includes(`${i.kind} ${i.name}`))
      .map((i) => (i.kind === 'skill' ? `.claude/skills/${i.name}/` : `.claude/agents/${i.name}.md`)),
  ];

  // in the admin container the git history is covered (an empty folder): there is no repository to write to, so the
  // person is told which paths to keep out of git status themselves
  if (process.env.ORBITO_CONTAINER && gitCovered(root)) {
    if (localPaths.length)
      result.warnings.push(
        `the update runs without the project's git history, so these stay visible in git status until you add them to .git/info/exclude: ${localPaths.join(', ')}`,
      );
  } else writeLocalExclude(root, localPaths);
  // personal files stay out of the team's repository
  const ignored = ignorePersonalFiles(root);

  result.added.push(...ignored.added);
  result.updated.push(...ignored.updated);
  const commands = join(tool, 'templates/base/.claude/commands');

  if (existsSync(commands)) {
    for (const f of readdirSync(commands))
      copy(join(commands, f), join(claude, 'commands', f), `command /${f.replace(/\.md$/, '')}`);
  }
  // the container setup, pinned to this version of Orbito, only where it is used; a project moves to a container by running the update from the image
  const composeTemplate = join(tool, 'templates/base/compose.yaml');
  const inContainer = runsInContainer(root);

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
    // the container setup is not one of the person's items: a compose that differs from Orbito's (a tag changed by hand,
    // one written before Orbito listed it) would leave out what the new version needs (the folders it mounts), so it is
    // saved in the backup and replaced, never kept with the new one waiting in incoming/
    const known = before?.items['compose.yaml'];

    if (existsSync(composeFile) && !same(filled, composeFile) && (!known || fingerprint(composeFile) !== known)) {
      backup(composeFile);
      rmSync(composeFile, { force: true });
      result.warnings.push(
        "compose.yaml was not Orbito's, so it was saved in .orbito/backup and replaced: this version needs its own (the folders it mounts); carry over any change of yours by hand",
      );
    }
    copy(filled, composeFile, 'compose.yaml');
    rmSync(dir, { recursive: true, force: true });
    // every folder compose.yaml mounts must exist: a missing one would be created by Docker, owned by root on Linux
    for (const folder of ['public', 'src', 'content', 'reviews', 'requirements', 'satellites', 'comments']) {
      if (existsSync(join(root, folder))) continue;
      mkdirSync(join(root, folder));
      writeFileSync(join(root, folder, '.gitkeep'), '');
    }
    mkdirSync(join(root, 'site'), { recursive: true });
    // what the board writes must exist: a single file mounted that is missing would become a folder
    ensureMountedFiles(root);
  }
  for (const name of RETIRED_SKILLS) retire(join(claude, 'skills', name), `skill ${name}`);
  for (const name of RETIRED_AGENTS) retire(join(claude, 'agents', `${name}.md`), `agent ${name}`);
  // the project's own CLAUDE.md is the person's: never changed, only a reminder of what it still names
  const named = retiredNamed(readProjectText(root, 'CLAUDE.md') ?? '', [
    ...RETIRED_SKILLS.filter((n) => !existsSync(join(claude, 'skills', n))),
    ...RETIRED_AGENTS.filter((n) => !existsSync(join(claude, 'agents', `${n}.md`))),
  ]);

  if (named.length)
    result.warnings.push(
      `CLAUDE.md still names ${named.join(', ')}, which Orbito no longer has: ask your AI to take them out (the migration guide, part 7)`,
    );
  // skills and agents of a satellite switched off (or gone): removed like retired ones, a changed one saved first
  for (const key of Object.keys(before?.items ?? {})) {
    const m = /^\.claude\/(skills|agents)\/([^/]+?)(\.md)?$/.exec(key);

    if (m && !(key in after.items)) retire(join(root, key), `${m[1] === 'skills' ? 'skill' : 'agent'} ${m[2]}`);
  }
  // the shared list holds only what the team's choice installed; what is on only here goes to the personal list
  const localKeys = new Set(
    items
      .filter((i) => localSatellites.has(i.satellite))
      .map((i) => (i.kind === 'skill' ? `.claude/skills/${i.name}` : `.claude/agents/${i.name}.md`)),
  );
  const split = (local: boolean): Manifest => {
    const pick = <T>(record: Record<string, T> | undefined, isMine: (key: string, value: T) => boolean) =>
      Object.fromEntries(Object.entries(record ?? {}).filter(([k, v]) => isMine(k, v) === local));
    const replacedHere = pick(after.replaced, (_, r) => localSatellites.has(r.by));

    return {
      version: after.version,
      items: pick(after.items, (k) => localKeys.has(k)),
      satellites: pick(after.satellites, (_, s) => s.scope === 'local'),
      ...(Object.keys(replacedHere).length ? { replaced: replacedHere } : {}),
    };
  };
  const mine = split(true);

  mkdirSync(dirname(manifestFile), { recursive: true });
  const withExtra = (list: Manifest, extra: [string, unknown][] = []) =>
    `${JSON.stringify(Object.fromEntries([...Object.entries(list), ...extra]), null, 2)}\n`;

  writeFileSync(manifestFile, withExtra(split(false), teamList?.extra));
  if (
    Object.keys(mine.items).length ||
    Object.keys(mine.satellites ?? {}).length ||
    mine.replaced ||
    localList?.extra.length
  )
    writeFileSync(localManifestFile, withExtra(mine, localList?.extra));
  else rmSync(localManifestFile, { force: true });
  // which Orbito left the project like this, for the board to compare with the engine it runs on; a format written by a
  // newer Orbito stays as it is (an older one must not claim to have lowered it)
  const projectFile = join(root, PROJECT_FILE);
  const projectText = existsSync(projectFile) ? readFileSync(projectFile, 'utf8') : null;
  const known = readProjectVersion(projectText);
  // its other fields, written by a newer Orbito, stay as they are
  const projectRaw = (known && projectText ? JSON.parse(projectText) : {}) as Record<string, unknown>;
  const projectExtra = Object.entries(projectRaw).filter(([field]) => !['schema', 'orbito', 'format'].includes(field));
  const project = [...Object.entries(projectVersionOf(after.version, known?.format)), ...projectExtra];

  writeFileSync(projectFile, `${JSON.stringify(Object.fromEntries(project), null, 2)}\n`);

  return result;
};
