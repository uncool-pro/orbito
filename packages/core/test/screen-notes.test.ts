import { describe, expect, it } from 'vitest';

import { parseScreenNote, SCREEN_NOTE_MAX, screenNoteIdOf } from '../src/screen-notes.ts';

describe('the note next to a screen', () => {
  it('belongs to the screen named in its file', () => {
    expect(screenNoteIdOf('screens/booking/BK-01.why.md')).toBe('BK-01');
    expect(screenNoteIdOf('screens\\booking\\BK-01.why.md')).toBe('BK-01');
    expect(screenNoteIdOf('screens/booking/BK-01.screen.tsx')).toBeUndefined();
    expect(screenNoteIdOf('screens/booking/notes.md')).toBeUndefined();
  });

  it('reads headings, paragraphs, lists and bold', () => {
    const note = [
      'Opening words without a heading.',
      '',
      '## From the sources',
      'The offer asks for booking',
      'in two taps.',
      '',
      '- **Must:** a free slot first',
      '* Later: reminders',
      '## What to say',
      'Point at the calendar.',
    ].join('\n');

    expect(parseScreenNote(note)).toEqual([
      { blocks: [{ kind: 'p', runs: [{ text: 'Opening words without a heading.' }] }] },
      {
        title: 'From the sources',
        blocks: [
          { kind: 'p', runs: [{ text: 'The offer asks for booking in two taps.' }] },
          { kind: 'li', runs: [{ text: 'Must:', bold: true }, { text: ' a free slot first' }] },
          { kind: 'li', runs: [{ text: 'Later: reminders' }] },
        ],
      },
      { title: 'What to say', blocks: [{ kind: 'p', runs: [{ text: 'Point at the calendar.' }] }] },
    ]);
  });

  it('cuts a note that is far too long and reads an empty one as nothing', () => {
    const long = parseScreenNote('x'.repeat(SCREEN_NOTE_MAX * 2));

    expect(long[0]!.blocks[0]!.runs[0]!.text).toHaveLength(SCREEN_NOTE_MAX);
    expect(parseScreenNote('\n\n')).toEqual([]);
  });
});
