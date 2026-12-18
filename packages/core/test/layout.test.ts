import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  boardFeatures,
  BUILT_IN_VIEWPORTS,
  buildDiagram,
  cardSize,
  checkDiagram,
  G,
  layoutBoard,
  loadProject,
} from '../src';
import type { BoardLayout, Diagram, Flow, Hotspot, LinkMap, Screen } from '../src';
import { CARD_UI } from '../src/card-ui.ts';
import { featuresPage } from './synthetic.ts';

const spot = (to: string, y = 100): Hotspot => ({
  to,
  label: to,
  trigger: 'tap',
  x: 10,
  y,
  w: 100,
  h: 40,
  belowFold: false,
});
const screen = (id: string, viewport = 'mobile'): Screen => ({
  id,
  title: id,
  code: id.toUpperCase(),
  viewport,
  file: `screens/${id}.screen.tsx`,
  component: null,
});
const screens = new Map<string, Screen>([
  ...['a', 'b', 'c', 'd', 'e', 's'].map((id) => [id, screen(id)] as const),
  ['w', screen('w', 'desktop')],
]);
const board = (flows: Flow[], links: LinkMap | null = {}, flowKey?: string, all = screens): BoardLayout => {
  const page = { key: 'p', name: 'P', flows };

  return layoutBoard({ pages: [page], page, flowKey, screens: all, viewports: BUILT_IN_VIEWPORTS, links });
};
const card = (l: BoardLayout, id: string) => l.cards.find((c) => c.screenId === id)!;
/** The board as the readability check reads a diagram. */
const asDiagram = (l: BoardLayout): Diagram => ({
  ...l,
  nodes: [
    ...l.cards.map((c) => ({ ...c, id: c.screenId, screen: c.screenId, label: c.screenId, tone: 'normal' as const })),
    ...l.exits,
    ...l.refs,
  ],
  level: 'page',
  counts: { states: 0, loops: 0, errors: 0, other: 0 },
  screens: l.cards.length,
  warnings: [],
});
const overlap = (p: { x: number; y: number; w: number; h: number }, q: typeof p) =>
  p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;

