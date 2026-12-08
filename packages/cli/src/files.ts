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
  statSync,
  symlinkSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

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

/** What `safeProjectFile` says: the absolute path, or why the path was refused. */
export type SafePath = { file: string } | { refused: 'outside' | 'link' };

/**
 * The path `rel` (or an absolute one) as a project file Orbito may read or write, or the reason it may not. Every part
 * of the path from the project folder down to the file is looked at with `lstat`: a link anywhere on the way, a broken
 * one too, is refused, because a write would go through it to a place outside the project (and a read would put what
 * is there into the board or a build). The file need not exist yet: what does exist of the path is checked. A link
 * above the project folder itself is the person's own business and is not looked at.
 */
export const safeProjectFile = (root: string, rel: string): SafePath => {
  const base = resolve(root);
  const file = resolve(base, rel);

  if (!inside(base, file)) return { refused: 'outside' };
  let current = base;
  let deepest = base;

  for (const part of relative(base, file).split(sep)) {
    current = join(current, part);
    let what: ReturnType<typeof lstatSync>;

    try {
      what = lstatSync(current);
    } catch {
      break;
    }
    if (what.isSymbolicLink()) return { refused: 'link' };
    deepest = current;
  }

  return deepest === base || insideForReal(base, deepest) ? { file } : { refused: 'outside' };
};

/** Folders no walk goes into: other people's code, build output, Orbito's own files, git. */
export const SKIP_DIRS = new Set(['node_modules', 'dist', '.orbito', '.git']);

/**
 * Every file under `dir` (whose name matches `match`, when given). A link that leads out of the project (or nowhere)
 * is not project code and is left out; a folder reached twice (a link back to a parent) is read once, so a loop ends.
 * Use it, not a walk of your own, for anything that reads or runs what it finds.
 */
export const walkFiles = (
  root: string,
  dir: string,
  { match, skip = SKIP_DIRS }: { match?: RegExp; skip?: Set<string> } = {},
  out: string[] = [],
  seen = new Set<string>(),
): string[] => {
  if (!existsSync(dir) || (resolve(dir) !== resolve(root) && !insideForReal(root, dir))) return out;
  // the folder the walk starts in counts as read: a link back to it is not entered again
  seen.add(realpathSync(dir));
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = join(dir, name);

    if (!insideForReal(root, p)) continue;
    if (!statSync(p).isDirectory()) {
      if (!match || match.test(name)) out.push(p);
    } else if (!seen.has(realpathSync(p))) {
      seen.add(realpathSync(p));
      walkFiles(root, p, { match, skip }, out, seen);
    }
  }

  return out;
};

/** The JSON in a file, or `fallback` when the file is missing or cannot be read as JSON. */
export const readJson = <T>(file: string, fallback: T): T => {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch {
    return fallback;
  }
};
