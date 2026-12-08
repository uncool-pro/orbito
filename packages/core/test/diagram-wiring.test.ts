import { describe, expect, it } from 'vitest';

import { buildDiagram, checkFlows, diagramInputFor, flowsWithoutStates } from '../src';
import type { Flow, Page } from '../src';

const page = (key: string, flows: Flow[]): Page => ({ key, name: key, flows });
const all = (pages: Page[]) =>
  new Set(
    pages.flatMap((p) => p.flows.flatMap((f) => [...f.screens, ...(f.states ?? []).flatMap((s) => [s.screen, s.of])])),
  );
const link = (to: string) => ({ to, label: 'open', trigger: 'tap', x: 0, y: 0, w: 10, h: 10, belowFold: false });

describe('one screen, a state in one feature and a step in another', () => {
  const pages = [
    page('p', [
      { key: 'a', name: 'A', screens: ['s1'], states: [{ screen: 'x', of: 's1' }] },
      { key: 'b', name: 'B', screens: ['t1', 'x', 't2'] },
    ]),
  ];
  const env = { links: null, exists: (id: string) => all(pages).has(id), nameOf: (id: string) => id };

  it('is warned about, not dropped silently from the other feature', () => {
    const d = buildDiagram(diagramInputFor(pages, pages[0]!, env), { level: 'feature', flowKey: 'b' });

    expect(d.nodes.map((n) => n.id)).toEqual(['t1', 't2']);
    expect(d.warnings).toEqual([expect.objectContaining({ kind: 'bad-state', severity: 'warning', screen: 'x' })]);
  });

  it('reaches `orbito check flows` through checkFlows', () => {
    const { warnings } = checkFlows(diagramInputFor(pages, pages[0]!, env));

    expect(warnings.filter((w) => w.kind === 'bad-state')).toHaveLength(1);
    expect(warnings.find((w) => w.kind === 'bad-state')?.message).toContain('make it a step in one place only');
  });

  it('does not fire for a state its own feature also lists as a step', () => {
    const own = [page('p', [{ key: 'a', name: 'A', screens: ['s1', 'x'], states: [{ screen: 'x', of: 's1' }] }])];
    const { warnings } = checkFlows(diagramInputFor(own, own[0]!, { ...env, exists: (id) => all(own).has(id) }));

    expect(warnings).toEqual([]);
  });
});

describe('the input of the diagram is put together in one place', () => {
  const pages = [
    page('one', [{ key: 'f', name: 'F', screens: ['a', 'b'] }]),
    page('two', [{ key: 'g', name: 'G', screens: ['c'], states: [{ screen: 'c-empty', of: 'c' }] }]),
  ];
  const links = { a: [link('c-empty')], b: [] };

  it('counts a screen another page shows only as a state as shown elsewhere, for the board and the command alike', () => {
    const input = diagramInputFor(pages, pages[0]!, {
      links,
      exists: (id) => all(pages).has(id),
      nameOf: (id) => id,
    });

    expect(input.elsewhere?.('c-empty')).toBe(true);
    expect(input.elsewhere?.('c')).toBe(true);
    expect(input.elsewhere?.('nope')).toBe(false);
    expect(buildDiagram(input, { level: 'page' }).warnings.filter((w) => w.kind === 'unshown-link')).toEqual([]);
  });

  it('takes the declared states out of the steps the flow graph reads, and leaves the flows alone', () => {
    const flows: Flow[] = [
      { key: 'g', name: 'G', screens: ['c', 'c-empty'], states: [{ screen: 'c-empty', of: 'c' }] },
    ];

    expect(flowsWithoutStates(flows)[0]?.screens).toEqual(['c']);
    expect(flows[0]?.screens).toEqual(['c', 'c-empty']);
  });
});
