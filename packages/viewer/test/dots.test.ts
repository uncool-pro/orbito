import { describe, expect, it } from 'vitest';

import { DOT_GRID, dotStep, dotsAt, MIN_DOT_GAP, placeDots } from '../src/board/dots';

describe('dotStep', () => {
  it('follows the camera while the dots are far enough apart', () => {
    expect(dotStep(1)).toBe(DOT_GRID);
    expect(dotStep(2)).toBe(DOT_GRID * 2);
    expect(dotStep(0.5)).toBe(DOT_GRID * 0.5);
  });

  it('never lets the dots get closer than the minimum gap, however far out the board is', () => {
    for (const k of [0.4, 0.25, 0.1, 0.05, 0.02]) {
      expect(dotStep(k)).toBeGreaterThanOrEqual(MIN_DOT_GAP);
      expect(dotStep(k)).toBeLessThan(MIN_DOT_GAP * 2);
    }
  });

  it('keeps the dots on the grid of the board (a power of two of its spacing), so they do not slide while zooming', () => {
    for (const k of [0.3, 0.1, 0.03]) {
      const times = dotStep(k) / (DOT_GRID * k);
      expect(Math.log2(times) % 1).toBeCloseTo(0);
    }
  });

  it('falls back to the plain grid for a broken zoom', () => {
    expect(dotStep(0)).toBe(DOT_GRID);
    expect(dotStep(Number.NaN)).toBe(DOT_GRID);
  });
});

/** How far `d` is from the nearest whole number of steps. */
const offGrid = (d: number, step: number) => {
  const r = ((d % step) + step) % step;

  return Math.min(r, step - r);
};

describe('dotsAt', () => {
  it('puts the dots where the background used to put them: the same grid, offset by the camera', () => {
    for (const c of [
      { x: 0, y: 0, k: 1 },
      { x: 37, y: -51, k: 1 },
      { x: -1234.5, y: 987.25, k: 0.3 },
      { x: 10, y: 10, k: 2.5 },
    ]) {
      const at = dotsAt(c);

      expect(at.step).toBe(dotStep(c.k));
      // the layer's origin lies on the grid the camera puts there (same remainder), at most one step outside the board
      expect(offGrid(at.x - c.x, at.step)).toBeCloseTo(0);
      expect(offGrid(at.y - c.y, at.step)).toBeCloseTo(0);
      expect(at.x).toBeLessThanOrEqual(0);
      expect(at.x).toBeGreaterThanOrEqual(-at.step);
      expect(at.y).toBeLessThanOrEqual(0);
      expect(at.y).toBeGreaterThanOrEqual(-at.step);
    }
  });
});

describe('placeDots', () => {
  /** A layer that records what it is told, as a browser's element would. */
  const layer = () => {
    const frames: unknown[] = [];
    const style: Record<string, string> = { transform: '', backgroundSize: '', backgroundPosition: '' };
    const animate = (() => ({
      pause: () => undefined,
      cancel: () => undefined,
      effect: { setKeyframes: (k: unknown) => frames.push(k) },
    })) as unknown as HTMLElement['animate'];

    return { el: { style, animate } as unknown as HTMLElement, frames, style };
  };

  it('moves the dots through a held transform and never through background-position, which repaints the board', () => {
    const l = layer();
    const { place } = placeDots(l.el);

    for (const c of [
      { x: 30, y: 7, k: 1 },
      { x: -61.5, y: 300, k: 0.3 },
    ]) {
      place(c);
      const at = dotsAt(c);
      const transform = `translate(${at.x}px, ${at.y}px)`;

      expect(l.frames.at(-1)).toEqual([{ transform }, { transform }]);
    }
    expect(l.frames).toHaveLength(2);
    expect(l.style.transform).toBe('');
  });

  it('draws the dots again only when their spacing changes, that is when the zoom changes', () => {
    const l = layer();
    const { place } = placeDots(l.el);

    place({ x: 0, y: 0, k: 1 });
    expect(l.style.backgroundSize).toBe(`${DOT_GRID}px ${DOT_GRID}px`);
    l.style.backgroundSize = 'kept';
    place({ x: 300, y: -200, k: 1 });
    expect(l.style.backgroundSize).toBe('kept');
    place({ x: 300, y: -200, k: 2 });
    expect(l.style.backgroundSize).toBe(`${DOT_GRID * 2}px ${DOT_GRID * 2}px`);
  });
});
