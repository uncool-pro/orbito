import { isModelMode } from './models.ts';
import type { ModelMode } from './models.ts';

/**
 * Orbito's settings: small files, each read through one function here, so that where a setting lives and who may
 * change it is decided in one place. The person's files sit in their own folder (`personal.ts`).
 *
 *   `.orbito/local/settings.json`  "Only me": one person's name and role. Stays on this computer, never in git.
 *   `.orbito/settings.json`        "This project": what the whole team shares, saved in the repository. It also holds
 *                                  the model mode (`models`, `orbito models --team`).
 *   `.orbito/local/models.json`    one person's own model mode (`models`, `orbito models`, the switch in the top bar).
 *                                  Git-ignored. A field is never moved between the person's two files.
 *
 * The files grow only: a field this Orbito does not know (written by a newer one) is skipped when reading and kept as it
 * is when writing. The parsers are pure and tolerant: a missing file, a broken value or a stranger's field never throws,
 * the default takes its place.
 */

export const TEAM_SETTINGS_PATH = '.orbito/settings.json';

/** The role a person works in. It shows next to the name on comments and says which stage of a feature is theirs. */
export const ROLES = ['dev', 'ux', 'ui', 'pm'] as const;
export type Role = (typeof ROLES)[number];

export const isRole = (v: unknown): v is Role => typeof v === 'string' && (ROLES as readonly string[]).includes(v);

/** What the team shares. Both switches are off until the team turns them on. */
export type TeamSettings = {
  /** Features carry a stage (Requirements → UX → UI → Ready), shown in Product mode. */
  handoverStages: boolean;
  /** Features carry a work status (To do … Dropped), as the board always had them. */
  workStatus: boolean;
  /** Changes are reviewed screen by screen in stages (UX → UI → approved), each stage a version of its own. */
  reviewStages: boolean;
  /** The team's default model mode, when the file says one. */
  models?: ModelMode;
};

export const DEFAULT_TEAM_SETTINGS: TeamSettings = { handoverStages: false, workStatus: false, reviewStages: false };

/** What one person keeps on their own computer. */
export type PersonSettings = {
  name?: string;
  role?: Role;
  /** The hints in the prototype (a click that leads nowhere lights what can be clicked). A missing field means on. */
  prototypeHints?: boolean;
};

/** The longest name Orbito signs a comment with. */
export const MAX_NAME = 80;

const isObject = (raw: unknown): raw is Record<string, unknown> =>
  !!raw && typeof raw === 'object' && !Array.isArray(raw);

const asObject = (raw: unknown): Record<string, unknown> => (isObject(raw) ? raw : {});

/** The team's settings from the parsed content of `.orbito/settings.json` (anything that is not an object reads as empty). */
export const parseTeamSettings = (raw: unknown): TeamSettings => {
  const o = asObject(raw);

  return {
    handoverStages: o.handoverStages === true,
    workStatus: o.workStatus === true,
    reviewStages: o.reviewStages === true,
    ...(isModelMode(o.models) ? { models: o.models } : {}),
  };
};

/** One person's settings from the parsed content of `.orbito/local/settings.json`. */
export const parsePersonSettings = (raw: unknown): PersonSettings => {
  const o = asObject(raw);
  const name = typeof o.name === 'string' ? o.name.trim() : '';

  return {
    ...(name && name.length <= MAX_NAME && !/[\r\n]/.test(name) ? { name } : {}),
    ...(isRole(o.role) ? { role: o.role } : {}),
    ...(typeof o.prototypeHints === 'boolean' ? { prototypeHints: o.prototypeHints } : {}),
  };
};

/** The model mode a person chose, from the parsed content of `.orbito/local/models.json` (`undefined` when it says none). */
export const parseModelChoice = (raw: unknown): ModelMode | undefined => {
  const mode = asObject(raw).models;

  return isModelMode(mode) ? mode : undefined;
};

/** What the board may change in a file: only these fields. For the person's file `null` takes a field away; the team's two switches take only true or false. */
export type TeamChange = { handoverStages?: unknown; workStatus?: unknown; reviewStages?: unknown };
export type PersonChange = { name?: unknown; role?: unknown; prototypeHints?: unknown };
/** The file's content after a change, or the reason the change is refused. */
/** `unusable`: the file holds valid JSON that is not an object; writing would lose it, so it is refused (the person fixes the file). */
export type SettingsResult = { raw: Record<string, unknown> } | { error: string; unusable?: true };

const NOT_AN_OBJECT = { error: 'the file is not a JSON object', unusable: true } as const;

const isBlank = (v: unknown) => v === undefined;

/**
 * The content of `.orbito/settings.json` after a change: the two switches, nothing else. Everything else in the file
 * (the model mode, a field of a newer Orbito) is kept as it was.
 */
export const changeTeamSettings = (raw: unknown, change: TeamChange): SettingsResult => {
  if (!isObject(raw)) return NOT_AN_OBJECT;
  const next = { ...raw };
  const known = ['handoverStages', 'workStatus', 'reviewStages'] as const;

  if (known.every((k) => isBlank(change[k])))
    return { error: 'nothing to change: send handoverStages, workStatus or reviewStages' };
  for (const key of known) {
    const value = change[key];

    if (isBlank(value)) continue;
    if (typeof value !== 'boolean') return { error: `${key} must be true or false` };
    next[key] = value;
  }

  return { raw: next };
};

/**
 * The content of `.orbito/settings.json` after the model mode is set (`orbito models --team`): the one writer of that
 * field, beside the board's two switches. Everything else in the file is kept. A file that is not a JSON object is refused,
 * not overwritten: writing would lose what is in it.
 */
export const setModelMode = (raw: unknown, mode: unknown): SettingsResult => {
  if (!isObject(raw)) return NOT_AN_OBJECT;
  if (!isModelMode(mode)) return { error: 'the model mode must be optimal or high' };

  return { raw: { ...raw, models: mode } };
};

/** The content of `.orbito/local/settings.json` after a change: the name, the role and the hints switch, nothing else; the rest is kept. */
export const changePersonSettings = (raw: unknown, change: PersonChange): SettingsResult => {
  if (!isObject(raw)) return NOT_AN_OBJECT;
  const next = { ...raw };

  if (isBlank(change.name) && isBlank(change.role) && isBlank(change.prototypeHints))
    return { error: 'nothing to change: send name, role or prototypeHints' };
  if (!isBlank(change.name)) {
    if (change.name === null || change.name === '') delete next.name;
    else {
      if (typeof change.name !== 'string' || change.name.length > MAX_NAME || /[\r\n]/.test(change.name))
        return { error: `the name must be one short line, at most ${MAX_NAME} characters` };
      const name = change.name.trim();

      if (name) next.name = name;
      else delete next.name;
    }
  }
  if (!isBlank(change.role)) {
    if (change.role === null) delete next.role;
    else if (!isRole(change.role)) return { error: `role must be one of: ${ROLES.join(', ')}` };
    else next.role = change.role;
  }
  if (!isBlank(change.prototypeHints)) {
    if (change.prototypeHints === null) delete next.prototypeHints;
    else if (typeof change.prototypeHints !== 'boolean') return { error: 'prototypeHints must be true or false' };
    else next.prototypeHints = change.prototypeHints;
  }

  return { raw: next };
};
