import { describe, expect, it } from 'vitest';

import { BUILT_IN_VIEWPORTS, changes, isChangeStatusId, layoutBoard, loadProject, screenStatusId } from '../src';
import type { Flow, FlowVersion, Hotspot, LinkMap, Page, Screen, StatusFile } from '../src';

/**
 * A project shaped like the real ones: one change is a version with the same key on every flow it touches (also across
 * pages), the same replacement screen is listed in several flows because the approved screen is shared, a screen is
 * inserted `after` another, and merged versions stay as records with no screens. Every test asks through `changes()`,
 * the one interface the board, the prototype, the review and the approval skill use.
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
const page = (key: string, flows: Flow[]): Page => ({ key, name: key.toUpperCase(), flows });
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
const all = changes(pages);
const byName = (name: string, of = all) => of.list.find((c) => c.name === name)!;
const hifi = byName('After the hi-fi audits');

describe('the changes waiting for approval', () => {
  it('reads versions with the same key and name as one change, each screen once', () => {
    expect(hifi.declared.map((d) => `${d.page}/${d.flow}`)).toEqual(['shop/S1', 'shop/S2', 'account/A1']);
    expect(hifi.screens.map((s) => s.id)).toEqual(['detail-v3', 'coupon', 'profile-v3']);
    // the findings of the two listings of detail-v3 come together, and its note is kept
    expect(hifi.screens[0]).toMatchObject({ findings: [1, 2, 3], note: 'The price sits under the name.' });
    expect(hifi.screens[1]).toMatchObject({ after: 'detail', findings: [] });
  });

  it('draws nothing for versions with no screens, merged or not', () => {
    expect(all.list.map((c) => c.key)).not.toContain('2026-09');
    expect(changes([page('p', [flow('F', ['a'], [version('x', 'X', [])])])]).list).toEqual([]);
    expect(changes([page('p', [flow('F', ['a'], [version('x', 'X', [{ id: 'b' }], 'merged')])])]).list).toEqual([]);
  });

  it('knows the changes a page or one feature shows, a change declared elsewhere included', () => {
    const names = (list: { name: string }[]) => list.map((c) => c.name);
    // a page that only shows the replaced screen still lists the change; another change touches only one feature
    const other = page('other', [flow('O1', ['detail']), flow('O2', ['cart'])]);
    const withOther = changes([...pages, other]);

    expect(names(all.on('shop'))).toEqual(['After the hi-fi audits', 'Shorter labels']);
    expect(names(all.on('account'))).toEqual(['After the hi-fi audits', 'Hi-fi for the sitter flow']);
    expect(names(withOther.on('other'))).toEqual(['After the hi-fi audits', 'Shorter labels']);
    expect(names(withOther.on('other', 'O2'))).toEqual([]);
    expect(names(all.on('account', 'A1'))).toEqual(['After the hi-fi audits', 'Hi-fi for the sitter flow']);
    expect(all.on('nowhere')).toEqual([]);
  });

  it('knows the page a screen of a change is seen on, this page first, a new screen where it is declared', () => {
    const withOther = changes([...pages, page('other', [flow('O1', ['detail'])])]);
    const change = byName('After the hi-fi audits', withOther);

    expect(withOther.pageOf(change, 'detail-v3')).toBe('shop');
    expect(withOther.pageOf(change, 'detail-v3', 'other')).toBe('other');
    expect(withOther.pageOf(change, 'profile-v3', 'shop')).toBe('account');
    // a new screen is in no flow: the page that declares its change
    expect(withOther.pageOf(change, 'coupon')).toBe('shop');
    expect(withOther.pageOf(change, 'coupon', 'account')).toBe('account');
    expect(withOther.pageOf(change, 'nothing')).toBeUndefined();
  });

  it('finds a change by its status key and knows status keys of changes', () => {
    expect(all.find('change:copy')?.name).toBe('Shorter labels');
    expect(all.find('change:nothing')).toBeUndefined();
    expect(isChangeStatusId('change:copy')).toBe(true);
    expect(isChangeStatusId('flow:shop/S1')).toBe(false);
    expect(isChangeStatusId('change:')).toBe(false);
  });

  it('knows the change a screen belongs to, and every change that touches a screen', () => {
    expect(all.of('detail-v3')?.change.name).toBe('After the hi-fi audits');
    expect(all.of('coupon')?.screen).toMatchObject({ after: 'detail' });
    expect(all.of('detail')).toBeUndefined();
    expect(all.touching('detail').map((e) => [e.change.name, e.screen.id])).toEqual([
      ['After the hi-fi audits', 'detail-v3'],
      ['Shorter labels', 'detail-v4'],
    ]);
    expect(all.touching('detail-v4').map((e) => e.change.name)).toEqual(['Shorter labels']);
    expect(all.touching('cart')).toEqual([]);
  });
});

describe('the decision key of a change (`change:<key>` in .orbito/status.json)', () => {
  const one = (key: string, name: string, flowKey = 'F') =>
    flow(flowKey, ['a'], [version(key, name, [{ id: `${flowKey}-${key}-${name}`, replaces: 'a' }])]);
  const idsOf = (...flows: Flow[]) => changes([page('p', flows)]).list.map((c) => c.id);

  it('is the version key as it is, so decisions saved under change:<key> keep working', () => {
    expect(all.find('change:copy')?.name).toBe('Shorter labels');
    expect(idsOf(one('ux-audit', 'After UX audit'))).toEqual(['change:ux-audit']);
    expect(idsOf(one('v2.1_final', 'X'))).toEqual(['change:v2.1_final']);
  });

  it('is unique and stays apart for keys that read alike: "a b" and "a-b"', () => {
    const [spaced, dashed] = idsOf(one('a b', 'X', 'F'), one('a-b', 'Y', 'G'));

    expect(dashed).toBe('change:a-b');
    expect(spaced).toMatch(/^change:a-b\.[0-9a-f]{8}$/);
    expect(spaced).not.toBe(dashed);
  });

  it('keeps changes that share a key apart, by a part made of the name, also for names that read alike', () => {
    const shared = idsOf(one('v2', 'Café', 'F'), one('v2', 'Cafe', 'G'));

    expect(shared).toHaveLength(2);
    expect(new Set(shared).size).toBe(2);
    shared.forEach((id) => expect(id).toMatch(/^change:v2\/cafe\.[0-9a-f]{8}$/));
    // and the project is told, with the keys the decisions are kept under
    const { problems } = changes([page('p', [one('v2', 'Café', 'F'), one('v2', 'Cafe', 'G')])]);

    expect(problems).toHaveLength(1);
    expect(problems[0]!.message).toContain('share the key "v2"');
    expect(
      loadProject(
        { title: 'T' },
        {},
        { 'flows/p.flow.ts': { default: page('p', [one('v2', 'A', 'F'), one('v2', 'B', 'G')]) } },
      ).problems.some((p) => p.message.includes('share the key')),
    ).toBe(true);
  });

  it('depends only on the key and the name: never on the order of the changes or on a change added before it', () => {
    const plain = idsOf(one('hifi', 'Тёмная тема', 'F'), one('hifi', 'Dark mode', 'G'));
    const reversed = idsOf(one('hifi', 'Dark mode', 'G'), one('hifi', 'Тёмная тема', 'F'));
    const withMore = idsOf(
      one('first', 'Another', 'E'),
      one('hifi', 'Тёмная тема', 'F'),
      one('hifi', 'Dark mode', 'G'),
    );

    expect(new Set(reversed)).toEqual(new Set(plain));
    expect(withMore.slice(1)).toEqual(plain);
    // a name with no Latin letters gets a fingerprint, never a number that counts the changes
    expect(plain[0]).toMatch(/^change:hifi\/[0-9a-f]{8}$/);
  });

  it('is a key the status endpoint accepts, also for long keys and names', () => {
    const long = 'x'.repeat(150);

    idsOf(one(long, long, 'F'), one(long, `${long}!`, 'G'), one('a b', 'Z', 'H')).forEach((id) => {
      expect(id).toMatch(/^[\w.:/-]+$/);
      expect(id.length).toBeLessThanOrEqual(200);
    });
    all.list.forEach((c) => expect(c.id).toMatch(/^[\w.:/-]+$/));
  });

  it('a decision saved before the change was dated belongs to an earlier change with the same key', () => {
    const change = changes([page('p', [one('ux', 'Redo')])]).list[0]!;
    const at = (updatedAt: string, status: 'approved' | 'changes' = 'approved'): StatusFile => ({
      'change:ux': { status, updatedAt },
    });

    expect(change.date).toBe('2026-11-02');
    expect(changes([]).decisionOf({}, change)).toBe('review');
    expect(all.decisionOf(at('2026-11-03'), change)).toBe('approved');
    expect(all.decisionOf(at('2026-11-02', 'changes'), change)).toBe('changes');
    // the approval of the earlier change that used the key, left in the file after it was merged
    expect(all.decisionOf(at('2026-10-01'), change)).toBe('review');
    // a status a feature may have is not a decision on a change
    expect(all.decisionOf({ 'change:ux': { status: 'wip' } }, change)).toBe('review');
  });
});

describe('what a view shows: the flows (a changed screen takes the place of the one it replaces)', () => {
  const lists = (view: 'approved' | 'latest', choices = {}) =>
    all
      .view(view, choices)
      .flows([...pages[0]!.flows, ...pages[1]!.flows])
      .map((f) => f.screens);

  it('Approved shows the approved screens only, with no lanes of versions', () => {
    const flows = all.view('approved').flows(pages[0]!.flows);

    expect(flows.map((f) => f.screens)).toEqual([
      ['list', 'detail', 'cart'],
      ['search', 'detail', 'cart'],
    ]);
    expect(flows.every((f) => f.versions === undefined)).toBe(true);
  });

  it('Latest draws the newest version where the approved screen stands, in every flow that lists it', () => {
    const [s1, s2, a1] = all.view('latest').flows([...pages[0]!.flows, ...pages[1]!.flows]);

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
    const f = flow(
      'F',
      ['a', 'b'],
      [version('v', 'V', [{ id: 'x' }, { id: 'y', after: 'a' }, { id: 'z', after: 'a' }])],
    );

    expect(
      changes([page('p', [f])])
        .view('latest')
        .flows([f])[0]!.screens,
    ).toEqual(['a', 'y', 'z', 'b', 'x']);
  });

  it('draws nothing for closed versions and records', () => {
    const merged = version('m', 'M', [{ id: 'detail-v9', replaces: 'detail' }], 'merged');
    const p = [page('p', [flow('F', ['list', 'detail'], [merged])])];

    expect(changes(p).view('latest').flows(p[0]!.flows)[0]!.screens).toEqual(['list', 'detail']);
  });

  it('is the board of the same features in both views, a changed screen in the place of the one it replaces', () => {
    const screens = new Map(ids.map((id) => [id, screen(id)]));
    const run = (view: 'approved' | 'latest') => {
      const shop = { ...pages[0]!, flows: all.view(view).flows(pages[0]!.flows) };

      return layoutBoard({ pages, page: shop, screens, viewports: BUILT_IN_VIEWPORTS, links: {} });
    };

    // a field per feature, the same in both views, never a field of a version
    expect(run('approved').fields.map((f) => f.flows)).toEqual([['S1'], ['S2']]);
    expect(run('latest').fields.map((f) => f.flows)).toEqual([['S1'], ['S2']]);
    // the screens both pass through are live in the first, and small cards in the second, in both views
    expect(run('latest').refs.map((r) => r.screen)).toEqual(['detail-v3', 'cart']);
    expect(run('approved').refs.map((r) => r.screen)).toEqual(['detail', 'cart']);
    // the changed screen has the card of the screen it replaces
    const at = (view: 'approved' | 'latest', id: string) => run(view).cards.find((c) => c.screenId === id)!;

    expect(at('latest', 'detail-v3').x).toBe(at('approved', 'detail').x);
    expect(at('latest', 'detail-v3').y).toBe(at('approved', 'detail').y);
  });

  it('keeps a state under its step, and a hint on its screen, when the step or the state is a changed screen', () => {
    const f: Flow = {
      ...flow(
        'F',
        ['a', 'b', 'e'],
        [
          version('v', 'V', [
            { id: 'b2', replaces: 'b' },
            { id: 'e2', replaces: 'e' },
          ]),
        ],
      ),
      states: [{ screen: 'e', of: 'b', kind: 'empty' }],
      layout: { place: { e: { row: 2 } } },
    };
    const shown = changes([page('p', [f])])
      .view('latest')
      .flows([f])[0]!;

    expect(shown.screens).toEqual(['a', 'b2', 'e2']);
    expect(shown.states).toEqual([{ screen: 'e2', of: 'b2', kind: 'empty' }]);
    expect(shown.layout?.place).toEqual({ e2: { row: 2 } });
    // and on the board the changed state still hangs under the changed step
    const p = page('p', [shown]);
    const l = layoutBoard({
      pages: [p],
      page: p,
      screens: new Map(['a', 'b2', 'e2'].map((id) => [id, screen(id)])),
      viewports: BUILT_IN_VIEWPORTS,
      links: {},
    });

    expect(l.cards.find((c) => c.screenId === 'e2')?.kind).toBe('state');
  });
});

describe('what a view shows: the links (they keep working in the place of a changed screen)', () => {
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
    expect(all.view('approved').links(links)).toBe(links);
    expect(changes([]).view('latest').links(links)).toBe(links);
  });

  it('leads a link to the screen drawn in the place of its target, and back links stay back links', () => {
    const out = all.view('latest').links(links);

    expect(out.list![0]!.to).toBe('detail-v3');
    expect(out['detail-v3']!.map((h) => h.to)).toEqual(['cart', null]);
    expect(all.view('latest', { detail: 'detail' }).links(links).list![0]!.to).toBe('detail');
  });

  it('leads a link to a replacement back to the approved screen when Approved is picked on its card', () => {
    // A is replaced by X; the new screen N of the same change links to X. With Approved picked on A's card, N is still
    // drawn (it is new) and its arrow must end on the card that is there: A, not X
    const f = flow('F', ['A', 'B'], [version('v', 'V', [{ id: 'X', replaces: 'A' }, { id: 'N' }])]);
    const view = changes([page('p', [f])]).view('latest', { A: 'A' });
    const out = view.links({ N: [spot('X')], A: [spot('B')] });

    expect(view.flows([f])[0]!.screens).toEqual(['A', 'B', 'N']);
    expect(out.N![0]!.to).toBe('A');
  });

  it('draws arrows on the board from and to the changed screen', () => {
    const screens = new Map(ids.map((id) => [id, screen(id)]));
    const view = all.view('latest');
    const shop = { ...pages[0]!, flows: view.flows(pages[0]!.flows.slice(0, 1)) };
    const l = layoutBoard({ pages, page: shop, screens, viewports: BUILT_IN_VIEWPORTS, links: view.links(links) });

    expect(l.edges.map((e) => [e.from, e.to])).toEqual([
      ['list', 'detail-v3'],
      ['detail-v3', 'cart'],
    ]);
  });
});

describe('the versions of a screen', () => {
  it('lists the approved version, then one version per change that replaces the screen', () => {
    const v = all.versionsOf('detail');

    expect(v.map((x) => [x.letter, x.screen])).toEqual([
      ['A', 'detail'],
      ['B', 'detail-v3'],
      ['C', 'detail-v4'],
    ]);
    expect(v[1]?.change?.name).toBe('After the hi-fi audits');
  });

  it('counts a screen listed in two flows of one change once, and a screen no change replaces as one version', () => {
    expect(all.versionsOf('profile').map((x) => x.letter)).toEqual(['A', 'B']);
    expect(all.versionsOf('cart')).toEqual([{ letter: 'A', screen: 'cart' }]);
    const view = all.view('latest');

    expect(['detail', 'profile', 'settings', 'cart'].map(view.placeOf)).toEqual([
      'detail',
      'profile',
      'settings',
      undefined,
    ]);
    expect(view.placeOf('detail-v4')).toBe('detail');
  });
});

describe('a change that names a screen whose file is missing', () => {
  const f = flow(
    'F',
    ['list', 'detail', 'done'],
    [
      version('v', 'V', [
        { id: 'detail-gone', replaces: 'detail' },
        { id: 'new-gone', after: 'list' },
        { id: 'done-v2', replaces: 'done' },
      ]),
    ],
  );
  const there = new Set(['list', 'detail', 'done', 'done-v2']);
  const c = changes([page('p', [f])], { exists: (id) => there.has(id) });

  it('keeps the approved screen in its place in Latest, and draws nothing for a missing new screen', () => {
    expect(c.view('latest').flows([f])[0]!.screens).toEqual(['list', 'detail', 'done-v2']);
    expect(c.versionsOf('detail')).toEqual([{ letter: 'A', screen: 'detail' }]);
    expect(c.view('latest').placeOf('detail')).toBeUndefined();
    expect(c.view('latest').screenFor('detail')).toBe('detail');
    expect(c.view('latest').screenFor('detail', 'list')).toBe('detail');
  });

  it('still lists the screens in the change, marked missing, and the approval plan stops on them', () => {
    expect(c.list[0]!.screens.map((s) => [s.id, !!s.missing])).toEqual([
      ['detail-gone', true],
      ['new-gone', true],
      ['done-v2', false],
    ]);
    const plan = c.onApproval(c.list[0]!);

    expect(plan.moves).toEqual([{ from: 'done-v2', into: 'done' }]);
    expect(plan.added).toEqual([]);
    expect(plan.missing).toEqual(['detail-gone', 'new-gone']);
  });
});

describe('what approving a change does', () => {
  it('moves each replacement under the approved id, adds new screens where they go, and stores nothing', () => {
    const plan = all.onApproval(hifi);

    expect(plan.moves).toEqual([
      { from: 'detail-v3', into: 'detail' },
      { from: 'profile-v3', into: 'profile' },
    ]);
    expect(plan.added).toEqual([{ id: 'coupon', after: 'detail' }]);
    expect(plan.missing).toEqual([]);
    expect(plan.declared).toHaveLength(3);
    expect(plan.replaced).toBe('git-only');
    // the tag is the change's key: one tag per change, also for two changes that share a version key
    expect(plan.tag).toBe(`approve/${hifi.id.slice('change:'.length)}`);
    expect(all.onApproval(all.find('change:copy')!).tag).toBe('approve/copy');
    expect(all.onApproval(byName('Hi-fi for the sitter flow')).tag).not.toBe(plan.tag);
  });
});

describe('the screen the prototype shows (it follows the view)', () => {
  it('Approved leads where the link says', () => {
    expect(all.view('approved').screenFor('detail')).toBe('detail');
    expect(all.view('approved').screenFor('cart', 'detail')).toBe('cart');
  });

  it('Latest leads a link to a replaced screen to the first change that replaces it', () => {
    expect(all.view('latest').screenFor('detail')).toBe('detail-v3');
    expect(all.view('latest').screenFor('list')).toBe('list');
  });

  it('Latest follows the version a person chose on the card', () => {
    expect(all.view('latest', { detail: 'detail-v4' }).screenFor('detail')).toBe('detail-v4');
    expect(all.view('latest', { detail: 'detail' }).screenFor('detail')).toBe('detail');
    expect(all.view('approved', { detail: 'detail-v4' }).screenFor('detail')).toBe('detail');
  });

  it('Latest puts a new screen between two screens that follow each other in a flow that declares it', () => {
    const latest = all.view('latest');

    // coupon comes after detail; in S2 cart follows detail, so the link detail → cart goes through it
    expect(latest.screenFor('cart', 'detail')).toBe('coupon');
    // also from the screen that replaces detail
    expect(latest.screenFor('cart', 'detail-v3')).toBe('coupon');
    // not from a screen it does not follow, and not from the new screen itself
    expect(latest.screenFor('cart', 'list')).toBe('cart');
    expect(latest.screenFor('cart', 'coupon')).toBe('cart');
  });

  it('only in a flow that declares the change: the board draws other flows without the new screen', () => {
    // N comes after A in F1 (A, B); F2 (A, C) does not declare the change, so A → C stays A → C, as the board draws it
    const p = [
      page('p', [flow('F1', ['A', 'B'], [version('v', 'V', [{ id: 'N', after: 'A' }])]), flow('F2', ['A', 'C'])]),
    ];
    const latest = changes(p).view('latest');

    expect(latest.flows(p[0]!.flows).map((f) => f.screens)).toEqual([
      ['A', 'N', 'B'],
      ['A', 'C'],
    ]);
    expect(latest.screenFor('C', 'A')).toBe('C');
    expect(latest.screenFor('B', 'A')).toBe('N');
  });
});

describe('a review in stages: the edges', () => {
  it('keeps the UX version in front while the UI one is named but not made, and approves what is there', () => {
    const p: Page[] = [
      page('shop', [
        flow(
          'S1',
          ['cart', 'pay'],
          [
            version('pay', 'Pay faster', [
              { id: 'cart-ux', replaces: 'cart', stage: 'ux' },
              { id: 'cart-ui', replaces: 'cart', stage: 'ui' },
              { id: 'wallet-ux', after: 'cart', stage: 'ux' },
              { id: 'wallet-ui', follows: 'wallet-ux', stage: 'ui' },
            ]),
          ],
        ),
      ]),
    ];
    const c = changes(p, { exists: (id) => !id.endsWith('-ui') });
    const change = c.list[0]!;

    expect(change.screens.map((s) => [s.id, s.earlier?.map((e) => [e.id, e.missing])])).toEqual([
      ['cart-ux', [['cart-ui', true]]],
      ['wallet-ux', [['wallet-ui', true]]],
    ]);
    // drawn, at UX (a stage that is not made does not count), and brought in when approved
    expect(c.view('latest').flows(p[0]!.flows)[0]!.screens).toEqual(['cart-ux', 'wallet-ux', 'pay']);
    expect(c.progressOf({}, change, change.screens[1]!).stage).toBe('ux');
    expect(c.onApproval(change).retired).toEqual([]);
  });

  it('keeps the place of a replaced screen when its UI version follows the UX one', () => {
    const p: Page[] = [
      page('shop', [
        flow(
          'S1',
          ['cart', 'pay'],
          [
            version('pay', 'Pay faster', [
              { id: 'cart-ux', replaces: 'cart', stage: 'ux' },
              { id: 'cart-ui', follows: 'cart-ux', stage: 'ui' },
            ]),
          ],
        ),
      ]),
    ];
    const c = changes(p);
    const [only] = c.list[0]!.screens;

    expect([only!.id, only!.replaces]).toEqual(['cart-ui', 'cart']);
    expect(c.view('latest').flows(p[0]!.flows)[0]!.screens).toEqual(['cart-ui', 'pay']);
    expect(c.onApproval(c.list[0]!).retired).toEqual(['cart-ux']);
  });

  it('writes the screen part of its status key like a change key: plainly when it can, else with a fingerprint', () => {
    const p: Page[] = [
      page('shop', [
        flow('S1', ['koszyk ząb'], [version('pay', 'Pay', [{ id: 'koszyk-ux', replaces: 'koszyk ząb', stage: 'ux' }])]),
      ]),
    ];
    const c = changes(p);
    const id = screenStatusId(c.list[0]!, c.list[0]!.screens[0]!);

    expect(id).toMatch(/^change:pay@[\w.-]+$/);
    expect(id).not.toContain(' ');
  });

  it('says which board draws a screen of a change, an earlier stage standing for its screen', () => {
    const p: Page[] = [
      page('one', [flow('A', ['a1']), flow('B', ['b1'])]),
      page('two', [
        flow(
          'C',
          ['c1'],
          [
            version('k', 'K', [
              { id: 'c1-ux', replaces: 'c1', stage: 'ux' },
              { id: 'b1-ux', replaces: 'b1', stage: 'ux' },
            ]),
          ],
        ),
      ]),
    ];
    const c = changes(p);
    const change = c.list[0]!;

    expect(c.drawsOn(change, 'b1-ux', 'one')).toBe(true);
    expect(c.drawsOn(change, 'b1-ux', 'one', 'A')).toBe(false);
    expect(c.drawsOn(change, 'b1-ux', 'one', 'B')).toBe(true);
    expect(c.drawsOn(change, 'c1-ux', 'one')).toBe(false);
    expect(c.pageOf(change, 'c1-ux', 'one')).toBe('two');
  });
});

describe('a review in stages: the UX and the UI version of a screen side by side', () => {
  const staged: Page[] = [
    page('bank', [
      flow(
        'B1',
        ['accounts', 'transfer', 'done'],
        [
          version('multi', 'Many accounts', [
            { id: 'accounts-ux', replaces: 'accounts', stage: 'ux', note: 'One list per account.' },
            { id: 'accounts-ui', replaces: 'accounts', stage: 'ui' },
            { id: 'transfer-ux', replaces: 'transfer', stage: 'ux' },
            { id: 'picker-ux', after: 'accounts', stage: 'ux' },
            { id: 'picker-ui', follows: 'picker-ux', stage: 'ui' },
          ]),
        ],
      ),
    ]),
  ];
  const c = changes(staged);
  const change = c.list[0]!;

  it('folds the stages of one screen into one screen of the change, the latest in front', () => {
    expect(change.screens.map((s) => [s.id, s.stage, s.earlier?.map((e) => e.id)])).toEqual([
      ['accounts-ui', 'ui', ['accounts-ux']],
      ['transfer-ux', 'ux', undefined],
      ['picker-ui', 'ui', ['picker-ux']],
    ]);
    // the note of an earlier stage carries over; a new screen keeps where its first stage said it goes
    expect(change.screens[0]!.note).toBe('One list per account.');
    expect(change.screens[2]!.after).toBe('accounts');
  });

  it('gives a screen one version per stage, and Latest shows the latest stage', () => {
    expect(c.versionsOf('accounts').map((v) => [v.screen, v.stage])).toEqual([
      ['accounts', undefined],
      ['accounts-ux', 'ux'],
      ['accounts-ui', 'ui'],
    ]);
    const latest = c.view('latest');

    expect(latest.shownIn('accounts')).toBe('accounts-ui');
    expect(c.view('latest', { accounts: 'accounts-ux' }).shownIn('accounts')).toBe('accounts-ux');
    // the new screen is drawn once, in its latest stage, where its first stage said
    expect(latest.flows(staged[0]!.flows)[0]!.screens).toEqual(['accounts-ui', 'picker-ui', 'transfer-ux', 'done']);
    expect(c.of('accounts-ux')?.screen.id).toBe('accounts-ui');
  });

  it('moves a screen through the stages from the status file, never back behind what was built', () => {
    const s = (id: string) => change.screens.find((x) => x.id === id)!;
    const key = (id: string) => `${change.id}@${id}`;

    expect(c.progressOf({}, change, s('transfer-ux'))).toEqual({ stage: 'ux', approved: false });
    expect(c.progressOf({ [key('transfer')]: { stage: 'ui' } }, change, s('transfer-ux')).stage).toBe('ui');
    expect(c.progressOf({ [key('accounts')]: { stage: 'ux' } }, change, s('accounts-ui')).stage).toBe('ui');
    expect(c.progressOf({ [key('picker-ux')]: { status: 'approved' } }, change, s('picker-ui')).approved).toBe(true);
    // a decision saved before the change was dated belonged to an earlier change with the same key
    expect(
      c.progressOf({ [key('transfer')]: { status: 'approved', updatedAt: '2026-10-01' } }, change, s('transfer-ux'))
        .approved,
    ).toBe(false);
  });

  it('retires the earlier stages on approval and keeps a record of the screens', () => {
    const plan = c.onApproval(change);

    expect(plan.moves).toEqual([
      { from: 'accounts-ui', into: 'accounts' },
      { from: 'transfer-ux', into: 'transfer' },
    ]);
    expect(plan.added).toEqual([{ id: 'picker-ui', after: 'accounts' }]);
    expect(plan.retired).toEqual(['accounts-ux', 'picker-ux']);
    expect(plan.record).toEqual(['accounts', 'transfer', 'picker-ui']);
  });

  it('leaves a change without stages as it was', () => {
    const plain = changes(pages);

    expect(plain.list.every((ch) => ch.screens.every((s) => s.earlier === undefined))).toBe(true);
    expect(plain.onApproval(plain.list[0]!).retired).toEqual([]);
  });
});
