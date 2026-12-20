import { describe, expect, it } from 'vitest';

import { placeTip } from '../src/app/tipPlace';

const win = { width: 1000, height: 700 };
const tip = { width: 120, height: 28 };
const button = (left: number, top: number) => ({ left, top, width: 32, height: 32 });

describe('placeTip', () => {
  it('stands under the button, centred on it', () => {
    // button centre at 116, so the tooltip starts 60 px to its left; 8 px below the button's bottom edge
    expect(placeTip(button(100, 10), tip, win)).toEqual({ side: 'bottom', left: 56, top: 50 });
  });

  it('goes above the button when there is no room below', () => {
    const at = placeTip(button(400, 690), tip, win);

    expect(at.side).toBe('top');
    expect(at.top).toBe(690 - 8 - 28);
  });

  it('stays inside the window at the left and at the right', () => {
    expect(placeTip(button(0, 10), tip, win).left).toBe(8);
    expect(placeTip(button(980, 10), tip, win).left).toBe(1000 - 120 - 8);
  });

  it('keeps the top edge in sight when neither side has room', () => {
    const at = placeTip(button(10, 20), { width: 120, height: 50 }, { width: 300, height: 60 });

    expect(at.side).toBe('bottom');
    expect(at.top).toBe(8);
  });

  it('keeps the top left corner in sight when the tooltip is wider than the window', () => {
    expect(placeTip(button(10, 10), { width: 500, height: 28 }, { width: 300, height: 700 }).left).toBe(8);
  });
});
