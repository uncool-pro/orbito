import { describe, expect, it } from 'vitest';

import { activeAfter } from '../src/board/cardFocus';

// The active card (the wheel scrolls its screen) after the selection changes. Two cards can show one screen (a live
// card and, on a feature's own board, the same screen in another field): the active one is the card clicked.
const screenOf = (key: string) => ({ 'P1:list': 'list', 'P2:list': 'list', 'P1:detail': 'detail' })[key];

describe('activeAfter', () => {
  it('keeps the clicked card while its screen stays selected', () => {
    expect(activeAfter('P2:list', 'list', screenOf)).toBe('P2:list');
  });

  it('ends it when another screen is selected, or none', () => {
    expect(activeAfter('P1:list', 'detail', screenOf)).toBeNull();
    expect(activeAfter('P1:list', null, screenOf)).toBeNull();
  });

  it('ends it when the card is gone from the board', () => {
    expect(activeAfter('P9:gone', 'list', screenOf)).toBeNull();
  });

  it('never makes a card active by itself', () => {
    expect(activeAfter(null, 'list', screenOf)).toBeNull();
  });
});
