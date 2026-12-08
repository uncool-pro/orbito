import { describe, expect, it } from 'vitest';

import { DOT_GRID, dotStep, MIN_DOT_GAP } from '../src/board/dots';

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
