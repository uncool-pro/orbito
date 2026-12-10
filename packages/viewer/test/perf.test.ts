// ALPHA ONLY (see ALPHA-ONLY.md): the pure parts of the measuring page `#/perf`.
import { describe, expect, it } from 'vitest';

import type { Page } from '@uncool-pro/orbito-core';

import { parseRoute } from '../src/app/routes';
import { zoomAt } from '../src/canvas/camera';
import { busiestPage } from '../src/perf/collect';
import { FAST_PINCH, FIT_PHASE, pickPoints, planRoute, SLOW_PINCH, wheelFrames, zoomDeltas } from '../src/perf/route';
import type { Move } from '../src/perf/route';
import { frameStats, longStats, quantile, shortAgent, sizeHistogram, spread } from '../src/perf/stats';
import { wheelZoomFactor } from '../src/canvas/camera';

describe('stats', () => {
  it('takes quantiles by nearest rank', () => {
    const s = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

    expect(quantile(s, 0.5)).toBe(5);
    expect(quantile(s, 0.95)).toBe(10);
    expect(quantile(s, 0.9)).toBe(9);
    expect(quantile(s, 0)).toBe(1);
    expect(quantile([], 0.5)).toBe(0);
  });

  it('spreads counts into min, median, p90 and max', () => {
    expect(spread([30, 10, 20])).toEqual({ n: 3, min: 10, median: 20, p90: 30, max: 30 });
    expect(spread([])).toEqual({ n: 0, min: 0, median: 0, p90: 0, max: 0 });
  });

  it('reads frame gaps: median, p95, stutters and fps', () => {
    // 60 frames at 16.7 ms, then one of 40 ms and one of 80 ms
    const stamps = [0];

    for (let i = 0; i < 60; i++) stamps.push(stamps.at(-1)! + 16.7);
    stamps.push(stamps.at(-1)! + 40, stamps.at(-1)! + 40 + 80);
    const f = frameStats(stamps);

    expect(f.frames).toBe(63);
    expect(f.medianMs).toBe(16.7);
    expect(f.maxMs).toBe(80);
    expect(f.over33).toBe(2);
    expect(f.over50).toBe(1);
    expect(f.fps).toBeCloseTo((62 * 1000) / (60 * 16.7 + 120), 0);
    expect(frameStats([5])).toMatchObject({ frames: 1, fps: 0, p95Ms: 0 });
  });

  it('counts the long frames of a phase only', () => {
    const entries = [
      { start: 10, duration: 120, blocking: 70 },
      { start: 500, duration: 60, blocking: 10 },
      { start: 2000, duration: 300, blocking: 250 },
    ];

    expect(longStats(entries, 0, 1000)).toEqual({ count: 2, blockingMs: 80, worstMs: 120 });
    expect(longStats(entries, 1001, 1500)).toEqual({ count: 0, blockingMs: 0, worstMs: 0 });
  });

  it('makes a histogram of frame sizes, the most common first', () => {
    expect(
      sizeHistogram([
        { w: 1440, h: 900 },
        { w: 390, h: 844 },
        { w: 390, h: 844 },
      ]),
    ).toEqual([
      { w: 390, h: 844, kind: 'mobile', count: 2 },
      { w: 1440, h: 900, kind: 'web', count: 1 },
    ]);
  });

  it('keeps only the browser, its major version and the system from a user agent', () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';

    expect(shortAgent(`${mac} Version/18.2 Safari/605.1.15`)).toEqual({ browser: 'Safari 18', os: 'macOS' });
    expect(shortAgent(`${mac} Chrome/143.0.7000.12 Safari/537.36`)).toEqual({ browser: 'Chrome 143', os: 'macOS' });
    expect(
      shortAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.3595.9'),
    ).toEqual({ browser: 'Edge 142', os: 'Windows' });
    expect(shortAgent('Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0')).toEqual({
      browser: 'Firefox 140',
      os: 'Linux',
    });
  });
});

