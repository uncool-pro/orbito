import { describe, expect, it } from 'vitest';

import { DIAGRAM_CARD, DIAGRAM_SPACE, SHOW_FEATURE } from '../src';
import type { DiagramEdge, DiagramInput, DiagramNode, Flow, LinkMap } from '../src';
import { arrangePage, placeFeature, showFeature } from '../src/diagram-arrange.ts';
import { ontoCards, planEdges } from '../src/diagram-edges.ts';
import { placeLabels } from '../src/diagram-labels.ts';
import { buildStructure, featuresOf, ownersOf, readFlows, screensOfFlows } from '../src/diagram-structure.ts';
import { estimate } from '../src/diagram-units.ts';
import type { Ctx } from '../src/diagram-units.ts';
import { featuresPage } from './synthetic.ts';

// Each phase of the diagram engine on its own, through its interface: what one phase hands the next. The engine as a
// whole is tested in diagram.test.ts and layout.test.ts; this file pins the seams between its phases.

const tap = (to: string, label = to) => ({ to, label, trigger: 'tap', x: 10, y: 10, w: 40, h: 20, belowFold: false });
const inputOf = (flows: Flow[], links: LinkMap = {}, gone: string[] = []): DiagramInput => {
  const all = new Set(flows.flatMap((f) => [...f.screens, ...(f.states ?? []).flatMap((s) => [s.screen, s.of])]));

  return { flows, links, exists: (id) => all.has(id) && !gone.includes(id), nameOf: (id) => id.toUpperCase() };
};
const ctx = (level: 'page' | 'feature' = 'page'): Ctx => ({
  level,
  exit: DIAGRAM_CARD[level],
  measure: estimate,
  S: DIAGRAM_SPACE,
  allLabels: false,
  headBeside: 0,
});

describe('the structure phases', () => {
  const flows: Flow[] = [
    {
      key: 'buy',
      name: 'Buy',
      path: 'happy',
      screens: ['list', 'item', 'cart'],
      states: [{ screen: 'empty', of: 'list' }],
    },
    { key: 'oops', name: 'Oops', path: 'negative', screens: ['item', 'error', 'cart'] },
    { key: 'help', name: 'Help', path: 'happy', screens: ['faq', 'ask'] },
  ];

  it('reads the flows: a screen that is gone is left out and reported, a state is not a step', () => {
    const { live, states, warnings } = readFlows(inputOf(flows, {}, ['ask']));

    expect(live.map((l) => l.seq)).toEqual([['list', 'item', 'cart'], ['item', 'error', 'cart'], ['faq']]);
    expect(states.get('empty')).toMatchObject({ of: 'list' });
    expect(warnings).toEqual([expect.objectContaining({ kind: 'missing-screen', flow: 'help', screen: 'ask' })]);
  });

  it('makes one feature per happy flow, and puts a flow that shares a screen into it', () => {
    const { live, states } = readFlows(inputOf(flows));
    const screens = screensOfFlows(live, states);
    const lists = featuresOf(live, screens);

    expect(lists).toEqual([[0, 1], [2]]);
    expect(screens[0]).toContain('empty');
  });

  it('draws each screen live once, in the first feature that has it on its main path', () => {
    const shared: Flow[] = [
      { key: 'a', name: 'A', path: 'happy', screens: ['home', 'x'] },
      { key: 'b', name: 'B', path: 'happy', screens: ['start', 'x'] },
    ];
    const { live, states } = readFlows(inputOf(shared));
    const screens = screensOfFlows(live, states);
    const lists = featuresOf(live, screens);
    const owner = ownersOf(live, lists, screens);

    expect(owner.get('x')).toBe(0);
    expect(owner.get('start')).toBe(1);
  });

  it('hands on groups whose steps, states and branches follow the flows', () => {
    const s = buildStructure(inputOf(flows, { item: [tap('error')], error: [tap('cart')] }));
    const buy = s.groups[0]!;

    expect(s.groups.map((g) => g.key)).toEqual(['buy', 'help']);
    expect(buy.steps.map((n) => n.screen)).toEqual(['list', 'item', 'cart']);
    expect(buy.nodes.get('empty')).toMatchObject({ kind: 'state' });
    expect(buy.branches).toEqual([
      expect.objectContaining({ tone: 'error', from: 'item', to: 'cart', ids: ['error'] }),
    ]);
  });
});

