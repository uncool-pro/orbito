import { useSyncExternalStore } from 'react';

import type { ModelMode, ModeSource, Team } from '@uncool-pro/orbito-core';

import { canEditSettings, modeNow, saveModelMode, useSettings } from '../settings';
import { useViewer } from './context';

/**
 * The model mode as the switch (top bar, Satellites page, Settings) works with it: the mode in use, why the switch cannot
 * change it when it cannot, and the reason a press was refused. One place, so the three switches always agree. The
 * mode itself lives in `.orbito/settings.local.json`, the file `orbito models` writes (`settings.ts` saves it).
 */
export type ModelControl = {
  mode: ModelMode;
  source: ModeSource;
  /** What the mode is for the team (`.orbito/settings.json`), the answer when this person has no choice of their own. */
  teamDefault: ModelMode;
  /** `env`: `ORBITO_MODELS` forces the mode on this computer. `readonly`: a static build, nothing to write to. */
  locked?: 'env' | 'readonly';
  /** Why the last press was refused (a file Orbito cannot write), until the next press. */
  error: string | null;
  /** Flips between Optimal and High; the board shows the new mode in the same frame. */
  toggle: () => void;
  /** Sets one mode (the mode cards of the Satellites page). */
  choose: (mode: ModelMode) => void;
};

// what the last press said, shared by every switch on the screen
let lastError: string | null = null;
const listeners = new Set<() => void>();
const setError = (message: string | null) => {
  lastError = message;
  listeners.forEach((f) => f());
};
const useError = () =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);

      return () => listeners.delete(f);
    },
    () => lastError,
  );

export const useModelMode = (): ModelControl => {
  const settings = useSettings();
  const { team } = useViewer();
  const error = useError();
  const { mode, source } = modeNow(settings, team);
  const locked = !canEditSettings() ? 'readonly' : source === 'env' ? 'env' : undefined;
  const choose = (next: ModelMode) => {
    if (locked || next === mode) return;
    setError(null);
    saveModelMode(next).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };

  return {
    mode,
    source,
    teamDefault: settings.team.models ?? 'optimal',
    ...(locked ? { locked } : {}),
    error,
    toggle: () => choose(mode === 'high' ? 'optimal' : 'high'),
    choose,
  };
};

/**
 * The team (Orbito's roles with their skills) as it works in the mode in use: the one the project was loaded with, or the
 * newer one the dev server sent when the person flipped the switch, so each role shows the model it really gets.
 */
export const useTeamInUse = (): Team | null => {
  const { team } = useViewer();
  const { teamInfo } = useSettings();

  return teamInfo ?? team;
};
