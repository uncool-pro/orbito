import { describe, expect, it } from 'vitest';

import { buildDiagram, checkDiagram, checkFlows, chevron, diagramFeatures, roundedPath, SHOW_FEATURE } from '../src';
import type { Diagram, DiagramInput, Flow, LinkMap } from '../src';
import { portOn, routeOrtho } from '../src/diagram-route.ts';

const known = (flows: Flow[]) =>
  new Set(flows.flatMap((f) => [...f.screens, ...(f.states ?? []).flatMap((s) => [s.screen, s.of])]));
const input = (flows: Flow[], links: LinkMap | null = {}, more: Partial<DiagramInput> = {}): DiagramInput => {
  const all = known(flows);

  return { flows, links, exists: (id) => all.has(id), nameOf: (id) => id, ...more };
};
const link = (to: string | null, label = '', y = 0) => ({
  to,
  label,
  trigger: 'tap',
  x: 0,
  y,
  w: 10,
  h: 10,
  belowFold: false,
});
const node = (d: Diagram, id: string) => {
  const n = d.nodes.find((q) => q.id === id);

  if (!n) throw new Error(`no card ${id}`);

  return n;
};
const edge = (d: Diagram, from: string, to: string) => d.edges.find((e) => e.from === from && e.to === to);
const feature = (
  flows: Flow[],
  links: LinkMap | null = {},
  show: Partial<Record<'states' | 'loops' | 'errors' | 'other', boolean>> = {},
) => buildDiagram(input(flows, links), { level: 'feature', show });
const rows = (d: Diagram) => [...new Set(d.nodes.map((n) => n.y))].sort((a, b) => a - b);

describe('the main path', () => {
  const flows: Flow[] = [{ key: 'A', name: 'Sign up', screens: ['welcome', 'form', 'confirm'] }];

  it('is one row, left to right, in the order of the flow', () => {
    const d = feature(flows);

    expect(rows(d)).toHaveLength(1);
    expect(d.nodes.map((n) => n.id)).toEqual(['welcome', 'form', 'confirm']);
    expect(node(d, 'welcome').x).toBeLessThan(node(d, 'form').x);
    expect(node(d, 'form').x).toBeLessThan(node(d, 'confirm').x);
    expect(edge(d, 'welcome', 'form')?.kind).toBe('next');
  });

  it('is tight in a plain run and roomier when a label needs the room', () => {
    const plain = feature(flows);
    const labelled = feature(flows, { welcome: [link('form', 'Start the sign up with your email address')] });
    const gap = (d: Diagram) => node(d, 'form').x - (node(d, 'welcome').x + node(d, 'welcome').w);

    expect(gap(plain)).toBeLessThan(node(plain, 'welcome').w);
    expect(gap(labelled)).toBeGreaterThan(gap(plain));
    expect(checkDiagram(labelled)).toEqual([]);
  });

  it('draws arrows with right angles that start at a card and end at the next', () => {
    const d = feature(flows);

    for (const e of d.edges)
      e.pts.slice(1).forEach((p, i) => {
        const q = e.pts[i]!;

        expect(Math.abs(p.x - q.x) < 0.5 || Math.abs(p.y - q.y) < 0.5).toBe(true);
      });
  });

  it('wraps a long path into rows and stays readable', () => {
    const screens = Array.from({ length: 14 }, (_, i) => `s${i + 1}`);
    const d = feature([{ key: 'L', name: 'Long', screens }]);

    expect(rows(d)).toHaveLength(3);
    expect(checkDiagram(d)).toEqual([]);
  });

  it('wraps where the flow says', () => {
    const screens = Array.from({ length: 6 }, (_, i) => `s${i + 1}`);
    const d = feature([{ key: 'L', name: 'Long', screens, layout: { wrap: 3 } }]);

    expect(rows(d)).toHaveLength(2);
    expect(node(d, 's4').x).toBe(node(d, 's1').x);
  });
});

