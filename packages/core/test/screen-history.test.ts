import { describe, expect, it } from 'vitest';

import {
  approvalTag,
  computeLayout,
  BUILT_IN_VIEWPORTS,
  findChange,
  flowsForView,
  isChangeStatusId,
  openChanges,
  replacedScreenIds,
  screenHistory,
  screenInView,
} from '../src';
import type { Flow, FlowVersion, Page, Screen } from '../src';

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

describe('flowsForView', () => {
  it('Approved shows the flows without any lane of versions', () => {
    expect(flowsForView(pages[0]!.flows, 'approved').every((f) => f.versions === undefined)).toBe(true);
  });

  it('Latest keeps the versions that have screens and drops the records', () => {
    const [s1] = flowsForView(pages[0]!.flows, 'latest');

    expect(s1!.versions?.map((v) => v.key)).toEqual(['hifi', 'copy']);
  });

  it('does not change the layout code: Approved has no version lane, Latest has the open ones', () => {
    const screens = new Map(ids.map((id) => [id, screen(id)]));
    const run = (view: 'approved' | 'latest') =>
      computeLayout({ flows: flowsForView(pages[0]!.flows, view), screens, viewports: BUILT_IN_VIEWPORTS, links: {} });

    expect(run('approved').lanes.map((l) => l.key)).toEqual(['S1', 'S2']);
    expect(run('latest').lanes.map((l) => l.key)).toEqual(['S1', 'S1/hifi', 'S1/copy', 'S2', 'S2/hifi']);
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
