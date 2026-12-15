import { useCallback, useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';

/**
 * What the pointer lights up on a diagram (the board or the Flows view), as classes on the elements themselves: no render,
 * so it answers at once. The arrows and cards it names get `is-on` and the world `has-focus`, which fades the rest; only
 * what changes between two lights is touched. What a view lights for what is under the pointer is the view's rule.
 */

/** What the pointer lights: arrows by id, and screens (a live card by its screen, a small card by its own id). */
export type Lit = { edges: Set<string>; screens: Set<string> };
/** The diagram's own elements in the world, by what lights them. */
type WorldIndex = { edges: Map<string, Element[]>; screens: Map<string, Element[]> };

const EMPTY_INDEX: WorldIndex = { edges: new Map(), screens: new Map() };

/**
 * The diagram's own elements, read from the world's direct children and its arrow layer only: never from inside a
 * screen (`[data-pd-content]`), where a project's own `data-*` attributes and classes are the project's. Built once per
 * render.
 */
export const indexWorld = (world: HTMLElement): WorldIndex => {
  const index: WorldIndex = { edges: new Map(), screens: new Map() };
  const add = (map: Map<string, Element[]>, key: string | undefined, el: Element) => {
    if (key) map.set(key, [...(map.get(key) ?? []), el]);
  };

  for (const el of world.children) {
    const data = (el as HTMLElement).dataset;

    if (el.classList.contains('pd-svg'))
      for (const g of el.children) add(index.edges, (g as SVGElement).dataset.pdEdge, g);
    else if (data.pdEdge) add(index.edges, data.pdEdge, el);
    else if (data.pdCard) add(index.screens, data.screen, el);
    // the small card of a screen another feature draws is lit by its own id, like the ends of its arrows
    else if (data.pdRef) add(index.screens, data.pdNode, el);
  }

  return index;
};

/** Turns the light from `was` to `next`: `is-on` off what is no longer lit, on what is, and the world's focus. */
export const light = (world: HTMLElement | null, index: WorldIndex, was: Lit | null, next: Lit | null) => {
  if (!world) return;
  const of = (l: Lit | null) =>
    l
      ? [
          ...[...l.edges].flatMap((id) => index.edges.get(id) ?? []),
          ...[...l.screens].flatMap((id) => index.screens.get(id) ?? []),
        ]
      : [];
  const on = new Set(of(next));

  world.classList.toggle('has-focus', !!next);
  for (const el of of(was)) if (!on.has(el)) el.classList.remove('is-on');
  for (const el of on) el.classList.add('is-on');
};

/** The same light: nothing to touch. */
const sameLit = (was: Lit | null, next: Lit | null) =>
  was === next ||
  (!!was &&
    !!next &&
    was.edges.size === next.edges.size &&
    [...next.edges].every((x) => was.edges.has(x)) &&
    was.screens.size === next.screens.size &&
    [...next.screens].every((x) => was.screens.has(x)));

/**
 * Where to look for the diagram's own element under the pointer: from the edge of a screen outwards, never inside it, so
 * a project's own element with the same attribute is never taken for Orbito's.
 */
export const outsideScreens = (target: Element) => target.closest('[data-pd-content]') ?? target;

/**
 * The light of one world: `show(next)` lights what `next` names (or nothing). After every render the index of the
 * world's elements is built again (a card may be a new element). What happens to the light then is the view's rule
 * (`afterRender`): the board puts it back on at once (`'relight'`: a render may rewrite a card's classes, and the
 * light must follow a still pointer), and `show` touches only what changes; the Flows view leaves it until the pointer
 * moves (`'wait'`), and every `show` lights again in full, so the next hover puts back what a render wiped.
 */
export const useLight = (
  world: RefObject<HTMLElement | null>,
  { afterRender = 'relight' }: { afterRender?: 'relight' | 'wait' } = {},
) => {
  const lit = useRef<Lit | null>(null);
  const index = useRef<WorldIndex>(EMPTY_INDEX);

  useLayoutEffect(() => {
    if (!world.current) return;
    index.current = indexWorld(world.current);
    if (afterRender === 'relight' && lit.current) light(world.current, index.current, null, lit.current);
  });

  const show = useCallback(
    (next: Lit | null) => {
      const was = lit.current;

      if (afterRender === 'relight' && sameLit(was, next)) return;
      lit.current = next;
      light(world.current, index.current, was, next);
    },
    [world, afterRender],
  );

  return { show };
};