describe('states', () => {
  const flows: Flow[] = [
    {
      key: 'A',
      name: 'Plants',
      screens: ['list', 'detail'],
      states: [
        { screen: 'list-empty', of: 'list', kind: 'empty' },
        { screen: 'list-error', of: 'list', kind: 'error' },
        { screen: 'list-x', of: 'list' },
      ],
    },
  ];

  it('hang under their step with a small tag of their kind', () => {
    const d = feature(flows, {}, { errors: true });
    const step = node(d, 'list');

    expect(node(d, 'list-empty').tag).toBe('Empty');
    expect(node(d, 'list-error').tag).toBe('Error');
    expect(node(d, 'list-x').tag).toBe('State');
    for (const id of ['list-empty', 'list-error', 'list-x']) {
      expect(node(d, id).y).toBeGreaterThan(step.y + step.h);
      expect(node(d, id).kind).toBe('state');
    }
    expect(checkDiagram(d)).toEqual([]);
  });

  it('wrap into rows past three', () => {
    const many: Flow[] = [
      {
        key: 'A',
        name: 'Many',
        screens: ['list'],
        states: ['a', 'b', 'c', 'd', 'e'].map((s) => ({ screen: s, of: 'list' })),
      },
    ];
    const d = feature(many);

    expect(new Set(['a', 'b', 'c'].map((s) => node(d, s).y)).size).toBe(1);
    expect(node(d, 'd').y).toBeGreaterThan(node(d, 'a').y);
    expect(node(d, 'd').x).toBe(node(d, 'a').x);
    expect(checkDiagram(d)).toEqual([]);
  });

  it('can be hidden by the filter and keep their count', () => {
    const d = feature(flows, {}, { states: false });

    expect(d.nodes.some((n) => n.kind === 'state' && n.group === 'states')).toBe(false);
    expect(d.counts.states).toBeGreaterThan(0);
  });
});

describe('flows that share screens are one feature', () => {
  const flows: Flow[] = [
    { key: 'H', name: 'Order', path: 'happy', screens: ['cart', 'address', 'pay', 'done'] },
    { key: 'G', name: 'Order as guest', path: 'alternative', screens: ['cart', 'guest', 'pay', 'done'] },
    { key: 'N', name: 'Payment declined', path: 'negative', screens: ['pay', 'declined'] },
    { key: 'X', name: 'Profile', screens: ['profile', 'settings'] },
  ];

  it('merges them, and keeps flows that share nothing apart', () => {
    const features = diagramFeatures(input(flows));

    expect(features).toHaveLength(2);
    expect(features[0]?.flows).toEqual(['H', 'G', 'N']);
    expect(features[1]?.flows).toEqual(['X']);
  });

  it('draws each screen once, the happy flow as the main row', () => {
    const d = feature(flows);

    expect(d.nodes.filter((n) => n.id === 'cart')).toHaveLength(1);
    const main = ['cart', 'address', 'pay', 'done'].map((id) => node(d, id));

    expect(new Set(main.map((n) => n.y)).size).toBe(1);
  });

  it('draws an alternative as a branch one row lower that leaves and rejoins the main row', () => {
    const d = feature(flows);
    const guest = node(d, 'guest');

    expect(guest.y).toBeGreaterThan(node(d, 'cart').y);
    expect(edge(d, 'cart', 'guest')).toBeDefined();
    expect(edge(d, 'guest', 'pay')).toBeDefined();
  });

  it('draws a negative flow as an error branch', () => {
    const d = buildDiagram(input(flows), { level: 'feature', show: { errors: true } });
    const declined = node(d, 'declined');

    expect(declined.tone).toBe('error');
    expect(declined.tag).toBe('Error');
    expect(declined.y).toBeGreaterThan(node(d, 'pay').y);
    expect(edge(d, 'pay', 'declined')?.tone).toBe('error');
    expect(checkDiagram(d)).toEqual([]);
  });

  it('draws an alternative that starts outside the main row as a way into the step it joins, on the page too', () => {
    const joins: Flow[] = [
      { key: 'H', name: 'Order', path: 'happy', screens: ['cart', 'pay', 'done'] },
      { key: 'R', name: 'Reorder', path: 'alternative', screens: ['history', 'pay', 'done'] },
    ];

    for (const level of ['page', 'feature'] as const) {
      const d = buildDiagram(input(joins), { level });

      expect(edge(d, 'history', 'pay')?.kind).toBe('branch');
      expect(checkDiagram(d)).toEqual([]);
    }
  });

  it('draws a screen live where it is a step of the main path, so a small card never points at a hidden one', () => {
    // err is an error branch of B (hidden on the page) and a step of A's main path: A draws it, B points at A
    const shared: Flow[] = [
      { key: 'B', name: 'Basket', path: 'happy', screens: ['b1', 'b2'] },
      { key: 'BN', name: 'Basket fails', path: 'negative', screens: ['b2', 'err', 'b2'] },
      { key: 'A', name: 'Account', path: 'happy', screens: ['a1', 'err'] },
    ];

    for (const show of [{}, { errors: true }]) {
      const page = buildDiagram(input(shared), { level: 'page', show });
      const ids = new Set(page.nodes.map((n) => n.id));

      for (const n of page.nodes.filter((x) => x.ref)) expect(ids.has(n.screen)).toBe(true);
      expect(ids.has('err')).toBe(true);
      expect(page.nodes.find((n) => n.id === 'err')?.tone).not.toBe('error');
    }
  });

  it('hides errors on the page until asked', () => {
    const page = buildDiagram(input(flows), { level: 'page' });

    expect(page.nodes.some((n) => n.id === 'declined')).toBe(false);
    expect(page.counts.errors).toBe(1);
    expect(page.fields).toHaveLength(2);
  });
});