describe('the camera route', () => {
  /** Plays pinch deltas through the controller's own math, at one point. */
  const pinch = (k: number, deltas: number[]) =>
    deltas.reduce((c, d) => zoomAt(c, wheelZoomFactor(d, true), 300, 200), { x: 0, y: 0, k }).k;

  it('pinches from one zoom to another in equal fractional steps', () => {
    const d = zoomDeltas(0.07, 1, FAST_PINCH);

    expect(d.length).toBeGreaterThan(1);
    expect(d.every((x) => x === d[0] && x < 0 && !Number.isInteger(x) && Math.abs(x) <= FAST_PINCH)).toBe(true);
    expect(pinch(0.07, d)).toBeCloseTo(1, 2);
    expect(zoomDeltas(0.07, 1, SLOW_PINCH).length).toBeGreaterThan(d.length * 3);
    expect(zoomDeltas(0.5, 0.5, FAST_PINCH)).toEqual([]);
  });

  const input = {
    fitK: 0.08,
    size: { w: 1000, h: 700 },
    points: [
      { x: 500, y: 350 },
      { x: 100, y: 100 },
      { x: 900, y: 600 },
      { x: 400, y: 200 },
    ],
  };

  it('is the same every time, in seven phases', () => {
    const plan = planRoute(input);

    expect(plan).toEqual(planRoute(input));
    expect([FIT_PHASE, ...plan].map((p) => p.key)).toEqual([
      'fit',
      'zoomIn',
      'zoomOut',
      'jumps',
      'panHalf',
      'panFit',
      'slow',
    ]);
  });

  it('zooms in to a screen at its real size and back out to the fit', () => {
    const plan = planRoute(input);
    const zooms = (key: string) =>
      plan.find((p) => p.key === key)!.moves.filter((m): m is Extract<Move, { kind: 'zoom' }> => m.kind === 'zoom');

    expect(pinch(input.fitK, zooms('zoomIn')[0]!.deltas)).toBeCloseTo(1, 2);
    expect(pinch(1, zooms('zoomOut')[0]!.deltas)).toBeCloseTo(input.fitK, 4);
    // three jumps, each in and out at its own point
    const jumps = zooms('jumps');

    expect(jumps.map((z) => z.at)).toEqual([
      input.points[1],
      input.points[1],
      input.points[2],
      input.points[2],
      input.points[3],
      input.points[3],
    ]);
    expect(
      pinch(
        input.fitK,
        jumps.flatMap((z) => z.deltas),
      ),
    ).toBeCloseTo(input.fitK, 4);
  });

  it('pans out and back, ending where it started', () => {
    for (const key of ['panHalf', 'panFit', 'slow']) {
      const frames = planRoute(input)
        .find((p) => p.key === key)!
        .moves.filter((m) => m.kind === 'pan')
        .flatMap(wheelFrames);
      const sum = frames.reduce((s, f) => ({ x: s.x + f.deltaX, y: s.y + f.deltaY }), { x: 0, y: 0 });

      expect(frames.length).toBeGreaterThan(100);
      expect(frames.every((f) => !f.ctrlKey)).toBe(true);
      expect(Math.abs(sum.x) + Math.abs(sum.y)).toBeLessThan(1e-6);
    }
  });

  it('sends one wheel event per frame: Ctrl for a pinch, plain for a swipe, none for a wait', () => {
    expect(wheelFrames({ kind: 'zoom', at: { x: 1, y: 2 }, deltas: [-1.5, -1.5] })).toEqual([
      { deltaX: 0, deltaY: -1.5, ctrlKey: true, at: { x: 1, y: 2 } },
      { deltaX: 0, deltaY: -1.5, ctrlKey: true, at: { x: 1, y: 2 } },
    ]);
    expect(wheelFrames({ kind: 'pan', dx: 3.5, dy: 0, frames: 2 })).toHaveLength(2);
    expect(wheelFrames({ kind: 'pause', ms: 100 })).toEqual([]);
  });

  it('picks points spread over the cards, inside the board', () => {
    const cards = Array.from({ length: 11 }, (_, i) => ({ x: i * 100, y: 0, w: 80, h: 160 }));
    const points = pickPoints(cards, { w: 900, h: 700 });

    expect(points).toEqual([
      { x: 540, y: 80 },
      { x: 140, y: 80 },
      { x: 840, y: 80 },
      { x: 340, y: 80 },
    ]);
    // a card past the right edge: its point is moved in
    expect(pickPoints([{ x: 2000, y: 0, w: 10, h: 10 }], { w: 900, h: 700 })[0]).toEqual({ x: 892, y: 8 });
  });
});

describe('the measuring page', () => {
  it('has its own address, with an optional page', () => {
    expect(parseRoute('#/perf')).toEqual({ view: 'perf' });
    expect(parseRoute('#/perf/web')).toEqual({ view: 'perf', pageKey: 'web' });
  });

  it('opens on the page with the most screens', () => {
    const page = (key: string, screens: string[], states: string[] = []): Page =>
      ({
        key,
        name: key,
        flows: [{ key: 'f', name: 'f', screens, states: states.map((s) => ({ screen: s, of: screens[0]! })) }],
      }) as Page;

    expect(busiestPage([page('a', ['1', '2']), page('b', ['3'], ['4', '5']), page('c', ['6'])])?.key).toBe('b');
    expect(busiestPage([])).toBeUndefined();
  });
});
