import { describe, expect, it } from 'vitest';

import { pointerMoved } from '../src/board/hover';

describe('pointerMoved', () => {
  it('is a move when the pointer was not on the board or is somewhere else now', () => {
    expect(pointerMoved(null, 10, 10)).toBe(true);
    expect(pointerMoved({ x: 10, y: 10 }, 11, 10)).toBe(true);
  });

  it('is not a move when the board moved under a still pointer', () => {
    expect(pointerMoved({ x: 10, y: 10 }, 10, 10)).toBe(false);
  });
});
