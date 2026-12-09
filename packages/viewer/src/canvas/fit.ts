import { centerOn, fitRect } from './camera';
import type { Camera } from './camera';

/** A rectangle in the canvas's own pixels (the area a view fits into) or in world units (what it fits). */
export type Area = { x: number; y: number; w: number; h: number };

/** Room at the top when nothing floats there. */
const TOOLBAR_INSET = 16;
/** Room under the Approved / Latest bar, and over the island. */
const BAR_GAP = 12;
const ISLAND_GAP = 8;
/** Room around what Fit puts in the area. */
const FIT_PAD = 24;
/** How far a side panel may be off the board's edge and still count as lying over it (sub-pixel layout). */
const EDGE_SLACK = 1;

/** The size of a canvas on screen (the window's, before the canvas is in the page). */
export const canvasSize = (el: HTMLElement | null) => ({
  w: el?.clientWidth ?? window.innerWidth,
  h: el?.clientHeight ?? window.innerHeight,
});

/** Room the camera leaves at the top of the board: the Approved / Latest bar and its list of changes float there. */
const topInset = (el: HTMLElement | null) => {
  const bar = el?.querySelector<HTMLElement>('.pd-changes');

  return bar ? bar.offsetTop + bar.offsetHeight + BAR_GAP : TOOLBAR_INSET;
};

/**
 * The part of the board nothing floats over, in the board's own pixels: under the Approved / Latest bar, above the
 * island, and clear of a side panel that lies over the board (on a narrow window the panels float over it). Fit, the
 * first view and the jumps to a screen put what they show here.
 */
export const freeArea = (el: HTMLElement | null): Area => {
  const { w, h } = canvasSize(el);

  if (!el) return { x: 0, y: TOOLBAR_INSET, w, h: h - TOOLBAR_INSET };
  const box = el.getBoundingClientRect();
  let left = 0;
  let right = w;

  for (const p of document.querySelectorAll<HTMLElement>('.pd-drawer, .pd-inspector')) {
    const r = p.getBoundingClientRect();

    if (!r.width || r.bottom <= box.top || r.top >= box.bottom) continue;
    if (r.left <= box.left + EDGE_SLACK && r.right > box.left) left = Math.max(left, r.right - box.left);
    else if (r.right >= box.right - EDGE_SLACK && r.left < box.right) right = Math.min(right, r.left - box.left);
  }
  const top = topInset(el);
  const island = document.querySelector('.pd-island')?.getBoundingClientRect();
  const bottom =
    island && island.top > box.top + h / 2 && island.top < box.bottom ? island.top - box.top - ISLAND_GAP : h;

  return { x: left, y: top, w: Math.max(1, right - left), h: Math.max(1, bottom - top) };
};

/** The rect fitted into the area, at most `maxK`. */
export const fitIn = (r: Area, a: Area, maxK: number): Camera => {
  const c = fitRect(r, { w: a.w, h: a.h }, { pad: FIT_PAD, maxK });

  return { k: c.k, x: c.x + a.x, y: c.y + a.y };
};

/** The camera with the rect in the middle of the area (at least `minK`). */
export const centerIn = (c: Camera, r: Area, a: Area, minK: number): Camera => {
  const to = centerOn(c, r, { w: a.w, h: a.h }, minK);

  return { k: to.k, x: to.x + a.x, y: to.y + a.y };
};
