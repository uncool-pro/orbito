import { describe, expect, it } from 'vitest';

import {
  approvalTag,
  changeOfScreen,
  computeLayout,
  BUILT_IN_VIEWPORTS,
  findChange,
  flowsForView,
  isChangeStatusId,
  linksForView,
  openChanges,
  placesFor,
  replacedScreenIds,
  screenHistory,
  screenInView,
} from '../src';
import type { Flow, FlowVersion, Hotspot, LinkMap, Page, Screen } from '../src';

/**
 * A project shaped like the real ones: one change is a version with the same key on every flow it touches (also across
 * pages), the same replacement screen is listed in several flows because the approved screen is shared, a screen is
 * inserted `after` another, and merged versions stay as records with no screens.
 */
const version = (key: string, name: string, screens: FlowVersion['screens'], state: FlowVersion['state'] = 'open') => ({
  key,
  name,
  state,
  date: '2026-11-02',
  screens,
});
const audit = (screens: FlowVersion['screens']) => version('hifi', 'After the hi-fi audits', screens);
const flow = (key: string, screens: string[], versions: FlowVersion[] = []): Flow => ({
  key,
  name: `Flow ${key}`,
  screens,
  versions,
});
const pages: Page[] = [
  {
    key: 'shop',
    name: 'Shop',
    flows: [
      flow(
        'S1',
        ['list', 'detail', 'cart'],
        [
          audit([{ id: 'detail-v3', replaces: 'detail', findings: [1, 2], note: 'The price sits under the name.' }]),
          version('copy', 'Shorter labels', [{ id: 'detail-v4', replaces: 'detail' }]),
          version('2026-09', 'Old round', [], 'merged'),
        ],
      ),
      flow(
        'S2',
        ['search', 'detail', 'cart'],
        [
          audit([
            { id: 'detail-v3', replaces: 'detail', findings: [2, 3] },
            { id: 'coupon', after: 'detail' },
          ]),
          version('2026-09', 'Old round', [], 'merged'),
        ],
      ),
    ],
  },
  {
    key: 'account',
    name: 'Account',
    flows: [
      flow(
        'A1',
        ['profile', 'settings'],
        [
          audit([{ id: 'profile-v3', replaces: 'profile' }]),
          // another change that happens to share the key `hifi` but has its own name
          version('hifi', 'Hi-fi for the sitter flow', [{ id: 'settings-v3', replaces: 'settings' }]),
        ],
      ),
    ],
  },
];
const ids = [
  'list',
  'detail',
  'cart',
  'search',
  'coupon',
  'profile',
  'settings',
  'detail-v3',
  'detail-v4',
  'profile-v3',
  'settings-v3',
];
const screen = (id: string): Screen => ({ id, title: id, viewport: 'mobile', file: `${id}.tsx`, component: null });

describe('openChanges', () => {
  it('reads versions with the same key and name as one change, each screen once', () => {
    const changes = openChanges(pages);
    const hifi = changes.find((c) => c.name === 'After the hi-fi audits')!;

    expect(hifi.declared.map((d) => `${d.page}/${d.flow}`)).toEqual(['shop/S1', 'shop/S2', 'account/A1']);
    expect(hifi.screens.map((s) => s.id)).toEqual(['detail-v3', 'coupon', 'profile-v3']);
    // the findings of the two listings of detail-v3 come together, and its note is kept
    expect(hifi.screens[0]).toMatchObject({ findings: [1, 2, 3], note: 'The price sits under the name.' });
    expect(hifi.screens[1]).toMatchObject({ after: 'detail', findings: [] });
  });

  it('keeps changes that share a key but not a name apart, with a key of their own each', () => {
    const changes = openChanges(pages);
    const ids = changes.map((c) => c.id);

    expect(ids).toEqual(['change:hifi/after-the-hi-fi-audits', 'change:copy', 'change:hifi/hi-fi-for-the-sitter-flow']);
    expect(new Set(ids).size).toBe(ids.length);
    // every key is one the status endpoint accepts
    ids.forEach((id) => expect(id).toMatch(/^[\w.:/-]+$/));
  });

  it('draws nothing for versions with no screens, merged or not', () => {
    expect(openChanges(pages).map((c) => c.key)).not.toContain('2026-09');
    expect(openChanges([{ key: 'p', name: 'P', flows: [flow('F', ['a'], [version('x', 'X', [])])] }])).toEqual([]);
    expect(
      openChanges([{ key: 'p', name: 'P', flows: [flow('F', ['a'], [version('x', 'X', [{ id: 'b' }], 'merged')])] }]),
    ).toEqual([]);
  });

  it('finds a change by its status key and knows status keys of changes', () => {
    expect(findChange(pages, 'change:copy')?.name).toBe('Shorter labels');
    expect(findChange(pages, 'change:nothing')).toBeUndefined();
    expect(isChangeStatusId('change:copy')).toBe(true);
    expect(isChangeStatusId('flow:shop/S1')).toBe(false);
    expect(isChangeStatusId('change:')).toBe(false);
  });
});