describe('layoutBoard: the board is the flows diagram with live screens', () => {
  it('lays the main path of a feature out in one row, left to right, the title rows on one line', () => {
    const l = board([{ key: 'F1', name: 'f', screens: ['a', 'b', 'c'] }]);
    const [a, b, c] = ['a', 'b', 'c'].map((id) => card(l, id));

    expect(l.fields.map((f) => f.key)).toEqual(['F1']);
    expect(new Set([a!.y, b!.y, c!.y]).size).toBe(1);
    expect(a!.x + a!.w).toBeLessThan(b!.x);
    expect(b!.x + b!.w).toBeLessThan(c!.x);
  });

  it('hangs a state under its step', () => {
    const l = board([
      { key: 'F1', name: 'f', screens: ['a', 'b', 's'], states: [{ screen: 's', of: 'b', kind: 'empty' }] },
    ]);
    const b = card(l, 'b');
    const s = card(l, 's');

    expect(s.kind).toBe('state');
    expect(s.tag).toBe('Empty');
    expect(s.y).toBeGreaterThan(b.y + b.h);
    expect(s.x).toBeLessThan(b.x + b.w);
    expect(s.x + s.w).toBeGreaterThan(b.x);
  });

  it('draws an alternative flow as a branch one row lower, in the field of its feature', () => {
    const l = board([
      { key: 'F1', name: 'f', path: 'happy', screens: ['a', 'b', 'c', 'd'] },
      { key: 'F2', name: 'g', path: 'alternative', screens: ['a', 'e', 'd'] },
    ]);

    expect(l.fields).toHaveLength(1);
    expect(card(l, 'e').y).toBeGreaterThan(card(l, 'a').y + card(l, 'a').h);
    expect(card(l, 'e').flows).toEqual(['F2']);
    expect(card(l, 'a').flows).toEqual(['F1', 'F2']);
  });

  it('draws one field per happy flow, an alternative flow in the feature it leaves; the left panel gets the same features', () => {
    const flows: Flow[] = [
      { key: 'F1', name: 'One', screens: ['a', 'b'] },
      { key: 'F2', name: 'Two', screens: ['b', 'c'] },
      { key: 'F3', name: 'Three', screens: ['d', 'e'] },
      { key: 'F4', name: 'Four', path: 'alternative', screens: ['x', 'e'] },
    ];
    const l = board(flows);
    const page = { key: 'p', name: 'P', flows };

    expect(l.fields.map((f) => [f.key, f.flows])).toEqual([
      ['F1', ['F1']],
      ['F2', ['F2']],
      ['F3', ['F3', 'F4']],
    ]);
    // a screen is a live card once, in the first feature; the next one that passes through it has a small card there
    expect(l.cards.filter((c) => c.screenId === 'b').map((c) => c.field)).toEqual(['F1']);
    expect(l.refs.map((r) => [r.id, r.field, r.ref])).toEqual([['ref:F2:b', 'F2', { field: 'F1', name: 'One' }]]);
    expect(l.edges.find((e) => e.id === 'ref:F2:b>c')).toMatchObject({ kind: 'next', field: 'F2' });
    const ref = l.refs[0]!;
    const c = l.cards.find((q) => q.screenId === 'c')!;

    // in its place in the row: the next step to its right, on the same row
    expect(ref.x).toBeLessThan(c.x);
    expect(ref.y).toBeGreaterThan(c.y - 40);
    expect(ref.y + ref.h).toBeLessThan(c.y + c.h);
    expect(
      boardFeatures({ pages: [page], page, screens, viewports: BUILT_IN_VIEWPORTS, links: {} }).map((f) => [
        f.key,
        f.flows,
      ]),
    ).toEqual(l.fields.map((f) => [f.key, f.flows]));
  });

  it('draws a screen two features pass through live on the board of either, and once on the page', () => {
    const flows: Flow[] = [
      { key: 'F1', name: 'One', screens: ['a', 'b'] },
      { key: 'F2', name: 'Two', screens: ['b', 'c'] },
    ];
    const links: LinkMap = { a: [spot('b')], b: [spot('c')] };
    const page = board(flows, links);

    // the way on from b is drawn once, from the small card in F2, not also as a dashed arrow from F1
    expect(page.edges.filter((e) => e.kind === 'cross')).toEqual([]);
    expect(page.edges.find((e) => e.id === 'ref:F2:b>c')?.label).toBe('c');
    // on its own board a feature draws all its screens live; the way out of F1 is an exit card
    const two = board(flows, links, 'F2');

    expect(two.refs).toEqual([]);
    expect(two.cards.map((c) => c.screenId)).toEqual(['b', 'c']);
    expect(board(flows, links, 'F1').exits.map((x) => x.exit?.flowKey)).toEqual(['F2']);
  });

  it('leads into another feature: an exit card on the board of one feature, a dashed arrow between fields on the page', () => {
    const flows: Flow[] = [
      { key: 'F1', name: 'One', screens: ['a', 'b'] },
      { key: 'F3', name: 'Three', screens: ['d', 'e'] },
    ];
    const links: LinkMap = { a: [spot('b')], b: [spot('d')] };
    const one = board(flows, links, 'F1');

    expect(one.exits.map((x) => x.exit)).toEqual([{ flowKey: 'F3', name: 'Three' }]);
    expect(one.edges.find((e) => e.to === one.exits[0]!.id)).toMatchObject({ from: 'b', kind: 'exit', dashed: true });
    expect(one.cards.map((c) => c.screenId)).toEqual(['a', 'b']);

    const page = board(flows, links);

    expect(page.exits).toEqual([]);
    expect(page.edges.find((e) => e.from === 'b' && e.to === 'd')).toMatchObject({ kind: 'cross', dashed: true });
  });

  it('ends an arrow at the card, not in the room kept for a version switch or a tag the card does not have', () => {
    const flows: Flow[] = [{ key: 'F1', name: 'f', screens: ['a', 'b', 'c'] }];
    const links: LinkMap = { a: [spot('b')], b: [spot('c')], c: [spot('a')] };
    const page = { key: 'p', name: 'P', flows };
    const lay = (ui?: (s: string) => { above: boolean; below: boolean }) =>
      layoutBoard({ pages: [page], page, screens, viewports: BUILT_IN_VIEWPORTS, links, ui });
    const tip = (l: BoardLayout) => l.edges.find((e) => e.id === 'c>a')!.pts.at(-1)!;
    const start = (l: BoardLayout) => l.edges.find((e) => e.id === 'c>a')!.pts[0]!;
    // the way back runs in the channel above the row: it leaves c from the top and comes down onto a
    const plain = lay(() => ({ above: false, below: false }));

    expect(tip(plain).y).toBe(card(plain, 'a').y);
    expect(start(plain).y).toBe(card(plain, 'c').y);
    // a card with a version switch keeps the arrow above it, clear of the switch
    const switched = lay((id) => ({ above: id === 'a', below: false }));

    expect(tip(switched).y).toBe(card(switched, 'a').y - 34);
    expect(start(switched).y).toBe(card(switched, 'c').y);
  });

  it('widens a narrow field to hold its name card and the pills beside it, and leaves a wide one as it is', () => {
    const flows: Flow[] = [
      { key: 'F1', name: 'A feature with a rather long name', screens: ['a'] },
      { key: 'F2', name: 'w', screens: ['b', 'c', 'd', 'e'] },
    ];
    const page = { key: 'p', name: 'P', flows };
    const lay = (headBeside?: number) =>
      layoutBoard({ pages: [page], page, screens, viewports: BUILT_IN_VIEWPORTS, links: {}, headBeside });
    const field = (l: BoardLayout, key: string) => l.fields.find((x) => x.key === key)!;
    const plain = lay();
    const pills = lay(300);
    const narrow = field(pills, 'F1');
    const pad = narrow.head.x - narrow.x;

    // without the room the one card and the name card set the field, and the pills would be squeezed into the rest
    expect(field(plain, 'F1').w).toBeLessThan(pad * 2 + field(plain, 'F1').head.w + 300);
    // with it the field holds the name card and the room beside it, at the same distance from both edges
    expect(narrow.w).toBe(pad * 2 + narrow.head.w + 300);
    expect(narrow.head).toEqual(field(plain, 'F1').head);
    // a field already wider than its name card and the pills does not move
    expect(field(pills, 'F2').w).toBe(field(plain, 'F2').w);
  });

  it('keeps no room for a version switch or a tag in a feature where no card has one', () => {
    const flows: Flow[] = [
      { key: 'F1', name: 'f', screens: ['a', 'b'] },
      { key: 'F2', name: 'g', screens: ['c'] },
    ];
    const page = { key: 'p', name: 'P', flows };
    const lay = (ui?: (s: string) => { above: boolean; below: boolean }, room?: (s: string) => boolean) =>
      layoutBoard({ pages: [page], page, screens, viewports: BUILT_IN_VIEWPORTS, links: {}, ui, room });
    // the room between the name card and a card, and under the card to the edge of its field
    const above = (l: BoardLayout, id: string) => {
      const f = l.fields.find((x) => x.key === card(l, id).field)!;

      return card(l, id).y - (f.head.y + f.head.h);
    };
    const below = (l: BoardLayout, id: string) => {
      const f = l.fields.find((x) => x.key === card(l, id).field)!;

      return f.y + f.h - (card(l, id).y + card(l, id).h);
    };
    const all = lay();
    // b of F1 has a change: F1 keeps both bands for both its cards (its row stays level); F2 has none, so no room
    const one = lay((id) => ({ above: id === 'b', below: id === 'b' }));

    expect(card(one, 'a').y).toBe(card(one, 'b').y);
    expect(above(one, 'a')).toBe(above(all, 'a'));
    expect(below(one, 'a')).toBe(below(all, 'a'));
    expect(above(all, 'c') - above(one, 'c')).toBe(34);
    expect(below(all, 'c') - below(one, 'c')).toBe(24);
    expect(checkDiagram(asDiagram(one))).toEqual([]);
    // in Approved nothing is drawn around b, but its feature keeps the room, so the switch never moves a field
    const approved = lay(
      () => ({ above: false, below: false }),
      (id) => id === 'b',
    );

    expect(card(approved, 'a').y).toBe(card(one, 'a').y);
    expect(card(approved, 'c').y).toBe(card(one, 'c').y);
  });

  it('keeps room for the interface the viewer draws around a card, as big as its CSS says', () => {
    const css = readFileSync(new URL('../../viewer/src/styles/changes.css', import.meta.url), 'utf8');
    const rule = (selector: string) =>
      css.match(new RegExp(`\\n${selector.replaceAll('.', '\\.')} \\{([^}]*)\\}`))![1]!;
    const px = (block: string, prop: string) => Number(block.match(new RegExp(`\\n\\s*${prop}: (-?\\d+)px;`))![1]);
    const sw = rule('.pd-card__switch');
    const tag = rule('.pd-card__review');

    expect(-px(sw, 'top')).toBe(CARD_UI.switchTop);
    expect(px(sw, 'height')).toBe(CARD_UI.switchH);
    expect(px(tag, 'margin-top')).toBe(CARD_UI.tagGap);
    expect(px(tag, 'height')).toBe(CARD_UI.tagH);
    // the switch sits inside the band above a card, the tag inside the band under it
    const l = layoutBoard({
      pages: [{ key: 'p', name: 'P', flows: [{ key: 'F1', name: 'f', screens: ['a'] }] }],
      page: { key: 'p', name: 'P', flows: [{ key: 'F1', name: 'f', screens: ['a'] }] },
      screens,
      viewports: BUILT_IN_VIEWPORTS,
      links: {},
    });
    const a = card(l, 'a');
    const f = l.fields[0]!;

    expect(a.y - CARD_UI.switchTop).toBeGreaterThanOrEqual(f.head.y + f.head.h);
    expect(a.frame.y + a.frame.h + CARD_UI.tagGap + CARD_UI.tagH).toBeLessThanOrEqual(f.y + f.h);
  });

  it('starts an arrow beside the element that triggers it', () => {
    const l = board([{ key: 'F1', name: 'f', screens: ['a', 'b'] }], { a: [spot('b', 400)] });
    const a = card(l, 'a');
    const start = l.edges.find((e) => e.from === 'a' && e.to === 'b')!.pts[0]!;

    expect(start.x).toBeCloseTo(a.x + a.w, 5);
    expect(start.y).toBeCloseTo(a.frame.y + (400 + 20) * a.frame.scale, 5);
  });

  it('gives a phone and a web page each its own size, with their title rows on one line and nothing overlapping', () => {
    const l = board([{ key: 'F1', name: 'f', screens: ['a', 'w', 'b'] }], { a: [spot('w')], w: [spot('b')] });
    const [a, w, b] = ['a', 'w', 'b'].map((id) => card(l, id));

    expect(a!.w).toBe(cardSize(BUILT_IN_VIEWPORTS.mobile).w);
    expect(w!.w).toBe(cardSize(BUILT_IN_VIEWPORTS.desktop).w);
    expect(new Set([a!.y, w!.y, b!.y]).size).toBe(1);
    expect(checkDiagram(asDiagram(l)).filter((i) => i.kind === 'overlap' || i.kind === 'crossing')).toEqual([]);
  });

  it('keeps a feature apart from the next by more than the interface of a card above and below it', () => {
    const l = board([
      { key: 'F1', name: 'One', screens: ['a', 'b'] },
      { key: 'F3', name: 'Three', screens: ['d', 'e'] },
    ]);
    const [f, g] = l.fields;
    const gap = Math.max(g!.x - (f!.x + f!.w), g!.y - (f!.y + f!.h));

    expect(gap).toBeGreaterThanOrEqual(120);
  });

  it('stands the cards in their places before the links are known, joined only by the steps of their path', () => {
    const l = board([{ key: 'F1', name: 'f', screens: ['a', 'b'] }], null);

    expect(l.cards.map((c) => c.screenId)).toEqual(['a', 'b']);
    expect(l.edges.map((e) => [e.kind, e.from, e.to])).toEqual([['next', 'a', 'b']]);
  });

  it('draws no lane for a version: the board lays out the flows it is given', () => {
    const flows = [
      {
        key: 'F1',
        name: 'f',
        screens: ['a', 'b'],
        versions: [{ key: 'v', name: 'v', state: 'open' as const, screens: [{ id: 'c', replaces: 'b' }] }],
      },
    ];
    const l = board(flows);

    expect(l.fields.map((f) => f.key)).toEqual(['F1']);
    expect(l.cards.map((c) => c.screenId)).toEqual(['a', 'b']);
  });

  it.each([20, 60])(
    'lays out a page of %i screens that reads: no card on a card, no arrow through one, no label on anything',
    (n) => {
      // shared screens (small cards), web pages among the phones, a hint and cards with a change on them
      const big = featuresPage(n);
      const all = new Map(
        [...new Set(big.input.flows.flatMap((f) => [...f.screens, ...(f.states ?? []).map((s) => s.screen)]))].map(
          (id) => [id, screen(id, big.web(id) ? 'desktop' : 'mobile')],
        ),
      );
      const page = { key: 'p', name: 'P', flows: big.input.flows };
      const l = layoutBoard({
        pages: [page],
        page,
        screens: all,
        viewports: BUILT_IN_VIEWPORTS,
        links: big.input.links,
        ui: big.ui,
      });

      expect(l.cards.length).toBeGreaterThanOrEqual(n);
      expect(l.refs.length).toBeGreaterThan(0);
      expect(new Set(l.cards.map((c) => c.w)).size).toBeGreaterThan(1);
      for (let i = 0; i < l.cards.length; i++)
        for (let j = i + 1; j < l.cards.length; j++) expect(overlap(l.cards[i]!, l.cards[j]!)).toBe(false);
      expect(checkDiagram(asDiagram(l)).map((i) => i.message)).toEqual([]);
    },
  );

  it('never starts an arrow on the point where another one meets the same side of a card', () => {
    const l = board(
      [
        { key: 'F1', name: 'one', screens: ['a', 'b'], states: [{ screen: 's', of: 'a', kind: 'empty' }] },
        { key: 'F2', name: 'two', screens: ['c'] },
      ],
      // the way out of the state starts at a button in the middle of it, where the arrow from its step comes in
      { a: [spot('b'), spot('s', 300)], s: [{ ...spot('c', 700), x: 145 }] },
    );
    const into = l.edges.find((e) => e.from === 'a' && e.to === 's')!;
    const out = l.edges.find((e) => e.from === 's' && e.to === 'c')!;
    const [end, start] = [into.pts.at(-1)!, out.pts[0]!];

    // both on the top of the state's card, a slot apart
    expect(end.y).toBe(start.y);
    expect(end.y).toBeLessThanOrEqual(card(l, 's').y);
    expect(Math.abs(end.x - start.x)).toBeGreaterThanOrEqual(12);
  });

  it('draws a step and its state that link both ways as two arrows side by side, never one on the other', () => {
    const l = board(
      [{ key: 'F1', name: 'one', screens: ['a', 'b'], states: [{ screen: 's', of: 'a', kind: 'empty' }] }],
      { a: [spot('b'), spot('s', 300)], s: [spot('a', 20)] },
    );
    const down = l.edges.find((e) => e.from === 'a' && e.to === 's')!;
    const up = l.edges.find((e) => e.from === 's' && e.to === 'a')!;
    const xs = (pts: { x: number }[]) => new Set(pts.map((p) => Math.round(p.x)));

    expect(down && up).toBeTruthy();
    expect([...xs(down.pts)].some((x) => xs(up.pts).has(x))).toBe(false);
    expect(checkDiagram(asDiagram(l)).map((i) => i.message)).toEqual([]);
    // nothing before the margin: a view that fits 0 to w would cut it
    for (const e of l.edges) {
      for (const p of e.pts) expect(Math.min(p.x, p.y)).toBeGreaterThanOrEqual(0);
      if (e.labelRect) expect(Math.min(e.labelRect.x, e.labelRect.y)).toBeGreaterThanOrEqual(0);
    }
  });

  it('draws nothing before the margin, an arrow routed round the outside and its label included', () => {
    const d = buildDiagram(featuresPage(60).input, {
      level: 'page',
      show: { states: true, loops: true, errors: true, other: true },
    });

    for (const e of d.edges) {
      for (const p of e.pts) expect(Math.min(p.x, p.y)).toBeGreaterThanOrEqual(0);
      if (e.labelRect) expect(Math.min(e.labelRect.x, e.labelRect.y)).toBeGreaterThanOrEqual(0);
    }
  });

  it('keeps a run of web pages tight when their arrows carry no label', () => {
    const web = new Map(
      ['w1', 'w2', 'w3'].map((id) => [id, { ...screen(id, 'desktop'), title: id }] as [string, Screen]),
    );
    const l = board([{ key: 'F1', name: 'f', screens: ['w1', 'w2', 'w3'] }], null, undefined, web);
    const [p, q] = [card(l, 'w1'), card(l, 'w2')];

    // the gap counts a web page as a phone and a bit (240), not as its whole width (460)
    expect(q.x - (p.x + p.w)).toBeLessThanOrEqual(240 * 0.75 + 1);
  });

  it('wraps features that lead into each other into rows, so a page stays about as wide as a screen', () => {
    const keys = ['a', 'b', 'c', 'd', 'e', 's'];
    // a chain: each feature leads into the next, so each stands in a column of its own
    const flows: Flow[] = keys.map((id, i) => ({ key: `F${i}`, name: id, screens: [id] }));
    const links: LinkMap = Object.fromEntries(keys.slice(0, -1).map((id, i) => [id, [spot(keys[i + 1]!)]]));
    const l = board(flows, links);

    expect(new Set(l.fields.map((f) => f.y)).size).toBeGreaterThan(1);
    expect(l.w / l.h).toBeLessThan(2.4);
    // and in reading order: the first feature of the second row comes after the last of the first
    const rows = [...new Set(l.fields.map((f) => f.y))].sort((m, n) => m - n);
    const first = l.fields.filter((f) => f.y === rows[0]);

    expect(first.map((f) => f.key)).toEqual(flows.slice(0, first.length).map((f) => f.key));
  });

  it('sizes web cards by width and phone cards by height', () => {
    expect(cardSize(BUILT_IN_VIEWPORTS.mobile).frameH).toBe(G.deviceFrameH);
    expect(cardSize(BUILT_IN_VIEWPORTS.desktop).frameW).toBe(G.pageFrameW);
  });
});

