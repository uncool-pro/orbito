import { useSyncExternalStore } from 'react';

import {
  DEFAULT_TEAM_SETTINGS,
  isModelMode,
  modeInUse,
  parsePersonSettings,
  parseTeamSettings,
} from '@uncool-pro/orbito-core';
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
 * repository, this person's own (name and role), which stays on this computer, and this person's model mode (the older
 * personal file `.orbito/settings.local.json`, the one `orbito models` writes too). A build ships the team's file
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

export const initSettings = (initial: { team?: unknown } | undefined, canEdit: boolean) => {
  editable = canEdit;
  state = { team: parseTeamSettings(initial?.team), local: {}, models: {}, ready: !canEdit };
  if (!canEdit) return;
  fetch('/__orbito/settings')
    .then((r) => (r.ok ? (r.json() as Promise<Wire>) : null))
    .then((w) => {
      if (!w) return set({ ...state, ready: true });
      set(fromWire(w, true, state));
    })
    .catch(() => set({ ...state, ready: true }));
};

// the dev server pushes the files whenever one changes
const hot = (import.meta as unknown as { hot?: { on: (event: string, cb: (data: Wire) => void) => void } }).hot;

hot?.on('orbito:settings', (w) => set(fromWire({ ...w, gitName: state.gitName }, true, state)));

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

/** Saves the name and/or role of this person (an empty name or a `null` role takes it away). Rejects with the reason when it is refused. */
export const saveLocal = async (change: { name?: string; role?: Role | null }) => {
  const prev = state;
  const next = { ...state.local };

  if (change.name !== undefined) {
    if (change.name.trim()) next.name = change.name.trim();
    else delete next.name;
  }
  if (change.role !== undefined) {
    if (change.role) next.role = change.role;
    else delete next.role;
  }
  set({ ...state, local: next });
  try {
    set(fromWire(await post('local', change), true, state));
  } catch (e) {
    set(prev);
    throw e;
  }
};

/** Saves one of the team's switches. Rejects with the reason when it is refused. */
export const saveTeam = async (change: { handoverStages?: boolean; workStatus?: boolean }) => {
  const prev = state;

  set({ ...state, team: { ...state.team, ...change } });
  try {
    set(fromWire(await post('team', change), true, state));
  } catch (e) {
    set(prev);
    throw e;
  }
};

/**
 * Saves this person's model mode, at once on the board and then in `.orbito/settings.local.json`, the file `orbito models`
 * writes. Rejects with the reason when it is refused (a file that cannot be read, a read-only mount), and the switch
 * jumps back.
 */
export const saveModelMode = async (mode: ModelMode) => {
  const prev = state;

  set({ ...state, models: { ...state.models, personal: mode } });
  try {
    set(fromWire(await post('models', { models: mode }), true, state));
  } catch (e) {
    set(prev);
    throw e;
  }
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
