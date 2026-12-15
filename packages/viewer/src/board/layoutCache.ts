import { layoutBoard } from '@uncool-pro/orbito-core';
import type { BoardInput, BoardLayout } from '@uncool-pro/orbito-core';

/** How many layouts are kept: the last few inputs, before and after the links, without one pushing out the other. */
const KEEP = 4;

const recent: { input: BoardInput; layout: BoardLayout }[] = [];

/** The same input: every field the very same value (the board passes memoized data and functions). */
const sameInput = (a: BoardInput, b: BoardInput) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)] as (keyof BoardInput)[]);

  return [...keys].every((k) => Object.is(a[k], b[k]));
};

/**
 * `layoutBoard`, remembering its last few answers. With the arrows, a page of a hundred screens and more takes the
 * engine a second or two, and the board asked for the same layout more than once: React runs a memo twice in
 * development (Strict Mode, which the dev server, and so the board in Docker, runs in). The same input gives the same
 * layout, so it is worked out once. Switching Approved and Latest builds a new view, so it still lays out again.
 */
export const layoutBoardOnce = (input: BoardInput): BoardLayout => {
  const hit = recent.find((r) => sameInput(r.input, input));

  if (hit) return hit.layout;
  const layout = layoutBoard(input);

  recent.unshift({ input, layout });
  recent.length = Math.min(recent.length, KEEP);

  return layout;
};
