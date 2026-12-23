import { useSyncExternalStore } from 'react';

import {
  DEFAULT_TEAM_SETTINGS,
  isModelMode,
  modeInUse,
  parsePersonSettings,
  parseTeamSettings,
} from '@uncool-pro/orbito-core';
import { createLedger } from './optimistic';
import { forget, recall } from './remembered';
import type {
  ModeChoices,
  ModelMode,
  ModeSource,
  PersonSettings,
  Role,
  Team,
  TeamSettings,
} from '@uncool-pro/orbito-core';

/**
 * Orbito's settings, as the board holds them (format in `core/src/settings.ts`): the team's, shared and saved in the
 * repository, this person's own (name and role), which stays on this computer, and this person's model mode
 * (`.orbito/local/models.json`, the one `orbito models` writes too). A build ships the team's file
 * read-only and has no personal one. In dev the person's file and the git name come from `/__orbito/settings`, and the
 * dev server pushes both whenever a file changes, also when Claude edits one.
 *
 * Saving is optimistic and keeps the other fields as they are on the server (the plugin writes only what is sent).
 */
export type Settings = {
  team: TeamSettings;
  local: PersonSettings;
  /** The name `git config user.name` gives, to start from (the welcome and Settings offer it; it is saved once the person confirms or edits); none in a container or when git has no name. */
  gitName?: string;
  /** What this person chose for the model mode on this computer, and the one `ORBITO_MODELS` forces; see `modeNow`. */
  models: ModeChoices;
  /** The team (each role's model) as it works in the mode in use, when the mode moved after the board was loaded; `useTeamInUse` prefers it. */
  teamInfo?: Team;
  /** The person's file has been read (dev); until then the name is not known to be missing. */
  ready: boolean;
};

type Wire = { team?: unknown; local?: unknown; models?: unknown; teamInfo?: unknown; gitName?: unknown };

let state: Settings = { team: DEFAULT_TEAM_SETTINGS, local: {}, models: {}, ready: false };
let editable = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const set = (next: Settings) => {
  state = next;
  emit();
};
const parseChoices = (raw: unknown): ModeChoices => {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};

  return {
    ...(isModelMode(o.personal) ? { personal: o.personal } : {}),
    ...(isModelMode(o.env) ? { env: o.env } : {}),
  };
};
/** What the server sent, with what it does not send every time (the team's roles in a mode) kept from `before`. */
const fromWire = (w: Wire, ready = true, before?: Settings): Settings => ({
  team: parseTeamSettings(w.team),
  local: parsePersonSettings(w.local),
  models: parseChoices(w.models),
  ...(w.teamInfo && typeof w.teamInfo === 'object'
    ? { teamInfo: w.teamInfo as Team }
    : before?.teamInfo
      ? { teamInfo: before.teamInfo }
      : {}),
  ...(typeof w.gitName === 'string' && w.gitName ? { gitName: w.gitName } : {}),
  ready,
});

/** The key the name signing comments used to live under, in the browser's storage, before it moved to the person's settings. */
export const OLD_AUTHOR_KEY = 'pd.author';

/**
 * Moves the name comments used to be signed with (`pd.author` in this browser's storage) into the person's settings once,
 * so nobody is asked for it again: only when the settings hold no name yet, and the old key goes only when the name is
 * saved (or settings already have one). `save` is `saveLocal`.
 */
export const migrateAuthor = async (
  current: Settings,
  recallKey: (key: string) => string | null,
  forgetKey: (key: string) => void,
  save: (change: { name: string }) => Promise<void>,
): Promise<void> => {
  const old = recallKey(OLD_AUTHOR_KEY)?.trim();

  if (old === undefined || old === null || old === '') return;
  if (!current.local.name && old.length <= 80 && old === old.split(String.fromCharCode(10))[0])
    await save({ name: old }).catch(() => undefined);
  if (currentSettings().local.name) forgetKey(OLD_AUTHOR_KEY);
};

export const initSettings = (initial: { team?: unknown } | undefined, canEdit: boolean) => {
  editable = canEdit;
  state = { team: parseTeamSettings(initial?.team), local: {}, models: {}, ready: !canEdit };
  if (!canEdit) return;
  fetch('/__orbito/settings')
    .then((r) => (r.ok ? (r.json() as Promise<Wire>) : null))
    .then(async (w) => {
      if (!w) return set({ ...state, ready: true });
      set(fromWire(w, true, state));
      await migrateAuthor(state, recall, forget, saveLocal);
    })
    .catch(() => set({ ...state, ready: true }));
};

// the dev server pushes the files whenever one changes
const hot = (import.meta as unknown as { hot?: { on: (event: string, cb: (data: Wire) => void) => void } }).hot;

hot?.on('orbito:settings', (w) => set(fromWire({ ...w, gitName: state.gitName }, true, state)));
/**
 * A satellite switched on or off brings its roles: the team the dev server pushes with the satellites replaces the one a
 * flip of the model switch left here, so the skills map and the profiles read the same team.
 */
