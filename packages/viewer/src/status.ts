import { useSyncExternalStore } from 'react';

import type { Stage, Status, StatusFile } from '@uncool-pro/orbito-core';

/**
 * What a feature carries (one entry per flow, `flow:<page>/<flow>`): a work status and a handover stage, set apart. The build ships the file's content read-only; the dev server reads and writes `.orbito/status.json`
 * through the Vite plugin (`/__orbito/status`), so a change on the board is a change in the repo (and in git history).
 */
let state: StatusFile = {};
let editable = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const initStatuses = (initial: StatusFile, canEdit: boolean) => {
  state = initial;
  editable = canEdit;
  if (canEdit)
    fetch('/__orbito/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((s: StatusFile | null) => {
        if (s) {
          state = s;
          emit();
        }
      })
      .catch(() => undefined);
};

// the dev server pushes the file whenever it changes, also when Claude edits it
const hot = (import.meta as unknown as { hot?: { on: (event: string, cb: (data: StatusFile) => void) => void } }).hot;

hot?.on('orbito:status', (file) => {
  state = file;
  emit();
});

export const useStatuses = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);

      return () => subs.delete(f);
    },
    () => state,
  );

export const canEditStatuses = () => editable;

/** What one change sets: a status, a stage (`null` takes it away), or both; a note when given (otherwise the note stays as it is). */
export type FeatureChange = { status?: Status; stage?: Stage | null; note?: string };

export const setFeature = async (id: string, change: FeatureChange) => {
  const prev = state;
  const old = (state[id] ?? {}) as Record<string, unknown>;
  const next: Record<string, unknown> = { ...old, updatedAt: new Date().toISOString().slice(0, 10) };

  if (change.status) next.status = change.status;
  if (change.note !== undefined) next.note = change.note;
  if (change.stage === null) delete next.stage;
  else if (change.stage) next.stage = change.stage;
  state = { ...state, [id]: next };
  emit();
  try {
    const r = await fetch('/__orbito/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // the note travels with the change: the server keeps only the note it is sent
      body: JSON.stringify({ id, ...change, note: change.note ?? old.note }),
    });

    if (!r.ok) throw new Error(((await r.json()) as { error?: string }).error ?? `HTTP ${r.status}`);
  } catch (err) {
    console.error('[orbito] could not save the status', err);
    state = prev;
    emit();
    // the value on the board jumps back, so say why
    window.alert(err instanceof Error ? err.message : String(err));
  }
};