describe('what an arrow says', () => {
  const flows: Flow[] = [{ key: 'A', name: 'Water', screens: ['list', 'detail', 'done'] }];

  it('draws a way the screen takes by itself with its wait, not with the word "auto"', () => {
    const links: LinkMap = {
      list: [link('detail', 'Open')],
      detail: [link('done', 'Mark as watered')],
      done: [{ ...link('list', 'Back to the list'), trigger: 'auto', after: 4000 }],
    };
    const loop = edge(feature(flows, links), 'done', 'list');

    expect(loop?.label).toBe('4 s · Back to the list');
    expect(loop?.wait).toEqual({ after: 4000 });
    expect(edge(feature(flows, links), 'list', 'detail')?.wait).toBeUndefined();
  });

  it('keeps the whole text of a shortened label', () => {
    const long = 'Water every plant in the living room';
    const e = edge(feature(flows, { list: [link('detail', long)] }), 'list', 'detail');

    expect(e?.label).toMatch(/…$/);
    expect(e?.title).toBe(long);
  });
});

describe('loops', () => {
  const flows: Flow[] = [{ key: 'A', name: 'Water', screens: ['list', 'detail', 'done'] }];
  const links: LinkMap = { done: [link('list', 'Back to the list')] };

  it('are drawn in a channel above the row, tagged as a loop, and never across cards', () => {
    const d = feature(flows, links);
    const loop = edge(d, 'done', 'list');
    const top = node(d, 'list').y;

    expect(loop?.kind).toBe('loop');
    expect(loop?.label).toBe('Back to the list');
    expect(Math.min(...(loop?.pts ?? []).map((p) => p.y))).toBeLessThan(top);
    expect(checkDiagram(d)).toEqual([]);
  });

  it('are hidden at the page level by default and counted', () => {
    const page = buildDiagram(input(flows, links), { level: 'page' });

    expect(page.edges.some((e) => e.kind === 'loop')).toBe(false);
    expect(page.counts.loops).toBe(1);
    expect(
      buildDiagram(input(flows, links), { level: 'page', show: { loops: true } }).edges.some((e) => e.kind === 'loop'),
    ).toBe(true);
  });

  it('show on one feature by default', () => {
    expect(SHOW_FEATURE.loops).toBe(true);
  });
});

describe('ways to other features', () => {
  const flows: Flow[] = [
    { key: 'A', name: 'Water', screens: ['list', 'detail'] },
    { key: 'B', name: 'Invite', screens: ['invite', 'sent'] },
  ];
  const links: LinkMap = { detail: [link('invite', 'Invite a sitter')] };

  it('are dark cards that lead to the feature, on the feature', () => {
    const d = feature(flows, links);
    const exit = d.nodes.find((n) => n.kind === 'exit');

    expect(exit?.exit?.name).toBe('Invite');
    expect(exit?.exit?.flowKey).toBe('B');
    expect(checkDiagram(d)).toEqual([]);
  });

  it('are dashed arrows between the fields on the page', () => {
    const d = buildDiagram(input(flows, links), { level: 'page' });
    const cross = d.edges.find((e) => e.kind === 'cross');

    expect(cross?.dashed).toBe(true);
    expect(cross?.label).toBe('Invite a sitter');
    expect(d.fields).toHaveLength(2);
    expect(checkDiagram(d)).toEqual([]);
  });

  it('are left out of the feature when the filter says so', () => {
    const d = feature(flows, links, { other: false });

    expect(d.nodes.some((n) => n.kind === 'exit')).toBe(false);
    expect(d.counts.other).toBe(1);
  });
});

