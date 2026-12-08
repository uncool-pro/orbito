/**
 * Where a person's own files live: one folder, `.orbito/local/`, git-ignored, never in a build. Everything Orbito keeps
 * for one person on one computer goes in it, so a project names one personal path (in `.gitignore`, and in Docker one
 * folder mounted writable: a missing folder is simply created, where a missing single file would become a folder).
 *
 *   `.orbito/local/settings.json`    "Only me": the person's name and role (`core/src/settings.ts`)
 *   `.orbito/local/models.json`      the person's own model mode (`orbito models`, the switch in the top bar)
 *   `.orbito/local/satellites.json`  the satellites the person launched or turned off for themselves (`satellites.ts`)
 *
 * Only the paths are here (the board shows them, core's messages name them). Reading and writing them on disk, and the
 * places two of them had before 0.9.80, belong to the CLI's `personal.ts`.
 */

/** The folder of a person's own files. */
export const PERSONAL_FOLDER = '.orbito/local';
/** A person's name and role. */
export const PERSON_SETTINGS_PATH = `${PERSONAL_FOLDER}/settings.json`;
/** A person's own model mode (`models`: `optimal` or `high`). */
export const MODEL_SETTINGS_PATH = `${PERSONAL_FOLDER}/models.json`;
/** A person's own launch of satellites (`{ "satellites": [...], "off": [...] }`). */
export const PERSONAL_SATELLITES = `${PERSONAL_FOLDER}/satellites.json`;