describe('who draws a screen live', () => {
  it('is decided once: every live card stands in the feature the owner map names, on a page and on each feature', () => {
    const page = featuresPage(20);

    for (const prefer of [undefined, ...page.input.flows.map((f) => f.key)]) {
      const s = buildStructure(page.input, prefer);

      for (const g of s.groups)
        for (const n of g.nodes.values()) {
          if (n.ref) expect(s.owner.get(n.screen)).not.toBe(g.index);
          else expect(s.owner.get(n.screen)).toBe(g.index);
        }
    }
  });
});

describe('the feature phases', () => {
  const flows: Flow[] = [
    {
      key: 'buy',
      name: 'Buy',
      path: 'happy',
      screens: ['list', 'item', 'cart'],
      states: [{ screen: 'empty', of: 'list' }],
    },
  ];
  const links: LinkMap = { list: [tap('item')], item: [tap('cart')] };

  it('shows what the filter keeps: a hidden state takes its arrow with it', () => {
    const s = buildStructure(inputOf(flows, links));
    const all = showFeature(s.groups[0]!, s, 'page', { states: true, loops: true, errors: true, other: true });
    const none = showFeature(s.groups[0]!, s, 'page', { states: false, loops: true, errors: true, other: true });

    expect(all.shown.nodes.map((n) => n.id)).toContain('empty');
    expect(none.shown.nodes.map((n) => n.id)).not.toContain('empty');
    expect(none.shown.edges.every((e) => e.to !== 'empty' && e.from !== 'empty')).toBe(true);
    // the counts are the feature's, whatever the filter hides
    expect(none.tally).toEqual(all.tally);
  });

  it('lays a feature out from 0, 0: the main path in a row, a state under its step, the field around both', () => {
    const s = buildStructure(inputOf(flows, links));
    const { shown } = showFeature(s.groups[0]!, s, 'page', SHOW_FEATURE);
    const c = ctx();
    const p = placeFeature(shown, c, () => DIAGRAM_CARD.page, DIAGRAM_CARD.page, '4 screens');
    const r = (id: string) => p.local.rects.get(id)!;

    expect(Math.min(...[...p.local.rects.values()].map((q) => q.x))).toBe(0);
    expect(r('list').y).toBe(r('item').y);
    expect(r('item').x).toBeGreaterThan(r('list').x + r('list').w);
    expect(r('empty').x).toBe(r('list').x);
    expect(r('empty').y).toBeGreaterThan(r('list').y + r('list').h);
    expect(p.w).toBeGreaterThanOrEqual(r('cart').x + r('cart').w + 2 * c.S.pad);
  });

  it('hands the router a link back in a channel above its row, where the field draws the row', () => {
    const back: LinkMap = { ...links, cart: [tap('list', 'Back to the list')] };
    const s = buildStructure(inputOf(flows, back));
    const { shown } = showFeature(s.groups[0]!, s, 'page', SHOW_FEATURE);
    const c = ctx();
    const p = placeFeature(shown, c, () => DIAGRAM_CARD.page, DIAGRAM_CARD.page, '4 screens');
    const loop = shown.edges.find((e) => e.from === 'cart' && e.to === 'list')!;
    const lane = p.local.channels.get(loop.id)!;

    // in the feature's own coordinates: above the row, which starts at 0 or below
    expect(lane).toBeLessThan(p.local.rects.get('list')!.y);
    expect(lane).toBeGreaterThanOrEqual(0);
    // on the page, the field's cards start under its padding and its name card; the lane keeps its place above them
    const at = { x: 40, y: 100 };
    const cardsY = at.y + c.S.pad + c.S.headH + c.S.headGap;
    const rect = new Map([...p.local.rects].map(([id, q]) => [id, { ...q, x: q.x + at.x, y: q.y + cardsY }]));
    const todo = planEdges([p], [at], [], { rect, field: new Map() }, c.S).find((t) => t.e.id === loop.id)!;

    expect(todo.channel).toBe(cardsY + lane);
    expect(todo.channel).toBeLessThan(rect.get('list')!.y);
    expect([todo.fromSide, todo.toSide]).toEqual(['t', 't']);
  });
});

