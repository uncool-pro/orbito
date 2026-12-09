// The file helpers of the CLI, under the name the plugin's parts import them by, and the one way the plugin reaches a
// project file that may be written or whose content ends up on the board.
import { relative, resolve, sep } from 'node:path';

import { notAFileHint, safeProjectFile } from '@uncool-pro/orbito-cli/files';
import { readPersonalForWrite } from '@uncool-pro/orbito-cli/personal';

import { RequestError } from './errors.ts';

export {
  hasConflict,
  inside,
  insideForReal,
  notAFileHint,
  notFiles,
  readJson,
  readJsonState,
  readProjectJson,
  readProjectText,
  safeProjectFile,
  walkFiles,
} from '@uncool-pro/orbito-cli/files';

const posix = (p: string) => p.split(sep).join('/');

/**
 * The path of a project file Orbito may write, or a `RequestError` (403) with a plain message: a link anywhere on the
 * way (a broken one too) or a path outside the project. Nothing is ever written through a link.
 */
export const writablePath = (root: string, rel: string): string => {
  const safe = safeProjectFile(root, rel);

  if ('file' in safe) return safe.file;
  const shown = posix(relative(resolve(root), resolve(root, rel)));

  throw new RequestError(
    safe.refused === 'link'
      ? `${shown} is, or sits behind, a link: Orbito does not write through links. Replace it with a normal file or folder`
      : `${shown} is not inside the project`,
    403,
  );
};

/** The path of a project file Orbito may read, or `undefined` when a link is on the way or it leaves the project. */
export const readablePath = (root: string, rel: string): string | undefined => {
  const safe = safeProjectFile(root, rel);

  return 'file' in safe ? safe.file : undefined;
};

/**
 * A JSON file a writer is about to change, as `{ file, raw, exists }` (`raw` is `{}` when the file is not there yet), or a
 * `RequestError` with a plain message: a link or a path outside the project (403), a folder where the file belongs, a
 * merge conflict or text that is not JSON (409: writing would lose what is in it). Every writer reads through this. A
 * person's file in a project not updated yet starts from its old place and is written only to the new one
 * (`readPersonalForWrite`); a refusal then names the old file.
 */
export const readForWrite = (
  root: string,
  rel: string,
): { file: string; raw: unknown; exists: boolean; fromOldPlace?: boolean } => {
  // a link or a path outside the project throws here, with the message for it
  writablePath(root, rel);
  const read = readPersonalForWrite(root, rel);

  if (!('refused' in read)) return read;
  const shown = posix(relative(resolve(root), read.file));

  // a link at the old place of a person's file: the same 403, with the same message, as at the new one
  if (read.refused === 'link' || read.refused === 'outside') writablePath(root, shown);
  if (read.refused === 'not-a-file') throw new RequestError(notAFileHint(shown), 409);
  throw new RequestError(`${shown} cannot be read: fix the file (is there a merge conflict?), then try again`, 409);
};
