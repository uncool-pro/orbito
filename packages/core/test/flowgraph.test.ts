import { describe, expect, it } from 'vitest';

import { BUILT_IN_VIEWPORTS, computeFlowGraph } from '../src';
import type { Hotspot, LinkMap, Screen } from '../src';

const to = (t: string | null): Hotspot => ({
  to: t,
  label: t ?? 'back',
  trigger: 'tap',
  x: 0,
  y: 0,
  w: 10,
  h: 10,
  belowFold: false,
});
const scr = (id: string): Screen => ({ id, title: id, viewport: 'mobile', file: '', component: null });
const ids = ['list', 'detail', 'done', 'error', 'orphan', 'stuck'];
const screens = new Map(ids.map((id) => [id, scr(id)]));
const links: LinkMap = {
  list: [to('detail')],
  detail: [to('done'), to('error'), to(null)],
  done: [to('list')],
  error: [to('detail')],
  orphan: [to('list')],
  stuck: [],
};
const flows = [
  { key: 'H', name: 'happy', screens: ['list', 'detail', 'done'] },
  { key: 'N', name: 'neg', path: 'negative' as const, screens: ['detail', 'error', 'stuck'] },
];

describe('computeFlowGraph', () => {
  const g = computeFlowGraph({ scope: ids, flows, links, screens, viewports: BUILT_IN_VIEWPORTS });

  it('types edges by the flows they belong to', () => {
    const kind = (a: string, b: string) => g.edges.find((e) => e.from === a && e.to === b)?.kind;

    expect(kind('list', 'detail')).toBe('happy');
    expect(kind('detail', 'error')).toBe('negative');
    expect(kind('done', 'list')).toBe('other');
  });

  it('finds dead ends, unreachable screens and flow steps without a link', () => {
    expect(g.deadEnds).toEqual(['stuck']);
    expect(g.unreachable.sort()).toEqual(['orphan', 'stuck']);
    expect(g.missingSteps).toEqual([{ flow: 'N', from: 'error', to: 'stuck' }]);
  });

  it('reports no flow as not connected when every flow is reached', () => {
    expect(g.notConnected).toEqual([]);
  });

  it('counts a screen reached from the start of another page as reachable', () => {
    // 'orphan' is reached from 'home', the start of another page: the prototype gets there
    const all = new Map([...screens, ['home', scr('home')]]);
    const withHome: LinkMap = { ...links, home: [to('orphan')] };
    const page = computeFlowGraph({ scope: ids, flows, links: withHome, screens: all, viewports: BUILT_IN_VIEWPORTS });
    const across = computeFlowGraph({
      scope: ids,
      flows,
      links: withHome,
      screens: all,
      starts: ['home'],
      viewports: BUILT_IN_VIEWPORTS,
    });

    expect(page.unreachable).toContain('orphan');
    expect(across.unreachable).not.toContain('orphan');
    // the starts of other pages never move this page's own layout
    expect(across.nodes.map((n) => [n.id, n.x, n.y])).toEqual(page.nodes.map((n) => [n.id, n.x, n.y]));
  });

  it('shows a flow nothing leads to as not connected, not as screens nobody can reach, and still checks its steps', () => {
    const more = new Map([...screens, ['pin-1', scr('pin-1')], ['pin-2', scr('pin-2')], ['pin-3', scr('pin-3')]]);
    const own: LinkMap = { ...links, 'pin-1': [], 'pin-2': [to('pin-3')], 'pin-3': [to('pin-2')] };
    const apart = [
      ...flows,
      { key: 'E', name: 'pin errors', path: 'negative' as const, screens: ['pin-1', 'pin-2', 'pin-3'] },
    ];
    const r = computeFlowGraph({
      scope: [...ids, 'pin-1', 'pin-2', 'pin-3'],
      flows: apart,
      links: own,
      screens: more,
      viewports: BUILT_IN_VIEWPORTS,
    });

    expect(r.notConnected).toEqual(['E']);
    // a flow that leaves from one nothing leads to is reached through it
    const branch = computeFlowGraph({
      scope: [...ids, 'pin-1', 'pin-2', 'pin-3'],
      flows: [...apart, { key: 'F', name: 'retry', path: 'alternative' as const, screens: ['pin-3', 'pin-1'] }],
      links: own,
      screens: more,
      viewports: BUILT_IN_VIEWPORTS,
    });

    expect(branch.notConnected).toEqual(['E']);
    expect(r.unreachable.sort()).toEqual(['orphan', 'stuck']);
    expect(r.missingSteps).toContainEqual({ flow: 'E', from: 'pin-1', to: 'pin-2' });
  });

  it('lays screens out by distance from the entry, going back drawn below', () => {
    const lvl = Object.fromEntries(g.nodes.map((n) => [n.id, n.level]));

    expect(lvl.list).toBe(0);
    expect(lvl.detail).toBe(1);
    expect(lvl.done).toBe(2);
    expect(g.edges.find((e) => e.from === 'done' && e.to === 'list')?.back).toBe(true);
    expect(g.nodes.find((n) => n.id === 'list')?.entry).toBe(true);
  });

  it('keeps links that leave the scope as exits', () => {
    const part = computeFlowGraph({ scope: ['list', 'detail'], flows, links, screens, viewports: BUILT_IN_VIEWPORTS });

    expect(part.exits.detail?.sort()).toEqual(['done', 'error']);
    expect(part.edges).toHaveLength(1);
  });
});