describe('hints', () => {
  const flows = (layout: Flow['layout']): Flow[] => [{ key: 'A', name: 'Flow', screens: ['a', 'b', 'c'], layout }];

  it('put a screen in a column and row of the grid', () => {
    const plain = feature(flows(undefined));
    const hinted = feature(flows({ place: { c: { col: 0, row: 1 } } }));

    expect(node(hinted, 'c').x).toBe(node(hinted, 'a').x);
    expect(node(hinted, 'c').y).toBeGreaterThan(node(plain, 'c').y);
  });

  it('that would put a card over another are left out, and said as info', () => {
    // c to the first column of the second row, where the state of a stands
    const hinted: Flow[] = [
      {
        key: 'A',
        name: 'Flow',
        screens: ['a', 'b', 'c'],
        states: [{ screen: 's', of: 'a' }],
        layout: { place: { c: { col: 0, row: 1 } } },
      },
    ];
    const d = feature(hinted);
    const plain = feature([{ ...hinted[0]!, layout: undefined }]);

    expect(checkDiagram(d)).toEqual([]);
    expect(node(d, 'c')).toMatchObject({ x: node(plain, 'c').x, y: node(plain, 'c').y });
    expect(checkFlows(input(hinted)).warnings).toContainEqual(
      expect.objectContaining({ kind: 'blocked-hint', severity: 'info', screen: 'c' }),
    );
  });

  it('move a screen with its states', () => {
    const hinted: Flow[] = [
      {
        key: 'A',
        name: 'Flow',
        screens: ['a', 'b', 'c'],
        states: [{ screen: 's', of: 'c' }],
        layout: { place: { c: { col: 3 } } },
      },
    ];
    const d = feature(hinted);

    expect(node(d, 's').x).toBe(node(d, 'c').x);
    expect(node(d, 's').y).toBeGreaterThan(node(d, 'c').y);
    expect(checkDiagram(d)).toEqual([]);
  });

  it('that name an unknown screen are a warning, not a crash', () => {
    const d = feature(flows({ place: { nope: { col: 1 } } }));

    expect(d.warnings.some((w) => w.kind === 'unknown-hint' && w.severity === 'warning')).toBe(true);
    expect(d.nodes).toHaveLength(3);
  });
});

describe('freshness', () => {
  it('warns about a screen the flow names that no longer exists', () => {
    const flows: Flow[] = [{ key: 'A', name: 'Flow', screens: ['a', 'gone', 'c'] }];
    const d = buildDiagram({ ...input(flows), exists: (id) => id !== 'gone' }, { level: 'feature' });
    const w = d.warnings.find((q) => q.kind === 'missing-screen');

    expect(w?.severity).toBe('warning');
    expect(w?.screen).toBe('gone');
    expect(d.nodes.some((n) => n.id === 'gone')).toBe(false);
  });

  it('warns about a state of a screen that is not in the flow', () => {
    const flows: Flow[] = [{ key: 'A', name: 'Flow', screens: ['a'], states: [{ screen: 's', of: 'zzz' }] }];
    const d = feature(flows);

    expect(d.warnings.some((w) => w.kind === 'bad-state')).toBe(true);
  });

  it('warns about a link to a screen no feature draws, but not when another page has it', () => {
    const flows: Flow[] = [{ key: 'A', name: 'Flow', screens: ['a', 'b'] }];
    const links: LinkMap = { a: [link('orphan', 'Somewhere')] };
    const lone = buildDiagram(input(flows, links, { exists: () => true }), { level: 'page' });
    const other = buildDiagram(input(flows, links, { exists: () => true, elsewhere: () => true }), { level: 'page' });

    expect(lone.warnings.some((w) => w.kind === 'unshown-link' && w.severity === 'warning')).toBe(true);
    expect(other.warnings.some((w) => w.kind === 'unshown-link')).toBe(false);
  });

  it('is quiet when the structure matches', () => {
    const flows: Flow[] = [{ key: 'A', name: 'Flow', screens: ['a', 'b'] }];

    expect(buildDiagram(input(flows, { a: [link('b', 'Next')] }), { level: 'page' }).warnings).toEqual([]);
  });

  it('draws without links while they are being read', () => {
    const flows: Flow[] = [{ key: 'A', name: 'Flow', screens: ['a', 'b'] }];
    const d = buildDiagram(input(flows, null), { level: 'feature' });

    expect(d.edges).toHaveLength(1);
    expect(d.edges[0]?.label).toBeUndefined();
  });
});

