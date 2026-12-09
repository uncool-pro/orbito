import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';

import { targetsOf } from '@uncool-pro/orbito-core';
import type { BoardLayout, LinkMap } from '@uncool-pro/orbito-core';

import { outsideScreens, useLight } from '../notation/light';
import type { Lit } from '../notation/light';

/** What the pointer is over on the board: an arrow or its label, a feature's name card, a screen or a small card. */
export type Pointed = { edge?: string; field?: string; screen?: string };

/** The board's own element under the pointer, read from the edge of a screen outwards (never inside one). */
export const pointedAt = (target: Element): Pointed => {
  const mine = outsideScreens(target);

  return {
    edge: mine.closest<HTMLElement | SVGElement>('[data-pd-edge]')?.dataset.pdEdge,
    field: mine.closest<HTMLElement>('a[data-pd-feature]')?.dataset.pdFeature,
    screen:
      mine.closest<HTMLElement>('[data-pd-card]')?.dataset.screen ??
      mine.closest<HTMLElement>('[data-pd-ref]')?.dataset.pdNode,
  };
};

/**
 * What the pointer lights on the board. An arrow: itself and its two ends. A feature's name card: the whole field, its
 * ways into other features and in from them, and where they lead. A screen, wherever it stands (its live card and the
 * small cards that stand for it in other features): the screens it links to and from, the arrows of the features that
 * touch it and their ends (a state hangs under its step without a link). Nothing until the links are known.
 */
export const boardLit = (
  L: BoardLayout,
  at: Pointed,
  links: LinkMap | null,
  sources: ReadonlyMap<string, readonly string[]>,
): Lit | null => {
  const edge = at.edge ? L.edges.find((x) => x.id === at.edge) : undefined;

  if (edge) return { edges: new Set([edge.id]), screens: new Set([edge.from, edge.to]) };
  if (at.field) {
    const field = at.field;
    const fieldOf = new Map<string, string>([
      ...L.cards.map((c) => [c.screenId, c.field] as const),
      ...L.refs.map((n) => [n.id, n.field] as const),
    ]);
    const ways = L.edges.filter(
      (x) => x.kind === 'cross' && (fieldOf.get(x.from) === field || fieldOf.get(x.to) === field),
    );
    const own = [
      ...L.cards.filter((c) => c.field === field).map((c) => c.screenId),
      ...L.refs.filter((n) => n.field === field).map((n) => n.id),
    ];

    return {
      edges: new Set(ways.map((x) => x.id)),
      screens: new Set([...own, ...ways.flatMap((x) => [x.from, x.to])]),
    };
  }
  if (!at.screen || !links) return null;
  const of = L.refs.find((n) => n.id === at.screen)?.screen ?? at.screen;
  const ids = new Set([of, ...L.refs.filter((n) => n.screen === of).map((n) => n.id)]);
  const touching = L.edges.filter((x) => ids.has(x.from) || ids.has(x.to));

  return {
    edges: new Set(touching.map((x) => x.id)),
    screens: new Set([
      ...ids,
      ...targetsOf(links, of),
      ...(sources.get(of) ?? []),
      ...touching.flatMap((x) => [x.from, x.to]),
    ]),
  };
};

/**
 * The board's highlight: `hoverAt` lights what the element under the pointer touches (`boardLit`), `unlight` turns it
 * off. Classes on the elements, never a render. After a render the light under a still pointer is worked out again: the
 * layout or the links (they come in a moment after the cards) may have changed what it touches.
 */
export const useBoardHover = (
  world: RefObject<HTMLElement | null>,
  layout: BoardLayout,
  links: LinkMap | null,
  sources: ReadonlyMap<string, readonly string[]>,
) => {
  const { show } = useLight(world);
  const now = useRef({ layout, links, sources });
  /** What the pointer is over. */
  const pointed = useRef<Element | null>(null);

  now.current = { layout, links, sources };
  const hoverAt = (target: Element) => {
    pointed.current = target;
    show(boardLit(now.current.layout, pointedAt(target), now.current.links, now.current.sources));
  };
  const unlight = () => {
    pointed.current = null;
    show(null);
  };

  useLayoutEffect(() => {
    if (pointed.current?.isConnected) hoverAt(pointed.current);
  });

  return { hoverAt, unlight };
};