describe('loadProject', () => {
  it('derives ids from file names and reports problems instead of throwing', () => {
    const C = () => null;
    const { project, problems } = loadProject(
      { title: 'T' },
      {
        '/screens/x/list.screen.tsx': { default: C, meta: { code: 'L-01', title: 'List' } },
        '/screens/y/list.screen.tsx': { default: C, meta: { code: 'L-02', title: 'Dup' } },
        '/screens/z/odd.screen.tsx': { default: C, meta: { code: 'l-01', title: 'Same code', viewport: 'watch' } },
        '/screens/z/nometa.screen.tsx': { default: C },
      },
      {
        '/flows/a.flow.ts': {
          default: { key: 'p', name: 'P', flows: [{ key: 'F', name: 'F', screens: ['list', 'ghost'] }] },
        },
      },
    );

    expect(project.screens.map((s) => s.id)).toEqual(['list', 'odd']);
    expect(problems.map((p) => p.message)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('duplicate screen id "list"'),
        expect.stringContaining('code l-01 is already used'),
        expect.stringContaining('unknown viewport "watch"'),
        expect.stringContaining('no `meta` export'),
        expect.stringContaining('missing screen "ghost"'),
      ]),
    );
  });

  it('shows a responsive page at its first size on the board and checks every size', () => {
    const C = () => null;
    const { project, problems } = loadProject(
      { title: 'T' },
      {
        '/screens/home.screen.tsx': {
          default: C,
          meta: { title: 'Home', viewports: ['desktop', 'tablet-web', 'mobile-web'] },
        },
        '/screens/odd.screen.tsx': { default: C, meta: { title: 'Odd', viewports: ['desktop', 'fridge'] } },
      },
      {},
    );

    expect(project.screens.find((s) => s.id === 'home')?.viewport).toBe('desktop');
    expect(problems.map((p) => p.message)).toEqual([expect.stringContaining('unknown viewport "fridge"')]);
  });
});