describe('the readability check', () => {
  it('finds a card that an arrow runs through', () => {
    const d = feature([{ key: 'A', name: 'Flow', screens: ['a', 'b', 'c'] }]);
    const b = node(d, 'b');
    const broken: Diagram = {
      ...d,
      edges: d.edges.map((e) =>
        e.from === 'a'
          ? {
              ...e,
              pts: [
                { x: node(d, 'a').x + node(d, 'a').w, y: b.y + b.h / 2 },
                { x: b.x + b.w + 20, y: b.y + b.h / 2 },
              ],
            }
          : e,
      ),
    };

    expect(checkDiagram(broken).some((i) => i.kind === 'crossing')).toBe(true);
  });

  it('finds cards that overlap', () => {
    const d = feature([{ key: 'A', name: 'Flow', screens: ['a', 'b'] }]);
    const a = node(d, 'a');
    const broken: Diagram = { ...d, nodes: d.nodes.map((n) => (n.id === 'b' ? { ...n, x: a.x + 10, y: a.y } : n)) };

    expect(checkDiagram(broken).some((i) => i.kind === 'overlap')).toBe(true);
  });

  it('finds a label that covers a card and one that collides with another', () => {
    const d = feature([{ key: 'A', name: 'Flow', screens: ['a', 'b', 'c'] }], {
      a: [link('b', 'First')],
      b: [link('c', 'Second')],
    });
    const a = node(d, 'a');
    const onCard: Diagram = {
      ...d,
      edges: d.edges.map((e) =>
        e.from === 'a' && e.labelRect ? { ...e, labelRect: { ...e.labelRect, x: a.x + 5, y: a.y + 5 } } : e,
      ),
    };
    const both: Diagram = {
      ...d,
      edges: d.edges.map((e) =>
        e.labelRect && d.edges[0]?.labelRect ? { ...e, labelRect: { ...d.edges[0].labelRect } } : e,
      ),
    };

    expect(checkDiagram(onCard).some((i) => i.kind === 'label')).toBe(true);
    expect(checkDiagram(both).some((i) => i.kind === 'label')).toBe(true);
  });

  it('finds a gap narrower than its label', () => {
    const d = feature([{ key: 'A', name: 'Flow', screens: ['a', 'b'] }], {
      a: [link('b', 'A rather long label here')],
    });
    const e = d.edges[0]!;
    const l = e.labelRect!;
    const y = l.y + l.h / 2;
    const squeezed: Diagram = {
      ...d,
      edges: [
        {
          ...e,
          pts: [
            { x: l.x + l.w / 2 - 10, y },
            { x: l.x + l.w / 2 + 10, y },
          ],
        },
      ],
    };

    expect(checkDiagram(squeezed).some((i) => i.kind === 'gap')).toBe(true);
  });

  it('runs on the page and every feature with everything shown', () => {
    const flows: Flow[] = [
      { key: 'A', name: 'One', screens: ['a', 'b', 'c'], states: [{ screen: 'a-empty', of: 'a', kind: 'empty' }] },
      { key: 'B', name: 'Two', screens: ['x', 'y'] },
    ];
    const result = checkFlows(input(flows, { c: [link('a', 'Again')], b: [link('x', 'Go on')] }));

    expect(result.issues).toEqual([]);
    expect(result.warnings).toEqual([]);
  });
});

