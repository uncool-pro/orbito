/**
 * Notes for the person's AI: what Orbito found that the AI fixes in the files (a missing screen, a step with no link, a
 * label that collides). People review screens, the design system and changes; these lines are the AI's work, so the
 * panels keep them folded at the bottom and hand them over as plain text, ready to paste.
 */
export type NoteSection = { heading: string; lines: string[] };

/** The plain text the Copy button puts on the clipboard: a title, then each section with its lines. */
export const notesText = (title: string, sections: NoteSection[]): string =>
  [
    title,
    ...sections
      .filter((s) => s.lines.length)
      .flatMap((s) => ['', `${s.heading}:`, ...s.lines.map((l) => `- ${l}`)]),
  ].join('\n');