export const withSatellitesTeam = (s: Settings, team: Team | null): Settings => {
  const { teamInfo: _old, ...rest } = s;

  return team ? { ...rest, teamInfo: team } : rest;
};
const satellitesHot = (
  import.meta as unknown as { hot?: { on: (event: string, cb: (d: { team: Team | null }) => void) => void } }
).hot;

satellitesHot?.on('orbito:satellites', (d) => set(withSatellitesTeam(state, d.team)));

export const useSettings = (): Settings =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);

      return () => subs.delete(f);
    },
    () => state,
  );

/** The settings as they stand now, for code outside React. */
export const currentSettings = () => state;

export const canEditSettings = () => editable;

const post = async (scope: 'local' | 'team' | 'models', change: Record<string, unknown>) => {
  const r = await fetch('/__orbito/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scope, set: change }),
  });
  const data = (await r.json()) as Wire & { error?: string };

  if (!r.ok) throw new Error(data.error ?? `HTTP ${r.status}`);

  return data;
};

// A save is optimistic field by field (see `optimistic.ts`): a refusal puts back only the fields that save changed, and
// only an answer to the newest request is applied, so a slow or failed earlier save never undoes a later one.
const ledger = createLedger();

type Field =
  | 'local.name'
  | 'local.role'
  | 'local.prototypeHints'
  | 'team.handoverStages'
  | 'team.workStatus'
  | 'team.reviewStages'
  | 'models.personal';

const getField = (s: Settings, field: Field): unknown => {
  const [group, key] = field.split('.') as ['local' | 'team' | 'models', string];

  return (s[group] as Record<string, unknown>)[key];
};

/** `s` with one field set (`undefined` takes it away). */
const withField = (s: Settings, field: Field, value: unknown): Settings => {
  const [group, key] = field.split('.') as ['local' | 'team' | 'models', string];
  const next = { ...(s[group] as Record<string, unknown>) };

  if (value === undefined) delete next[key];
  else next[key] = value;

  return { ...s, [group]: next } as Settings;
};

/** Shows `edits` at once, saves them with `send`, and settles as the rules above say. Rejects with the reason when refused. */
const saveFields = async (edits: [Field, unknown][], send: () => Promise<Wire>) => {
  const n = ledger.begin(edits.map(([field]) => field));
  const before = edits.map(([field]) => [field, getField(state, field)] as const);

  set(edits.reduce((s, [field, value]) => withField(s, field, value), state));
  try {
    const answer = await send();

    if (ledger.isLatest(n)) set(fromWire(answer, true, state));
  } catch (e) {
    set(before.reduce((s, [field, value]) => (ledger.owns(n, field) ? withField(s, field, value) : s), state));
    throw e;
  }
};

/** Saves the name, role and/or the hints switch of this person (an empty name or a `null` role takes it away). Rejects with the reason when it is refused. */
export const saveLocal = async (change: { name?: string; role?: Role | null; prototypeHints?: boolean }) => {
  const edits: [Field, unknown][] = [];

  if (change.name !== undefined) edits.push(['local.name', change.name.trim() || undefined]);
  if (change.role !== undefined) edits.push(['local.role', change.role || undefined]);
  if (change.prototypeHints !== undefined) edits.push(['local.prototypeHints', change.prototypeHints]);
  await saveFields(edits, () => post('local', change));
};

/** Saves one of the team's switches. Rejects with the reason when it is refused. */
export const saveTeam = async (change: { handoverStages?: boolean; workStatus?: boolean; reviewStages?: boolean }) => {
  const edits: [Field, unknown][] = [];

  if (change.handoverStages !== undefined) edits.push(['team.handoverStages', change.handoverStages]);
  if (change.workStatus !== undefined) edits.push(['team.workStatus', change.workStatus]);
  if (change.reviewStages !== undefined) edits.push(['team.reviewStages', change.reviewStages]);
  await saveFields(edits, () => post('team', change));
};

/**
 * Saves this person's model mode, at once on the board and then in `.orbito/local/models.json`, the file `orbito models`
 * writes. Rejects with the reason when it is refused (a file that cannot be read, a read-only mount), and the switch
 * jumps back.
 */
export const saveModelMode = async (mode: ModelMode) => {
  await saveFields([['models.personal', mode]], () => post('models', { models: mode }));
};

/**
 * The model mode in use on this computer and where it comes from: `ORBITO_MODELS` → this person's choice → the team's
 * default → optimal (`modeInUse` in core, the order the command line uses). Until the board has read the files (and in a
 * build, which has no personal file) it is the mode the project was loaded with.
 */
export const modeNow = (s: Settings, loaded: Team | null): { mode: ModelMode; source: ModeSource } =>
  canEditSettings() && s.ready
    ? modeInUse(s.models, s.team.models)
    : { mode: loaded?.models ?? 'optimal', source: loaded?.modelsSource ?? 'default' };

/** The name and role comments are signed with: the person's own settings. No name yet means the box asks (git's name is only the suggestion in the field). */
export const authorOf = (s: Settings): { name: string; role?: Role } => ({
  name: s.local.name ?? '',
  ...(s.local.role ? { role: s.local.role } : {}),
});
