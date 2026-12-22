// Writes one entry of the status file (`.orbito/status.json`) and nothing else: the work status and/or the handover stage
// of one feature, and its note. Fields of the entry this Orbito does not know (written by a newer one) stay as they are:
// the file grows only, so an old `status` is never dropped when a stage is set, and the other way round.
// The file is the project's own, reached without a link: a link (the file itself or a folder on the way) is never read or
// written through, since a write would land outside the project and a read would put what is there on the board and
// into a build.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import {
  isChangeStatusId,
  isReviewStage,
  isStage,
  isStatus,
  REVIEW_STAGES,
  STAGES,
  STATUS_PATH,
  STATUSES,
} from '@uncool-pro/orbito-core';
import type { ProjectProblem, StatusEntry } from '@uncool-pro/orbito-core';

import { RequestError } from './errors.ts';
import { readablePath, readForWrite, readJson, safeProjectFile } from './files.ts';

export { STATUS_PATH };
/** The longest status key and note the board may write (a note is as long as a comment). */
const MAX_ID = 200;
const MAX_NOTE = 2000;
/** What the board writes about a change: the decision, and nothing else (no work status, no stage). */
const CHANGE_DECISIONS = ['approved', 'changes'];

/**
 * `status` and `stage` are set independently; `stage: null` takes the stage away. At least one of them is needed. The note
 * stays as it is unless the change sends one: text sets it, `null` or an empty text takes it away.
 */
export type StatusChange = { id?: unknown; status?: unknown; stage?: unknown; note?: unknown };
export type SavedStatus = StatusEntry & { updatedAt: string; [field: string]: unknown };

/** The entries of the status file for the board, a build and Claude: `{}` when the file is missing, unreadable or a link. */
export const readStatus = (root: string): Record<string, unknown> => {
  const file = readablePath(root, STATUS_PATH);

  return file ? readJson<Record<string, unknown>>(file, {}) : {};
};

/** A problem for the board when the status file is a link (it is then read as empty, and saving refuses it). */
export const statusProblems = (root: string): ProjectProblem[] =>
  'refused' in safeProjectFile(root, STATUS_PATH)
    ? [
        {
          level: 'warning',
          file: STATUS_PATH,
          message: `${STATUS_PATH} is a link (or sits behind one), so Orbito does not read it: replace it with a normal file`,
        },
      ]
    : [];

/** The entries in the file. A file that cannot be read (a merge conflict, a folder, not an object) stops the save: writing would lose the other entries. */
const entriesOf = (raw: unknown): [string, unknown][] => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new RequestError(
      `${STATUS_PATH} cannot be read: it is not a JSON object. Fix the file, then set the status again`,
      409,
    );

  return Object.entries(raw);
};

/**
 * Saves the status of one feature or the decision on one change (`today` is `YYYY-MM-DD`) and returns the saved entry.
 * Only keys `flow:…` and `change:…` are written; a change takes `approved` or `changes` and no stage. One screen of a
 * change reviewed in stages (`change:…@<screen>`) takes the stage it moved to (`ux`, `ui`) and/or `approved` or `changes`.
 */
export const saveStatus = (
  root: string,
  { id, status, stage, note }: StatusChange,
  today = new Date().toISOString().slice(0, 10),
): SavedStatus => {
  if (
    typeof id !== 'string' ||
    id.length > MAX_ID ||
    !/^[\w.:/@-]+$/.test(id) ||
    (id.includes('@') && !/^change:[^@]+@[^@]+$/.test(id)) ||
    !(id.startsWith('flow:') || isChangeStatusId(id))
  )
    throw new RequestError(`invalid status id: it starts with flow: or change:, at most ${MAX_ID} characters`);
  if (status !== undefined && !isStatus(status))
    throw new RequestError(`status must be one of: ${STATUSES.join(', ')}`);
  if (stage !== undefined && stage !== null && !isStage(stage))
    throw new RequestError(`stage must be one of: ${STAGES.join(', ')}`);
  if (status === undefined && stage === undefined) throw new RequestError('send a status or a stage');
  if (note !== undefined && note !== null && typeof note !== 'string') throw new RequestError('note must be text');
  if (typeof note === 'string' && note.length > MAX_NOTE)
    throw new RequestError(`a note is at most ${MAX_NOTE} characters`);
  if (isChangeStatusId(id) && id.includes('@')) {
    if (stage !== undefined && stage !== null && !isReviewStage(stage))
      throw new RequestError(`the stage of a screen in review is ${REVIEW_STAGES.join(' or ')}`);
    if (status !== undefined && !CHANGE_DECISIONS.includes(status))
      throw new RequestError(`the decision on a screen is ${CHANGE_DECISIONS.join(' or ')}`);
  } else if (isChangeStatusId(id)) {
    if (stage !== undefined) throw new RequestError('a change has a decision, no stage');
    if (status !== undefined && !CHANGE_DECISIONS.includes(status))
      throw new RequestError(`the decision on a change is ${CHANGE_DECISIONS.join(' or ')}`);
  }
  const { file, raw } = readForWrite(root, STATUS_PATH);
  const all = entriesOf(raw);
  const old = all.find(([key]) => key === id)?.[1];
  const before = Object.entries(old && typeof old === 'object' && !Array.isArray(old) ? old : {});
  // what this change does not set stays as it was (what this Orbito does not know about the entry included, and the note
  // unless the change brings one), and the date is today's
  const kept = before.filter(
    ([field]) =>
      field !== 'updatedAt' &&
      !(field === 'note' && note !== undefined) &&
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
