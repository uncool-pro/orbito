import { useSyncExternalStore } from 'react';

import type { Stage, Status, StatusFile } from '@uncool-pro/orbito-core';

import { createLedger } from './optimistic';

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

/** The statuses as they stand now, for code outside React. */
export const currentStatuses = () => state;

/** What one change sets: a status, a stage (`null` takes it away), or both; a note when given (otherwise the note stays as it is). */
export type FeatureChange = { status?: Status; stage?: Stage | null; note?: string };

// optimistic, field by field (see `optimistic.ts`): a refusal puts back only the fields that change set, never another
// feature's, and never a field a later change has set since
const ledger = createLedger();

const setEntryField = (id: string, field: string, value: unknown) => {
  const entry = { ...((state[id] ?? {}) as Record<string, unknown>) };

  if (value === undefined) delete entry[field];
  else entry[field] = value;
  state = { ...state, [id]: entry };
};

export const setFeature = async (id: string, change: FeatureChange) => {
  const old = (state[id] ?? {}) as Record<string, unknown>;
  const edits: [string, unknown][] = [];

  if (change.status) edits.push(['status', change.status]);
  if (change.stage !== undefined) edits.push(['stage', change.stage ?? undefined]);
  if (change.note !== undefined) edits.push(['note', change.note.trim() || undefined]);
  const n = ledger.begin(edits.map(([field]) => `${id}.${field}`));

  for (const [field, value] of edits) setEntryField(id, field, value);
  setEntryField(id, 'updatedAt', new Date().toISOString().slice(0, 10));
  emit();
  try {
    const r = await fetch('/__orbito/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // only what this change sets: a note the board has not been sent is Claude's newer one, and stays
      body: JSON.stringify({ id, ...change }),
    });

    if (!r.ok) throw new Error(((await r.json()) as { error?: string }).error ?? `HTTP ${r.status}`);
  } catch (err) {
    console.error('[orbito] could not save the status', err);
    for (const [field] of edits) if (ledger.owns(n, `${id}.${field}`)) setEntryField(id, field, old[field]);
    emit();
    // the value on the board jumps back, so say why
    window.alert(err instanceof Error ? err.message : String(err));
  }
};
