import { describe, expect, it } from 'vitest';

import type { BoardLayout, LinkMap } from '@uncool-pro/orbito-core';

import { boardLit } from '../src/board/hover';

// What the pointer lights on the board, worked out without a DOM. Two features: F1 draws a, its state s and b; F2 draws
// c and passes through a, which it shows as a small card. b leads into F2 (a way between fields).
const card = (screenId: string, field: string, kind: 'step' | 'state' = 'step') =>
  ({
    key: `${field}:${screenId}`,
    screenId,
    field,
    kind,
    flows: [field],
    x: 0,
    y: 0,
    w: 1,
    h: 1,
  }) as BoardLayout['cards'][number];
const edge = (id: string, from: string, to: string, kind: string) =>
  ({
    id,
    from,
    to,
    kind,
    field: '',
    dashed: kind === 'cross',
    tone: 'normal',
    pts: [],
    flows: [],
  }) as unknown as BoardLayout['edges'][number];
const layout = {
  w: 1,
  h: 1,
  fields: [],
  cards: [card('a', 'F1'), card('s', 'F1', 'state'), card('b', 'F1'), card('c', 'F2')],
  refs: [{ id: 'ref:F2:a', screen: 'a', field: 'F2', label: 'A', kind: 'step' } as BoardLayout['refs'][number]],
  exits: [],
  edges: [
    edge('a>b', 'a', 'b', 'next'),
    edge('a>s', 'a', 's', 'state'),
    edge('x:b>c', 'b', 'c', 'cross'),
    edge('c>ref:F2:a', 'c', 'ref:F2:a', 'next'),
  ],
} as BoardLayout;
const tap = (to: string) => ({ to, label: to, trigger: 'tap', x: 0, y: 0, w: 1, h: 1, belowFold: false });
// z links to b from a screen the board does not draw: only the sources know it
const links: LinkMap = { a: [tap('b')], b: [tap('c')], c: [tap('a')], z: [tap('b')] };
const sources = new Map([
  ['b', ['a', 'z']],
  ['c', ['b']],
  ['a', ['c']],
]);
const lit = (at: Parameters<typeof boardLit>[1], l: LinkMap | null = links) => {
  const r = boardLit(layout, at, l, sources);

  return r && { edges: [...r.edges].sort(), screens: [...r.screens].sort() };
};

describe('boardLit', () => {
  it('an arrow lights itself and its two ends', () => {
    expect(lit({ edge: 'a>b' })).toEqual({ edges: ['a>b'], screens: ['a', 'b'] });
  });

  it("a feature's name card lights its field, its ways into other features and where they lead", () => {
    expect(lit({ field: 'F1' })).toEqual({ edges: ['x:b>c'], screens: ['a', 'b', 'c', 's'] });
    expect(lit({ field: 'F2' })).toEqual({ edges: ['x:b>c'], screens: ['b', 'c', 'ref:F2:a'] });
  });

  it('a screen lights the small cards that stand for it, where it leads, what leads to it and the arrows that touch them', () => {
    const a = {
      edges: ['a>b', 'a>s', 'c>ref:F2:a'],
      screens: ['a', 'b', 'c', 'ref:F2:a', 's'],
    };

    expect(lit({ screen: 'a' })).toEqual(a);
    // the same from its small card in another feature
    expect(lit({ screen: 'ref:F2:a' })).toEqual(a);
  });

  it('a screen lights the screens that lead to it even with no arrow drawn', () => {
    expect(lit({ screen: 'b' })?.screens).toContain('z');
  });

  it('lights no screen until the links are known, but an arrow and a field still', () => {
    expect(lit({ screen: 'a' }, null)).toBeNull();
    expect(lit({ edge: 'a>b' }, null)).toEqual({ edges: ['a>b'], screens: ['a', 'b'] });
    expect(lit({ field: 'F1' }, null)?.edges).toEqual(['x:b>c']);
  });

  it('lights nothing over the empty board', () => {
    expect(lit({})).toBeNull();
  });
});
