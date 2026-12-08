/**
 * Comments on screens as the project keeps them: one file per comment, `comments/<screen-id>/<comment-id>.md`, so two
 * people commenting at the same time add two new files and never edit the same one in git. A comment is a change someone
 * asks for, with a status the person or Claude moves along: `open` (asked), `doing` (Claude is on it), `done` (made; the
 * note says how).
 *
 *   ---
 *   status: done
 *   author: Ola
 *   role: ui
 *   created: 2026-11-03T14:05:12Z
 *   note: moved the filters into a sheet
 *   ---
 *   Too many filters on the list.
 */
import { isRole } from './settings.ts';
import type { Role } from './settings.ts';

export const COMMENT_STATUSES = ['open', 'doing', 'done'] as const;
export type CommentStatus = (typeof COMMENT_STATUSES)[number];

export type ScreenComment = {
  /** The file name without `.md`. */
  id: string;
  status: CommentStatus;
  text: string;
  author?: string;
  /** The role the author worked in when writing it (`dev`, `ux`, `ui`, `pm`), signed as "Ola · UI". Older comments have none. */
  role?: Role;
  /** When it was written, ISO 8601 (`2026-11-03T14:05:12Z`); comments are shown in this order. */
  createdAt: string;
  /** What was done about it (or why it was reopened), one line. */
  note?: string;
};

export const isCommentStatus = (v: unknown): v is CommentStatus =>
  typeof v === 'string' && (COMMENT_STATUSES as readonly string[]).includes(v);

/** Reads one comment file; `null` when it is not one (no front matter, an unknown status). */
export const parseComment = (id: string, markdown: string): ScreenComment | null => {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(markdown);

  if (!m) return null;
  const fields = Object.fromEntries(
    m[1]!
      .split(/\r?\n/)
      .map((l) => /^(\w+):\s*(.*?)\s*$/.exec(l))
      .filter((f): f is RegExpExecArray => !!f)
      .map((f) => [f[1]!, f[2]!]),
  );

  if (!isCommentStatus(fields.status)) return null;

  return {
    id,
    status: fields.status,
    text: m[2]!.trim(),
    ...(fields.author ? { author: fields.author } : {}),
    ...(isRole(fields.role) ? { role: fields.role } : {}),
    createdAt: fields.created ?? '',
    ...(fields.note ? { note: fields.note } : {}),
  };
};

/** Writes one comment file. */
export const formatComment = (c: ScreenComment): string =>
  [
    '---',
    `status: ${c.status}`,
    ...(c.author ? [`author: ${c.author}`] : []),
    ...(c.role ? [`role: ${c.role}`] : []),
    `created: ${c.createdAt}`,
    ...(c.note ? [`note: ${c.note}`] : []),
    '---',
    c.text.trim(),
    '',
  ].join('\n');

/**
 * The comment file with its status moved along (and `note` set when given, else the note stays), changing only the
 * `status:` and `note:` lines of the front matter: every other line (a key a newer Orbito wrote, a role this one does
 * not know, the order, the line endings) and the text stay byte for byte. `null` when the file is not a comment.
 */
export const moveComment = (markdown: string, status: CommentStatus, note?: string): string | null => {
  const m = /^(---\r?\n)([\s\S]*?)(\r?\n---)/.exec(markdown);

  if (!m) return null;
  const eol = m[2]!.includes('\r\n') ? '\r\n' : '\n';
  const lines = m[2]!.split(/\r?\n/);
  const at = (key: string) => lines.findIndex((l) => l.startsWith(`${key}:`));

  if (at('status') < 0) return null;
  lines[at('status')] = `status: ${status}`;
  if (note) {
    if (at('note') >= 0) lines[at('note')] = `note: ${note}`;
    else lines.push(`note: ${note}`);
  }

  return m[1] + lines.join(eol) + m[3] + markdown.slice(m[0].length);
};

/** Oldest first, the order a conversation reads in. */
export const byCreated = (a: ScreenComment, b: ScreenComment) =>
  a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
