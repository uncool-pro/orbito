import { describe, expect, it } from 'vitest';

import { firstView } from '../src/board/useBoardCamera';
import { centerIn, fitIn } from '../src/canvas/fit';

// Fit, the first view and a jump to a screen put what they show in the free area: the part of the board no bar, panel
// or island covers. The area is in the board's own pixels and need not start at 0, 0.
const area = { x: 300, y: 50, w: 1000, h: 800 };
const middle = (c: { k: number; x: number; y: number }, r: { x: number; y: number; w: number; h: number }) => ({
  x: c.x + (r.x + r.w / 2) * c.k,
  y: c.y + (r.y + r.h / 2) * c.k,
});

describe('fitIn', () => {
  it('puts the whole rect in the middle of the area, with room around it', () => {
    const r = { x: 100, y: 200, w: 2000, h: 1000 };
    const c = fitIn(r, area, 1);

    expect(c.k).toBeCloseTo((1000 - 48) / 2000);
    expect(middle(c, r).x).toBeCloseTo(area.x + area.w / 2);
    expect(middle(c, r).y).toBeCloseTo(area.y + area.h / 2);
  });

  it('never comes closer than maxK', () => {
    expect(fitIn({ x: 0, y: 0, w: 10, h: 10 }, area, 0.9).k).toBe(0.9);
  });
});

describe('centerIn', () => {
  const r = { x: 500, y: 500, w: 200, h: 400 };

  it('puts the rect in the middle of the area, at least at minK', () => {
    const c = centerIn({ k: 0.2, x: 0, y: 0 }, r, area, 0.7);

    expect(c.k).toBe(0.7);
    expect(middle(c, r)).toEqual({ x: area.x + area.w / 2, y: area.y + area.h / 2 });
  });

  it('keeps a closer zoom', () => {
    expect(centerIn({ k: 1.5, x: 0, y: 0 }, r, area, 0.7).k).toBe(1.5);
  });
});

describe('firstView', () => {
  const a = { x: 0, y: 16, w: 1048, h: 800 };

  it('fits a board that is short enough whole, in the middle of the area', () => {
    const L = { w: 2000, h: 1536 };
    const c = firstView(L, a);

    expect(c.k).toBeCloseTo((800 - 48) / 1536);
    expect(middle(c, { x: 0, y: 0, ...L }).y).toBeCloseTo(a.y + a.h / 2);
  });

  it('shows a taller board as wide as the area, from its top', () => {
    // as wide as the area less its sides: 0.5; at that zoom the board is just too tall to leave room under it
    const c = firstView({ w: 2000, h: 1538 }, a);

    expect(c).toEqual({ k: 0.5, x: (1048 - 1000) / 2, y: a.y + 8 });
  });

  it('never comes closer than 0.9, nor further than 0.05', () => {
    expect(firstView({ w: 100, h: 50 }, a).k).toBe(0.9);
    expect(firstView({ w: 1000, h: 5000 }, a)).toEqual({ k: 0.9, x: (1048 - 900) / 2, y: a.y + 8 });
    expect(firstView({ w: 1e6, h: 1e6 }, a).k).toBe(0.05);
  });
});
