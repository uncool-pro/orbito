/**
 * The note next to a screen, `screens/**\/<id>.why.md`: why the screen is like this, written for whoever presents the
 * prototype (what the sources say, why it is built this way, what to say about it). Written by Claude in a rapid
 * prototype (the skill `screen-notes`), read by the board, never by the screen and never into an exported prototype.
 *
 * Plain Markdown, kept simple on purpose: `## ` headings, paragraphs, `- ` lists, **bold**. Anything else is shown as text.
 * Pure: the callers read the files.
 */

/** A note's file: the screen's id, then `.why.md`. */
export const SCREEN_NOTE = /(?:^|\/)([^/]+)\.why\.md$/;

/** The screen a note belongs to, from its path; `undefined` for any other file. */
export const screenNoteIdOf = (file: string): string | undefined => SCREEN_NOTE.exec(file.replace(/\\/g, '/'))?.[1];

/** Past this a note is cut: it is a page to read before a meeting, not a document. */
export const SCREEN_NOTE_MAX = 12_000;

/** A run of text: plain, or bold (`**…**`). */
export type NoteRun = { text: string; bold?: true };
export type NoteBlock = { kind: 'p' | 'li'; runs: NoteRun[] };
export type NoteSection = { title?: string; blocks: NoteBlock[] };

const runsOf = (text: string): NoteRun[] =>
  text
    .split(/(\*\*[^*]+\*\*)/)
    .filter(Boolean)
    .map((part) => (/^\*\*[^*]+\*\*$/.test(part) ? { text: part.slice(2, -2), bold: true as const } : { text: part }));

/**
 * The note as sections: a `#` or `##` heading starts one (a first part without a heading has no title), lines that
 * start with `- ` or `* ` are list items, other lines join into paragraphs, an empty line ends a paragraph.
 */
export const parseScreenNote = (text: string): NoteSection[] => {
  const sections: NoteSection[] = [];
  let section: NoteSection = { blocks: [] };
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) section.blocks.push({ kind: 'p', runs: runsOf(paragraph.join(' ')) });
    paragraph = [];
  };

  for (const raw of text.slice(0, SCREEN_NOTE_MAX).split(/\r?\n/)) {
    const line = raw.trim();
    const heading = /^#{1,3}\s+(.+)$/.exec(line);
    const item = /^[-*]\s+(.+)$/.exec(line);

    if (heading) {
      flush();
      if (section.title || section.blocks.length) sections.push(section);
      section = { title: heading[1]!.trim(), blocks: [] };
    } else if (item) {
      flush();
      section.blocks.push({ kind: 'li', runs: runsOf(item[1]!) });
    } else if (!line) flush();
    else paragraph.push(line);
  }
  flush();
  if (section.title || section.blocks.length) sections.push(section);

  return sections;
};
