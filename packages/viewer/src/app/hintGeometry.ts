import type { PersonSettings } from '@uncool-pro/orbito-core';

/**
 * The hints in the prototype: a click that leads nowhere lights, for a moment, every element of the screen that can be
 * clicked, so nobody takes a drawn screen for a broken one. What is worked out here is pure (which clicks count, which
 * rectangles are drawn); `Hints.tsx` reads the screen and draws the layer.
 */

/** What a link of the screen carries (`useLinkProps` in the runtime): a way to a screen, or back. */
export const CLICKABLE = '[data-pd-to], [data-pd-back]';
/**
 * A link that goes elsewhere (a section of the page, another site), or a control the person uses in place (a field, a
 * choice, a label that focuses one): it does its own thing, so a click on it is not a miss, but it is not lit.
 */
const HANDLED = `${CLICKABLE}, [data-pd-href], input, select, textarea, label, [contenteditable]`;

/** On by default: only a person who turned it off in Settings has `false`. A build has no personal file, so the hints are on there. */
export const hintsOn = (local: PersonSettings): boolean => local.prototypeHints !== false;

/** Whether a click on `target` leads somewhere (itself or an element around it up to the screen is a link): then it shows nothing. */
export const leadsSomewhere = (target: Element): boolean => target.closest(HANDLED) !== null;

export type Rect = { x: number; y: number; w: number; h: number };

/** The part of `a` that `b` also covers, or `null` when they only touch or are apart. */
export const intersect = (a: Rect, b: Rect): Rect | null => {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const r = Math.min(a.x + a.w, b.x + b.w);
  const bottom = Math.min(a.y + a.h, b.y + b.h);

  return r - x > 0.5 && bottom - y > 0.5 ? { x, y, w: r - x, h: bottom - y } : null;
};

/** A rectangle cut by every box that clips it (the screen's scrolling areas): what is left of it in sight, or `null`. */
export const visiblePart = (rect: Rect, clips: Rect[]): Rect | null =>
  clips.reduce<Rect | null>((part, clip) => (part ? intersect(part, clip) : null), rect);

/**
 * One corner's radius as the browser computes it (`8px`, `50%`, or two values `10px 20px` for an oval corner), scaled by
 * how much the screen is zoomed on the page. A percentage stays a percentage: it follows the box on its own.
 */
export const scaleRadius = (value: string, k: number): string =>
  value
    .trim()
    .split(/\s+/)
    .map((v) => {
      const px = /^(-?[\d.]+)px$/.exec(v);

      return px ? `${Math.round(Number(px[1]) * k * 100) / 100}px` : v;
    })
    .join(' ');

/** What the screen says about one clickable element, read at the moment of the click, in on-screen pixels. */
export type Found = {
  rect: Rect;
  /** The boxes of the element's scrolling and clipping ancestors, up to the screen. */
  clips: Rect[];
  /** The computed radii of the four corners, top-left first (clockwise), as the browser writes them. */
  radii: [string, string, string, string];
};

export type Hint = { x: number; y: number; w: number; h: number; radius: string };

/**
 * The boxes to draw, relative to the layer (`origin` is the layer's top left corner on the page): each element's box cut
 * to what is in sight, with its own corners. An element that is scrolled out of sight or has no size is not drawn.
 */
export const hintBoxes = (found: Found[], origin: { x: number; y: number }, k: number): Hint[] =>
  found.flatMap((f) => {
    if (f.rect.w < 1 || f.rect.h < 1) return [];
    const part = visiblePart(f.rect, f.clips);

    if (!part) return [];

    return [
      {
        x: part.x - origin.x,
        y: part.y - origin.y,
        w: part.w,
        h: part.h,
        radius: f.radii.map((r) => scaleRadius(r, k)).join(' '),
      },
    ];
  });

const rectOf = (el: Element): Rect => {
  const r = el.getBoundingClientRect();

  return { x: r.left, y: r.top, w: r.width, h: r.height };
};

/** How much a screen is scaled on the page: the drawn width over its own (the prototype scales the frame with CSS `zoom`). */
const scaleOf = (frame: HTMLElement) =>
  frame.offsetWidth ? frame.getBoundingClientRect().width / frame.offsetWidth : 1;

/**
 * Reads the screen: every link in it (`CLICKABLE`), its box, the boxes that clip it and its corners. Nothing is written
 * into the screen; everything is read from the browser's own layout, so it is right at any zoom and scroll.
 */
export const readHints = (frame: HTMLElement, origin: { x: number; y: number }): Hint[] => {
  const found: Found[] = [];

  for (const el of frame.querySelectorAll(CLICKABLE)) {
    const style = getComputedStyle(el);
    const clips: Rect[] = [];

    // the box of every ancestor that cuts what is inside it (the screen's own scrolling areas, the frame's rounded edge)
    for (let up = el.parentElement; up && up !== frame.parentElement; up = up.parentElement) {
      const o = getComputedStyle(up);

      if (o.overflowX !== 'visible' || o.overflowY !== 'visible') clips.push(rectOf(up));
    }
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    found.push({
      rect: rectOf(el),
      clips,
      radii: [
        style.borderTopLeftRadius,
        style.borderTopRightRadius,
        style.borderBottomRightRadius,
        style.borderBottomLeftRadius,
      ],
    });
  }

  return hintBoxes(found, origin, scaleOf(frame));
};
