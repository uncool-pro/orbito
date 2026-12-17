import { describe, expect, test } from 'vitest';

import { notesText } from '../src/app/shell/notesText';
import { CATALOG_LEVELS } from '../src/ds/model';

describe('notes for the AI', () => {
  test('are plain text: a title, then each section with its lines, empty sections left out', () => {
    const text = notesText('Orbito notes for Plants', [
      { heading: 'The diagram', lines: ['P1 Plant list (plant-list) is not a screen any more'] },
      { heading: 'Clicking through', lines: [] },
      { heading: 'Links the diagram does not draw', lines: ['a', 'b'] },
    ]);

    expect(text).toBe(
      [
        'Orbito notes for Plants',
        '',
        'The diagram:',
        '- P1 Plant list (plant-list) is not a screen any more',
        '',
        'Links the diagram does not draw:',
        '- a',
        '- b',
      ].join('\n'),
    );
  });
});

describe('the design-system catalog', () => {
  test('shows the biggest blocks first, down to the atoms', () => {
    expect(CATALOG_LEVELS).toEqual(['templates', 'organisms', 'molecules', 'atoms']);
  });
});
