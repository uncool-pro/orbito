import { describe, expect, it } from 'vitest';

import { BUILT_IN_VIEWPORTS, computeLayout } from '@uncool-pro/orbito-core';
import type { LinkMap, Screen } from '@uncool-pro/orbito-core';

import { drawnEdges } from '../src/board/edges';

const screen = (id: string): Screen => ({
  id,
  title: id,
  code: id.toUpperCase(),
  viewport: 'mobile',
  file: `screens/${id}.screen.tsx`,
  component: null,
});
const spot = (to: string) => ({
  to,
  label: to,
  trigger: 'tap' as const,
  x: 10,
  y: 100,
  w: 100,
  h: 40,
  belowFold: false,
});
const screens = new Map(['a', 'b', 'c', 'b2'].map((id) => [id, screen(id)]));

describe('drawnEdges', () => {
  it('keeps the arrows inside a feature and leaves out the ones that point at another lane', () => {
    // b2 sits in a version lane and links up to `a` of the original: the layout makes an `outer` edge of it
    const links: LinkMap = { a: [spot('b')], b: [spot('c')], b2: [spot('a')] };
    const { edges } = computeLayout({
      screens,
      viewports: BUILT_IN_VIEWPORTS,
      links,
      flows: [
        {
          key: 'F1',
          name: 'f',
          screens: ['a', 'b', 'c'],
          versions: [{ key: 'v', name: 'v', state: 'open', screens: [{ id: 'b2', replaces: 'b' }] }],
        },
      ],
    });

    expect(edges.some((e) => e.kind === 'outer')).toBe(true);
    expect(drawnEdges(edges).map((e) => e.kind)).not.toContain('outer');
    expect(drawnEdges(edges)).toHaveLength(edges.filter((e) => e.kind !== 'outer').length);
  });
});
