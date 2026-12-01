/**
 * Small file helpers shared by the CLI and the dev server. Node built-ins only: `create` uses the CLI's files before
 * anything is installed in the project.
 */
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative } from 'node:path';

/**
 * Copies a file or a folder with everything in it, like `cpSync(from, to, { recursive: true, filter })`: into a folder
 * that already exists, files of the same name replaced, links copied as links. Done one file at a time because
 * `cpSync` of a folder fails with EACCES on a folder shared from macOS into Podman's machine (virtiofs), while copying
 * single files works there. `filter` sees every path (folders too); `false` leaves it out with everything under it.
 * A link already standing where something is copied is removed first, never written through.
 */
export const copyTree = (from: string, to: string, filter?: (src: string) => boolean): void => {
  if (filter && !filter(from)) return;
  const what = lstatSync(from);

  if (lstatSync(to, { throwIfNoEntry: false })?.isSymbolicLink()) rmSync(to, { force: true });
  if (what.isSymbolicLink()) {
    mkdirSync(dirname(to), { recursive: true });
    rmSync(to, { recursive: true, force: true });
    symlinkSync(readlinkSync(from), to);
  } else if (what.isDirectory()) {
    mkdirSync(to, { recursive: true });
    for (const name of readdirSync(from)) copyTree(join(from, name), join(to, name), filter);
  } else {
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(from, to);
  }
};

/** True when `file` is inside `dir`, by its path alone (works with Windows separators and drive letters). */
export const inside = (dir: string, file: string): boolean => {
  const rel = relative(dir, file);

  return !!rel && !rel.startsWith('..') && !isAbsolute(rel);
};

/**
 * True when `file` exists and is inside `dir` once every link on the way is followed: a link inside the project that
 * points elsewhere is not a project file. Use it before reading a path that came from outside (the browser, a mockup).
 */
export const insideForReal = (dir: string, file: string): boolean => {
  if (!inside(dir, file) || !existsSync(file)) return false;
  try {
    return inside(realpathSync(dir), realpathSync(file));
  } catch {
    return false;
  }
};

/** The JSON in a file, or `fallback` when the file is missing or cannot be read as JSON. */
export const readJson = <T>(file: string, fallback: T): T => {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch {
    return fallback;
  }
};