describe('flowsForView (a changed screen takes the place of the one it replaces)', () => {
  const lists = (view: 'approved' | 'latest', choices = {}) =>
    flowsForView([...pages[0]!.flows, ...pages[1]!.flows], view, pages, choices).map((f) => f.screens);

  it('Approved shows the approved screens only, with no lanes of versions', () => {
    const flows = flowsForView(pages[0]!.flows, 'approved', pages);

    expect(flows.map((f) => f.screens)).toEqual([
      ['list', 'detail', 'cart'],
      ['search', 'detail', 'cart'],
    ]);
    expect(flows.every((f) => f.versions === undefined)).toBe(true);
  });

  it('Latest draws the newest version where the approved screen stands, in every flow that lists it', () => {
    const [s1, s2, a1] = flowsForView([...pages[0]!.flows, ...pages[1]!.flows], 'latest', pages);

    expect(s1!.screens).toEqual(['list', 'detail-v3', 'cart']);
    // the new screen joins the flow that declares it, after the screen it says it comes after
    expect(s2!.screens).toEqual(['search', 'detail-v3', 'coupon', 'cart']);
    expect(a1!.screens).toEqual(['profile-v3', 'settings-v3']);
    expect([s1, s2, a1].every((f) => f!.versions === undefined)).toBe(true);
  });

  it('shows the version a person chose on a card, and the approved one for the approved choice', () => {
    expect(lists('latest', { detail: 'detail-v4' })[0]).toEqual(['list', 'detail-v4', 'cart']);
    expect(lists('latest', { detail: 'detail' })[0]).toEqual(['list', 'detail', 'cart']);
    // a choice that names nothing the screen has counts as no choice
    expect(lists('latest', { detail: 'ghost' })[0]).toEqual(['list', 'detail-v3', 'cart']);
    // the choice belongs to the screen, so the other flow that lists it follows
    expect(lists('latest', { detail: 'detail-v4' })[1]).toEqual(['search', 'detail-v4', 'coupon', 'cart']);
  });

  it('puts a new screen with no place after the last screen of its flow, and keeps the order of several', () => {
    const flows = flowsForView(
      [flow('F', ['a', 'b'], [version('v', 'V', [{ id: 'x' }, { id: 'y', after: 'a' }, { id: 'z', after: 'a' }])])],
      'latest',
      [
        {
          key: 'p',
          name: 'P',
          flows: [
            flow('F', ['a', 'b'], [version('v', 'V', [{ id: 'x' }, { id: 'y', after: 'a' }, { id: 'z', after: 'a' }])]),
          ],
        },
      ],
    );

    expect(flows[0]!.screens).toEqual(['a', 'y', 'z', 'b', 'x']);
  });

  it('draws nothing for closed versions and records', () => {
    const merged = version('m', 'M', [{ id: 'detail-v9', replaces: 'detail' }], 'merged');
    const p: Page[] = [{ key: 'p', name: 'P', flows: [flow('F', ['list', 'detail'], [merged])] }];

    expect(flowsForView(p[0]!.flows, 'latest', p)[0]!.screens).toEqual(['list', 'detail']);
  });

  it('is the layout of one lane per flow in both views, never a lane of a version', () => {
    const screens = new Map(ids.map((id) => [id, screen(id)]));
    const run = (view: 'approved' | 'latest') =>
      computeLayout({
        flows: flowsForView(pages[0]!.flows, view, pages),
        screens,
        viewports: BUILT_IN_VIEWPORTS,
        links: {},
      });

    expect(run('approved').lanes.map((l) => l.key)).toEqual(['S1', 'S2']);
    expect(run('latest').lanes.map((l) => l.key)).toEqual(['S1', 'S2']);
    // the changed screen has the card of the screen it replaces
    const at = (view: 'approved' | 'latest', id: string) => run(view).cards.find((c) => c.screenId === id)!;

    expect(at('latest', 'detail-v3').x).toBe(at('approved', 'detail').x);
    expect(at('latest', 'detail-v3').y).toBe(at('approved', 'detail').y);
  });
});

