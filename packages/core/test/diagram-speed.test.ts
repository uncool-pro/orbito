import { describe, expect, it, vi } from 'vitest';

import { BUILT_IN_VIEWPORTS, buildDiagram, layoutBoard } from '../src';
import type { DiagramInput, DiagramOptions } from '../src';
import { portOn, RectIndex, routeOrtho } from '../src/diagram-route.ts';
import { featuresPage, oneFeature } from './synthetic.ts';

// The layout runs whenever a page opens or a flow changes, so a slow one freezes the board. These bounds are generous
// (a laptop does each in a few tens of ms; before the fixes the same pages took 1.3 to 1.5 s), so a slow CI machine
// passes and a return of the old, quadratic searches does not.
const BOUND_MS = 500;
const ALL = { states: true, loops: true, errors: true, other: true };

const slowest = (input: DiagramInput, options: DiagramOptions) => {
  buildDiagram(input, options); // warm up the code once
  let worst = 0;

  for (let i = 0; i < 2; i++) {
    const t0 = performance.now();

    buildDiagram(input, options);
    worst = Math.max(worst, performance.now() - t0);
  }

  return worst;
};

describe('the layout of a big page', () => {
  it('lays out 120 screens in features side by side, arrows included, in well under a second', () => {
    const page = featuresPage(120);

    expect(page.count).toBeGreaterThanOrEqual(120);
    expect(slowest(page.input, { level: 'page', show: ALL })).toBeLessThan(BOUND_MS);
  });

  it('lays out one feature of 120 screens, arrows included, in well under a second', () => {
    const page = oneFeature(120);

    expect(page.count).toBeGreaterThanOrEqual(110);
    expect(slowest(page.input, { level: 'feature', flowKey: 'M', show: ALL })).toBeLessThan(BOUND_MS);
  });
});

describe('the board of a big page', () => {
  it('lays out 120 live screens in their fields, arrows from their elements included, in well under a second', () => {
    const big = featuresPage(120);
    const ids = new Set(big.input.flows.flatMap((f) => [...f.screens, ...(f.states ?? []).map((s) => s.screen)]));
    const screens = new Map(
      [...ids].map((id) => [
        id,
        { id, title: id, viewport: big.web(id) ? 'desktop' : 'mobile', file: `${id}.tsx`, component: null },
      ]),
    );
    const page = { key: 'p', name: 'P', flows: big.input.flows };
    const run = () =>
      layoutBoard({ pages: [page], page, screens, viewports: BUILT_IN_VIEWPORTS, links: big.input.links, ui: big.ui });

    run();
    let worst = 0;

    for (let i = 0; i < 2; i++) {
      const t0 = performance.now();

      expect(run().cards.length).toBeGreaterThanOrEqual(120);
      worst = Math.max(worst, performance.now() - t0);
    }
    expect(worst).toBeLessThan(BOUND_MS);
  });
});

describe('a route that cannot exist', () => {
  // a card right under the target, closer than the margin an arrow keeps: the arrow could never come in from the top
  const a = { x: 0, y: 200, w: 100, h: 40 };
  const b = { x: 300, y: 200, w: 100, h: 40 };
  const lid = { x: 290, y: 150, w: 120, h: 45 };
  const many = Array.from({ length: 400 }, (_, i) => ({
    id: `n${i}`,
    r: { x: 600 + (i % 20) * 150, y: Math.floor(i / 20) * 80, w: 100, h: 40 },
  }));

  it('is refused at once, without searching the whole page', () => {
    // every step of a search asks the index of cards whether it runs into one: refusing at once asks twice
    const asked = vi.spyOn(RectIndex.prototype, 'containing');
    const r = routeOrtho({
      from: portOn(a, 'r'),
      to: portOn(b, 't'),
      obstacles: [{ id: 'a', r: a }, { id: 'b', r: b }, { id: 'lid', r: lid }, ...many],
      ends: ['a', 'b'],
    });

    expect(r).toBeNull();
    expect(asked.mock.calls.length).toBeLessThan(10);
    asked.mockRestore();
  });

  it('is not looked for past the cost of a route already in hand', () => {
    const obstacles = [
      { id: 'a', r: a },
      { id: 'b', r: b },
    ];
    const free = routeOrtho({ from: portOn(a, 'b'), to: portOn(b, 'b'), obstacles, ends: ['a', 'b'] });

    expect(free).not.toBeNull();
    expect(
      routeOrtho({ from: portOn(a, 'b'), to: portOn(b, 'b'), obstacles, ends: ['a', 'b'], limit: free!.cost }),
    ).toBeNull();
    expect(
      routeOrtho({ from: portOn(a, 'b'), to: portOn(b, 'b'), obstacles, ends: ['a', 'b'], limit: free!.cost + 1 })?.pts,
    ).toEqual(free!.pts);
  });
});

describe('the index of rectangles', () => {
  // a board's fields are thousands of units wide, and every arrow is routed with them as soft areas: filed in buckets of
  // a card's size, one field filled hundreds of thousands of buckets per arrow (a 120-screen board took 175 ms, not 80)
  it('files a huge rectangle once, and still finds it', () => {
    const field = { x: -50_000, y: -50_000, w: 100_000, h: 100_000 };
    const card = { x: 10, y: 10, w: 100, h: 40 };
    const t0 = performance.now();
    const index = new RectIndex([card, field]);

    expect(performance.now() - t0).toBeLessThan(50);
    expect(index.containing(20, 20)).toEqual([0, 1]);
    expect(index.containing(5000, 5000)).toEqual([1]);
    expect(index.near({ x: 5000, y: 5000, w: 1, h: 1 })).toEqual([1]);
  });
});