// A page the size the pilot projects have: ~20 screens in several flows of one feature that share screens, with
// labelled links, states, loops, alternatives and negative paths. Made up here, not copied from anywhere.
describe('a page of twenty screens', () => {
  const happy: Flow = {
    key: 'H',
    name: 'Book a trip',
    path: 'happy',
    screens: ['search', 'results', 'detail', 'seats', 'extras', 'passengers', 'pay', 'confirmation'],
    states: [
      { screen: 'results-empty', of: 'results', kind: 'empty' },
      { screen: 'seats-full', of: 'seats', kind: 'error' },
      { screen: 'pay-pending', of: 'pay' },
    ],
  };
  const flows: Flow[] = [
    happy,
    {
      key: 'A1',
      name: 'Book with a saved profile',
      path: 'alternative',
      screens: ['search', 'saved', 'detail', 'passengers-saved', 'pay', 'confirmation'],
    },
    { key: 'A2', name: 'Book from a deal', path: 'alternative', screens: ['deals', 'detail', 'seats'] },
    { key: 'A3', name: 'Change dates', path: 'alternative', screens: ['results', 'calendar', 'results'] },
    { key: 'A4', name: 'Add a baggage', path: 'alternative', screens: ['extras', 'baggage', 'extras'] },
    { key: 'N1', name: 'Card declined', path: 'negative', screens: ['pay', 'declined', 'pay'] },
    { key: 'N2', name: 'No connection', path: 'negative', screens: ['results', 'offline'] },
    { key: 'N3', name: 'Session expired', path: 'negative', screens: ['passengers', 'expired', 'search'] },
    { key: 'O', name: 'Manage a booking', screens: ['bookings', 'booking', 'cancel', 'cancelled'] },
  ];
  const links: LinkMap = {
    search: [link('results', 'Search flights'), link('saved', 'Use a saved profile', 40)],
    results: [
      link('detail', 'Pick a flight'),
      link('calendar', 'Change the dates', 40),
      link('search', 'New search', 80),
    ],
    detail: [link('seats', 'Choose seats')],
    seats: [link('extras', 'Continue')],
    extras: [link('passengers', 'Passengers'), link('baggage', 'Add baggage', 40)],
    passengers: [link('pay', 'Pay now')],
    pay: [link('confirmation', 'Confirm and pay'), link('declined', 'Card declined', 40)],
    confirmation: [link('bookings', 'My bookings')],
    bookings: [link('booking', 'Open a booking')],
    booking: [link('cancel', 'Cancel the booking')],
    cancel: [link('cancelled', 'Yes, cancel')],
  };

  it('is drawn as two features, the booking one with every screen once', () => {
    const d = buildDiagram(input(flows, links), {
      level: 'page',
      show: { states: true, loops: true, errors: true, other: true },
    });
    const booking = d.nodes.filter((n) => n.field === d.fields[0]?.key);

    expect(d.fields).toHaveLength(2);
    expect(new Set(booking.map((n) => n.id)).size).toBe(booking.length);
    expect(d.screens).toBeGreaterThanOrEqual(15);
    expect(d.screens).toBeLessThanOrEqual(25);
  });

  it('is readable on the page, on its own feature and with everything shown', () => {
    const result = checkFlows(input(flows, links));

    expect(result.issues).toEqual([]);
    expect(result.warnings.filter((w) => w.severity === 'warning')).toEqual([]);
  });

  it('is readable at the quiet default of the page', () => {
    expect(checkDiagram(buildDiagram(input(flows, links), { level: 'page' }))).toEqual([]);
  });

  it('wraps the long main path', () => {
    const d = buildDiagram(input(flows, links), { level: 'feature', flowKey: 'H', show: { errors: true } });
    const main = ['search', 'results', 'detail', 'seats', 'extras', 'passengers', 'pay', 'confirmation'];

    expect(new Set(main.map((id) => node(d, id).y)).size).toBe(2);
  });
});

describe('routing', () => {
  const a = { x: 0, y: 0, w: 100, h: 40 };
  const b = { x: 300, y: 0, w: 100, h: 40 };

  it('goes straight when nothing is in the way', () => {
    const r = routeOrtho({
      from: portOn(a, 'r'),
      to: portOn(b, 'l'),
      obstacles: [
        { id: 'a', r: a },
        { id: 'b', r: b },
      ],
      ends: ['a', 'b'],
    });

    expect(r?.pts).toHaveLength(2);
  });

  it('goes round a card in the way, at right angles', () => {
    const wall = { x: 150, y: -40, w: 100, h: 120 };
    const r = routeOrtho({
      from: portOn(a, 'r'),
      to: portOn(b, 'l'),
      obstacles: [
        { id: 'a', r: a },
        { id: 'b', r: b },
        { id: 'w', r: wall },
      ],
      ends: ['a', 'b'],
    });

    expect(r).not.toBeNull();
    r?.pts.slice(1).forEach((p, i) => {
      const q = r.pts[i]!;

      expect(Math.abs(p.x - q.x) < 0.5 || Math.abs(p.y - q.y) < 0.5).toBe(true);
    });
  });

  it('draws the arrowhead as a fixed open chevron and rounds the corners', () => {
    const [armA, tip, armB] = chevron([
      { x: 0, y: 0 },
      { x: 50, y: 0 },
    ]);

    expect(tip).toEqual({ x: 50, y: 0 });
    expect(Math.abs(armA.y - tip.y)).toBeCloseTo(4.5);
    expect(Math.abs(armB.y - tip.y)).toBeCloseTo(4.5);
    expect(Math.abs(armA.x - tip.x)).toBeCloseTo(7);
    expect(
      roundedPath([
        { x: 0, y: 0 },
        { x: 50, y: 0 },
        { x: 50, y: 50 },
      ]),
    ).toContain('Q');
  });
});
