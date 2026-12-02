/**
 * What a project remembers about the Orbito it was last updated with: `.orbito/project.json`, written by `create` and
 * by every update. The dev server compares it with the engine it runs on, so a project that moved on without its
 * engine (or the other way round) says so on the board instead of failing in a way nobody can explain. Pure: the
 * callers read and write the file.
 */
import type { ProjectProblem } from './load.ts';

export const PROJECT_FILE = '.orbito/project.json';
/** The layout of a project's files this Orbito reads (the file convention, `.orbito/`). Raised only with a migration. */
export const PROJECT_FORMAT = 1;
/** How the person updates: the command works on npm and in Docker; the npm script is the same thing by hand. */
const UPDATE = '`/orbito-update` in Claude Code (or `npm run update`)';

export type ProjectVersion = {
  schema: 1;
  /** The version of Orbito that last updated the project. */
  orbito: string;
  /** The project format it was left in. */
  format: number;
};

/** The file's content for a project left by this Orbito (`format` is never lowered, see `install.ts`). */
export const projectVersionOf = (orbito: string, format: number = PROJECT_FORMAT): ProjectVersion => ({
  schema: 1,
  orbito,
  format: Math.max(format, PROJECT_FORMAT),
});

/** The project's file read from its text, or `undefined` when it is not valid. Never throws. */
export const readProjectVersion = (text: string | null | undefined): ProjectVersion | undefined => {
  if (text == null) return undefined;
  try {
    const v = JSON.parse(text) as Record<string, unknown> | null;

    if (
      v &&
      typeof v === 'object' &&
      typeof v.orbito === 'string' &&
      typeof v.format === 'number' &&
      Number.isInteger(v.format) &&
      v.format >= 1
    )
      return { schema: 1, orbito: v.orbito, format: v.format };
  } catch {
    /* not valid: reported by checkProjectVersion */
  }

  return undefined;
};

/**
 * What the board should say about the project's version. `text` is the content of `.orbito/project.json`, or `null`
 * when there is no such file (a project older than the file: nothing to say); `engine` is the version of the Orbito
 * running now.
 */
export const checkProjectVersion = (text: string | null, engine: string): ProjectProblem[] => {
  if (text === null) return [];
  const file = PROJECT_FILE;
  const v = readProjectVersion(text);

  if (!v)
    return [
      {
        level: 'warning',
        file,
        message: `${file} cannot be read: run ${UPDATE} and it is written again`,
      },
    ];
  if (v.format > PROJECT_FORMAT)
    return [
      {
        level: 'error',
        file,
        message: `this project was made for a newer Orbito (project format ${v.format}, this Orbito reads up to ${PROJECT_FORMAT}): update Orbito with ${UPDATE}`,
      },
    ];
  if (engine !== '?' && v.orbito !== engine)
    return [
      {
        level: 'warning',
        file,
        message: `this project was last updated with Orbito ${v.orbito}, the engine is ${engine}: run ${UPDATE}`,
      },
    ];

  return [];
};