describe('the page phase', () => {
  it('stands features that lead into each other in one column, in the order the ways lead', () => {
    const flows: Flow[] = [
      { key: 'pay', name: 'Pay', path: 'happy', screens: ['card', 'done'] },
      { key: 'shop', name: 'Shop', path: 'happy', screens: ['list', 'item'] },
    ];
    const s = buildStructure(inputOf(flows, { item: [tap('card')] }));
    const c = ctx();
    const placements = s.groups.map((g) =>
      placeFeature(showFeature(g, s, 'page', SHOW_FEATURE).shown, c, () => DIAGRAM_CARD.page, DIAGRAM_CARD.page, ''),
    );
    const cross = placements.flatMap((p) => p.cross.map((e) => ({ from: p.g.index, to: s.owner.get(e.to)!, e })));
    const [pay, shop] = arrangePage(placements, cross, c);

    expect(cross).toHaveLength(1);
    expect(shop!.x).toBe(pay!.x);
    expect(shop!.y).toBeLessThan(pay!.y);
  });
});

describe('the label phase', () => {
  it('puts a capsule on its arrow, clear of the cards, and leaves an arrow without a label alone', () => {
    const edge = (id: string, label?: string): DiagramEdge => ({
      id,
      from: 'a',
      to: 'b',
      field: 'f',
      kind: 'next',
      dashed: false,
      tone: 'normal',
      pts: [
        { x: 100, y: 50 },
        { x: 400, y: 50 },
      ],
      label,
      group: undefined,
      flows: [],
    });
    const cards = [
      { id: 'a', r: { x: 0, y: 20, w: 100, h: 60 } },
      { id: 'b', r: { x: 400, y: 20, w: 100, h: 60 } },
    ];
    const placed = placeLabels([edge('l', 'Next'), edge('n')], cards, ctx());
    const r = [...placed.values()][0]!;

    expect(placed.size).toBe(1);
    expect(r.x).toBeGreaterThanOrEqual(100);
    expect(r.x + r.w).toBeLessThanOrEqual(400);
  });
});

describe('the last phase on a board', () => {
  const card = (id: string, y: number): DiagramNode => ({
    id,
    screen: id,
    label: id,
    kind: 'step',
    tone: 'normal',
    field: 'f',
    flows: [],
    x: 0,
    y,
    w: 100,
    h: 200,
  });
  const down: DiagramEdge = {
    id: 'a>b',
    from: 'a',
    to: 'b',
    field: 'f',
    kind: 'next',
    dashed: false,
    tone: 'normal',
    pts: [
      { x: 50, y: 200 },
      { x: 50, y: 300 },
    ],
    group: undefined,
    flows: [],
  };
  const room = { above: 30, below: 20 };

  it('runs an arrow on to a card where the room kept for its interface is empty', () => {
    const [e] = ontoCards([down], [card('a', 0), card('b', 300)], () => ({
      ...room,
      drawn: { above: false, below: false },
    }));

    expect(e!.pts).toEqual([
      { x: 50, y: 180 },
      { x: 50, y: 330 },
    ]);
  });

  it('leaves it where the card draws its interface', () => {
    const [e] = ontoCards([down], [card('a', 0), card('b', 300)], () => ({
      ...room,
      drawn: { above: true, below: true },
    }));

    expect(e!.pts).toEqual(down.pts);
  });
});

// The phases together, the whole engine, are pinned by packages/viewer/test/layout-golden.test.ts: every field, card and
// arrow of the demo and of the synthetic pages, under every Show filter.
