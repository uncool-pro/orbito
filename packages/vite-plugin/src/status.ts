// Writes one entry of the status file (`.orbito/status.json`) and nothing else: the work status and/or the handover stage
// of one feature, and its note. Fields of the entry this Orbito does not know (written by a newer one) stay as they are:
// the file grows only, so an old `status` is never dropped when a stage is set, and the other way round.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { isStage, isStatus, STAGES, STATUSES } from '@uncool-pro/orbito-core';
import type { StatusEntry } from '@uncool-pro/orbito-core';

import { RequestError } from './errors.ts';

/** `status` and `stage` are set independently; `stage: null` takes the stage away. At least one of them, or a note, is needed. */
export type StatusChange = { id?: unknown; status?: unknown; stage?: unknown; note?: unknown };
export type SavedStatus = StatusEntry & { updatedAt: string; [field: string]: unknown };

/** The entries in the file. A file that cannot be read (e.g. a merge conflict) stops the save: writing would lose the other entries. */
const readEntries = (file: string): [string, unknown][] => {
  if (!existsSync(file)) return [];
  const text = readFileSync(file, 'utf8');

  if (!text.trim()) return [];
  let data: unknown;

  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data))
    throw new RequestError(
      `${file} cannot be read: fix the file (is there a merge conflict?), then set the status again`,
      409,
    );

  return Object.entries(data);
};

/** Saves the status of one feature (`today` is `YYYY-MM-DD`) and returns the saved entry. */
export const saveStatus = (
  file: string,
  { id, status, stage, note }: StatusChange,
  today = new Date().toISOString().slice(0, 10),
): SavedStatus => {
  if (typeof id !== 'string' || !/^[\w.:/-]+$/.test(id)) throw new RequestError('invalid status id');
  if (status !== undefined && !isStatus(status))
    throw new RequestError(`status must be one of: ${STATUSES.join(', ')}`);
  if (stage !== undefined && stage !== null && !isStage(stage))
    throw new RequestError(`stage must be one of: ${STAGES.join(', ')}`);
  if (status === undefined && stage === undefined) throw new RequestError('send a status or a stage');
  if (note !== undefined && note !== null && typeof note !== 'string') throw new RequestError('note must be text');
  const all = readEntries(file);
  const old = all.find(([key]) => key === id)?.[1];
  const before = Object.entries(old && typeof old === 'object' && !Array.isArray(old) ? old : {});
  // what this change does not set stays as it was (what this Orbito does not know about the entry included); the note
  // is the one the change brings, and the date is today's
  const kept = before.filter(
    ([field]) =>
      !['note', 'updatedAt'].includes(field) &&
      !(field === 'status' && status !== undefined) &&
      !(field === 'stage' && stage !== undefined),
  );
  const entry = Object.fromEntries([
    ...kept,
    ...(status !== undefined ? [['status', status]] : []),
    ...(isStage(stage) ? [['stage', stage]] : []),
    ...(note?.trim() ? [['note', note.trim()]] : []),
    ['updatedAt', today],
  ]) as SavedStatus;
  // a list of pairs, never keys set on an object: an id such as `__proto__` stays an ordinary entry
  const entries: [string, unknown][] = [...all.filter(([key]) => key !== id), [id, entry]];

  entries.sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));
  mkdirSync(dirname(file), { recursive: true });
  // written in place, never replaced by a rename: in a container this file is mounted on its own
  writeFileSync(file, `${JSON.stringify(Object.fromEntries(entries), null, 2)}\n`);

  return entry;
};
