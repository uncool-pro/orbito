/**
 * A person's own files on disk: where they live, where two of them lived before, and how the old ones move. The one
 * module that knows this; the paths themselves are named in core (`core/src/personal.ts`).
 *
 * Since 0.9.80 every personal file is in one folder, `.orbito/local/`, whose content git ignores and which a container
 * mounts as a folder.
 * Before, the model mode and the personal satellites were single files beside the team's (`LEGACY_PERSONAL_FILES`), and
 * a container mounted each one on its own: on a fresh clone, where these files never exist, Docker made a folder in
 * each place. Now:
 * - `orbito update` moves an old file to its new place (`movePersonalFiles`), never through a link;
 * - until then, readers read the old file when the new one is not there (`personalSource`), and writers start from it
 *   but write only the new one (`readPersonalForWrite`). The fallback stays until 1.0 (COMPATIBILITY.md);
 * - the folder has its own `.gitignore` (`*`, `!.gitignore`), committed, so every clone has the folder, owned by the
 *   person, and the project's `.gitignore` names what is in it, never the folder itself (`ignorePersonalFiles`).
 * Node's own modules only, like the rest of what the update and `create` use.
 */
import {
  accessSync,
  constants,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import {
  MODEL_SETTINGS_PATH,
  PERSON_SETTINGS_PATH,
  PERSONAL_FOLDER,
  PERSONAL_SATELLITES,
} from '@uncool-pro/orbito-core';

import { clearFolderInPlace, readJsonForWrite, safeProjectFile } from './files.ts';
import type { JsonForWrite } from './files.ts';

/**
 * Where a personal file lived before 0.9.80, by its path now. `orbito update` moves it; until 1.0 the board and
 * `orbito models` still read it while the new file is not there.
 */
export const LEGACY_PERSONAL_FILES: Readonly<Record<string, string>> = {
  [MODEL_SETTINGS_PATH]: '.orbito/settings.local.json',
  [PERSONAL_SATELLITES]: '.orbito/satellites.local.json',
};

/** Every place a personal file may be read from, the new one first: what a watcher of that file watches. */
export const personalPlaces = (rel: string): string[] => {
  const legacy = LEGACY_PERSONAL_FILES[rel];

  return legacy ? [rel, legacy] : [rel];
};

/** What is at a project path, without following a link; `undefined` when nothing is (or a part of the way is missing). */
const what = (root: string, rel: string) => {
  try {
    return lstatSync(join(root, rel), { throwIfNoEntry: false });
  } catch {
    return undefined;
  }
};

/**
 * The path to read a personal file from: the new place when anything is there, else the old place when a file (or a
 * link) is there, else the new place. A folder at the old place is what Docker left at a mount, never the person's
 * file. The caller reads the path through its usual safe read, so a link at either place is still refused there.
 */
export const personalSource = (root: string, rel: string): string => {
  const legacy = LEGACY_PERSONAL_FILES[rel];

  if (!legacy || what(root, rel)) return rel;
  const old = what(root, legacy);

  return old && !old.isDirectory() ? legacy : rel;
};

/**
 * A personal file before a write, like `readJsonForWrite`: where to write (always the new place) and what to start from.
 * A project not updated yet starts from the old file, so nothing the person chose is lost, and the old file is left as
 * it is (the update tidies it). A link or an unreadable file at the old place is refused, with the old path in `file`.
 * Any other path is read as `readJsonForWrite` reads it.
 */
export const readPersonalForWrite = (root: string, rel: string): JsonForWrite => {
  const source = personalSource(root, rel);

  if (source === rel) return readJsonForWrite(root, rel);
  const old = readJsonForWrite(root, source);

  if ('refused' in old) return old;
  const target = safeProjectFile(root, rel);

  if ('refused' in target) return { refused: target.refused, file: resolve(root, rel) };

  return { file: target.file, raw: old.raw, exists: false, fromOldPlace: true };
};

/** What the update did with the old personal files: each move, and what it left for the person. */
export type PersonalMove = { moved: string[]; warnings: string[] };

/**
 * Moves each old personal file to its new place, for `orbito update`. The new file wins: when both exist the old one is
 * left as it is, with a warning. Never through a link (at either place, a broken one too: warned and left). An empty
 * folder at the old place (Docker made it at the old single-file mount) is removed; one with files in it is left. The
 * content is copied as it is, byte for byte, then the old file removed. First, an empty folder at a personal file's new
 * place (a compose from before 0.9.80 mounted `.orbito/local/settings.json` on its own) is removed the same way, so the
 * board can write the file there again.
 */
export const movePersonalFiles = (root: string): PersonalMove => {
  const result: PersonalMove = { moved: [], warnings: [] };

  for (const rel of [PERSON_SETTINGS_PATH, MODEL_SETTINGS_PATH, PERSONAL_SATELLITES]) {
    const cleared = clearFolderInPlace(root, rel);

    if (cleared === 'removed')
      result.moved.push(
        `${rel}: the empty folder in the file's place removed (the board writes the file when it saves)`,
      );
    if (cleared === 'not-empty')
      result.warnings.push(
        `${rel} is a folder with files in it, where Orbito keeps a file: move what you need out of it, delete it, then run the update again`,
      );
  }

  for (const [rel, legacy] of Object.entries(LEGACY_PERSONAL_FILES)) {
    const old = what(root, legacy);

    if (!old) continue;
    const from = safeProjectFile(root, legacy);
    const to = safeProjectFile(root, rel);

    if ('refused' in from || 'refused' in to) {
      result.warnings.push(
        `${'refused' in from ? legacy : rel} is a link, or sits behind one: Orbito does not move files through links, so ${legacy} stays where it is. Make it a normal file, then run the update again`,
      );
      continue;
    }
    if (old.isDirectory()) {
      if (readdirSync(from.file).length)
        result.warnings.push(`${legacy} is a folder with files in it, where Orbito once kept a file: left as it is`);
      else rmdirSync(from.file);
      continue;
    }
    if (what(root, rel)) {
      result.warnings.push(
        `${legacy} and ${rel} both exist: Orbito uses ${rel} and left ${legacy} as it is. Compare the two, keep what you need in ${rel}, then delete ${legacy}`,
      );
      continue;
    }
    mkdirSync(dirname(to.file), { recursive: true });
    writeFileSync(to.file, readFileSync(from.file));
    rmSync(from.file);
    result.moved.push(`${legacy} moved to ${rel}`);
  }

  return result;
};

/** The folder's own `.gitignore`, committed: the folder is in every clone, owned by whoever cloned it, and nothing else in it ever is in git. */
export const PERSONAL_IGNORE_FILE = `${PERSONAL_FOLDER}/.gitignore`;
const PERSONAL_IGNORE = `# Orbito: your own settings, never committed. Only this file is, so the folder is in every clone\n*\n!.gitignore\n`;

/**
 * Makes the personal folder and its `.gitignore` when they are missing (a file the person changed is left as it is).
 * Through `safeProjectFile`, so never through a link. Says whether it wrote the `.gitignore`.
 */
const writePersonalIgnore = (root: string): boolean => {
  if (what(root, PERSONAL_IGNORE_FILE)) return false;
  // a folder this user cannot write (Docker made it for root on Linux): `ensurePersonalFolder` makes it again and then
  // writes the file, in a container; outside one there is nothing Orbito can do with it here
  if (what(root, PERSONAL_FOLDER)?.isDirectory()) {
    try {
      accessSync(join(root, PERSONAL_FOLDER), constants.W_OK);
    } catch {
      return false;
    }
  }
  const safe = safeProjectFile(root, PERSONAL_IGNORE_FILE);

  if ('refused' in safe) return false;
  mkdirSync(dirname(safe.file), { recursive: true });
  writeFileSync(safe.file, PERSONAL_IGNORE);

  return true;
};

/**
 * The personal folder, for a container that mounts it: it must be there and writable for the person. Since the folder
 * is committed (its `.gitignore`), a clone has it, owned by the person; a project cloned before may still have an
 * empty one Docker made for root on Linux, which the board (the person's user) could not write into: that one is made
 * again. A file in its place, or a folder Orbito cannot write with something in it, stops with the fix.
 */
export const ensurePersonalFolder = (root: string): void => {
  const folder = join(root, PERSONAL_FOLDER);
  const there = what(root, PERSONAL_FOLDER);

  if (there && !there.isDirectory())
    throw new Error(
      `${PERSONAL_FOLDER} is a file, where Orbito keeps your own files in a folder: move it away, then run the update again`,
    );
  if (there) {
    try {
      accessSync(folder, constants.W_OK);
    } catch {
      if (readdirSync(folder).length)
        throw new Error(
          `${PERSONAL_FOLDER} cannot be written by your user (Docker may have made it for root): give it back to your user (sudo chown -R "$(id -u)" ${PERSONAL_FOLDER}), then run the update again`,
        );
      rmdirSync(folder);
    }
  }
  mkdirSync(folder, { recursive: true });
  writePersonalIgnore(root);
};

/**
 * The lines of a project's `.gitignore` for personal files: what is in the folder (not the folder itself, which would
 * hide its own `.gitignore` from git) and the notes on Orbito. They stay next to the folder's `.gitignore` on purpose:
 * a teammate on a commit before it is still covered, and so is a folder whose `.gitignore` someone deleted.
 */
const IGNORE_HEADING = "# personal: each person's own Orbito settings and feedback notes";
const IGNORED = [`${PERSONAL_FOLDER}/*`, `!${PERSONAL_IGNORE_FILE}`, 'feedback.md'];
/** The line before 0.9.80-alpha.4: the whole folder, which keeps its `.gitignore` out of git. */
const FOLDER_LINE = new RegExp(`^/?${PERSONAL_FOLDER.replaceAll('.', '\\.')}/?(\\r?\\n|$)`, 'gm');
/** The line Orbito wrote for the old model-mode file, which `*.local.*` also covers. */
const OLD_IGNORED = LEGACY_PERSONAL_FILES[MODEL_SETTINGS_PATH] as string;
const OLD_IGNORED_LINE = new RegExp(`^${OLD_IGNORED.replaceAll('.', '\\.')}(?:\\r?\\n|$)`, 'gm');

/**
 * Keeps personal files out of the team's repository, and the personal folder in it:
 * - writes the folder's own `.gitignore` (`*`, `!.gitignore`) when it is missing, in every project;
 * - in a project with a `.gitignore`, puts `.orbito/local/*` and `!.orbito/local/.gitignore` where a line for the
 *   whole folder was (that line kept the folder's `.gitignore` out of git), and adds what is missing under a comment;
 * - takes out the line for the old model-mode file, but only where `*.local.*` still covers it: `.gitignore` is shared,
 *   and a teammate who has not updated yet may still have that file.
 * Says what changed, for the update's report: lines and files added (`added`), lines changed (`updated`).
 */
export const ignorePersonalFiles = (root: string): { added: string[]; updated: string[] } => {
  const result = { added: [] as string[], updated: [] as string[] };

  if (writePersonalIgnore(root))
    result.added.push(`${PERSONAL_IGNORE_FILE} (commit it: the folder is then in every clone)`);
  const file = join(root, '.gitignore');
  const safe = safeProjectFile(root, '.gitignore');

  if ('refused' in safe || !what(root, '.gitignore')?.isFile()) return result;
  const text = readFileSync(file, 'utf8');
  const folderLine = text.match(FOLDER_LINE) !== null;
  // every line Orbito writes is in the file's own line endings (Git for Windows writes CRLF)
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  let next = text;

  if (folderLine) {
    // the first line for the folder becomes the two lines; any other one goes
    let first = true;

    next = next.replace(FOLDER_LINE, (_line, end: string) => {
      if (!first) return '';
      first = false;

      return IGNORED.slice(0, 2).join(eol) + (end || eol);
    });
  }
  const lines = next.split(/\r?\n/);
  const missing = IGNORED.filter((p) => !lines.includes(p));
  const drop = lines.includes(OLD_IGNORED) && lines.includes('*.local.*');

  if (drop) next = next.replace(OLD_IGNORED_LINE, '');
  // the heading goes in once: an earlier update may have written it with the lines of its time
  const heading = lines.includes(IGNORE_HEADING) ? [] : ['', IGNORE_HEADING];

  if (missing.length) next = [next.replace(/\s*$/, ''), ...heading, ...missing, ''].join(eol);
  if (next === text) return result;
  writeFileSync(file, next);
  if (missing.length) result.added.push(`.gitignore: ${missing.join(', ')}`);
  if (folderLine)
    result.updated.push(
      `.gitignore: ${PERSONAL_FOLDER}/ is now ${IGNORED.slice(0, 2).join(' and ')} (the folder's own .gitignore is committed)`,
    );
  if (drop) result.updated.push(`.gitignore: ${OLD_IGNORED} taken out (*.local.* covers it)`);

  return result;
};