describe('linksForView (links keep working in the place of a changed screen)', () => {
  const spot = (to: string | null): Hotspot => ({
    to,
    label: '',
    trigger: 'tap',
    x: 0,
    y: 0,
    w: 1,
    h: 1,
    belowFold: false,
  });
  const links: LinkMap = { list: [spot('detail')], 'detail-v3': [spot('cart'), spot(null)], detail: [spot('cart')] };

  it("leaves the links alone when nothing is drawn in another screen's place", () => {
    expect(linksForView(links, placesFor(pages, 'approved'))).toBe(links);
    expect(linksForView(links, placesFor([], 'latest'))).toBe(links);
  });

  it('leads a link to the screen drawn in the place of its target, and back links stay back links', () => {
    const out = linksForView(links, placesFor(pages, 'latest'));

    expect(out.list![0]!.to).toBe('detail-v3');
    expect(out['detail-v3']!.map((h) => h.to)).toEqual(['cart', null]);
    expect(linksForView(links, placesFor(pages, 'latest', { detail: 'detail' })).list![0]!.to).toBe('detail');
  });

  it('draws arrows on the board from and to the changed screen', () => {
    const screens = new Map(ids.map((id) => [id, screen(id)]));
    const flows = flowsForView(pages[0]!.flows.slice(0, 1), 'latest', pages);
    const l = computeLayout({
      flows,
      screens,
      viewports: BUILT_IN_VIEWPORTS,
      links: linksForView(links, placesFor(pages, 'latest')),
    });

    expect(l.edges.map((e) => [e.from, e.to])).toEqual([
      ['list', 'detail-v3'],
      ['detail-v3', 'cart'],
    ]);
  });
});

describe('changeOfScreen', () => {
  it('finds the change a version or a new screen belongs to, and nothing for an approved screen', () => {
    expect(changeOfScreen(pages, 'detail-v3')?.change.name).toBe('After the hi-fi audits');
    expect(changeOfScreen(pages, 'coupon')?.screen).toMatchObject({ after: 'detail' });
    expect(changeOfScreen(pages, 'detail')).toBeUndefined();
  });
});

describe('screenHistory.versionsOf', () => {
  it('lists the approved version, then one version per change that replaces the screen', () => {
    const v = screenHistory.versionsOf(pages, 'detail');

    expect(v.map((x) => [x.letter, x.screen])).toEqual([
      ['A', 'detail'],
      ['B', 'detail-v3'],
      ['C', 'detail-v4'],
    ]);
    expect(v[1]?.change?.name).toBe('After the hi-fi audits');
  });

  it('counts a screen listed in two flows of one change once, and a screen no change replaces as one version', () => {
    expect(screenHistory.versionsOf(pages, 'profile').map((x) => x.letter)).toEqual(['A', 'B']);
    expect(screenHistory.versionsOf(pages, 'cart')).toEqual([{ letter: 'A', screen: 'cart' }]);
    expect(replacedScreenIds(pages).sort()).toEqual(['detail', 'profile', 'settings']);
  });
});

describe('screenHistory.onApproval', () => {
  it('moves each replacement under the approved id, adds new screens where they go, and stores nothing', () => {
    const plan = screenHistory.onApproval(findChange(pages, 'change:hifi/after-the-hi-fi-audits')!);

    expect(plan.moves).toEqual([
      { from: 'detail-v3', into: 'detail' },
      { from: 'profile-v3', into: 'profile' },
    ]);
    expect(plan.added).toEqual([{ id: 'coupon', after: 'detail' }]);
    expect(plan.declared).toHaveLength(3);
    expect(plan.replaced).toBe('git-only');
    expect(plan.tag).toBe('approve/hifi');
    expect(approvalTag({ key: 'after the audit' })).toBe('approve/after-the-audit');
  });
});

describe('screenInView (the prototype follows the view)', () => {
  it('Approved leads where the link says', () => {
    expect(screenInView(pages, 'approved', 'detail')).toBe('detail');
    expect(screenInView(pages, 'approved', 'cart', 'detail')).toBe('cart');
  });

  it('Latest leads a link to a replaced screen to the first change that replaces it', () => {
    expect(screenInView(pages, 'latest', 'detail')).toBe('detail-v3');
    expect(screenInView(pages, 'latest', 'list')).toBe('list');
  });

  it('Latest follows the version a person chose on the card', () => {
    expect(screenInView(pages, 'latest', 'detail', undefined, { detail: 'detail-v4' })).toBe('detail-v4');
    expect(screenInView(pages, 'latest', 'detail', undefined, { detail: 'detail' })).toBe('detail');
    expect(screenInView(pages, 'approved', 'detail', undefined, { detail: 'detail-v4' })).toBe('detail');
  });

  it('Latest puts a new screen between two screens that follow each other in a flow', () => {
    // coupon comes after detail; in S2 cart follows detail, so the link detail → cart goes through it
    expect(screenInView(pages, 'latest', 'cart', 'detail')).toBe('coupon');
    // also from the screen that replaces detail
    expect(screenInView(pages, 'latest', 'cart', 'detail-v3')).toBe('coupon');
    // not from a screen it does not follow, and not from the new screen itself
    expect(screenInView(pages, 'latest', 'cart', 'list')).toBe('cart');
    expect(screenInView(pages, 'latest', 'cart', 'coupon')).toBe('cart');
  });
});
