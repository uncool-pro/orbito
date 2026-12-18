import { useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';

import { useViewer } from './context';
import { lastPointer, useMeasureKey } from './measureKey';
import { getPinned, setPinned, usePinned } from './pinned';
import { useSeat, useShell } from './shell/state';

type Box = { x: number; y: number; w: number; h: number };
type Line = { x1: number; y1: number; x2: number; y2: number; value: number };

const boxOf = (el: Element, origin: DOMRect): Box => {
  const r = el.getBoundingClientRect();

  return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height };
};

const contains = (a: Box, b: Box) =>
  a.x <= b.x + 0.5 && a.y <= b.y + 0.5 && a.x + a.w >= b.x + b.w - 0.5 && a.y + a.h >= b.y + b.h - 0.5;

/**
 * The distances a developer reads in Figma, between two boxes on screen: from an inner box to each edge of the outer one,
 * or the gaps between two boxes side by side. Pure geometry, in on-screen pixels.
 */
export const distances = (a: Box, b: Box): Line[] => {
  const [outer, inner] = contains(a, b) ? [a, b] : contains(b, a) ? [b, a] : [null, null];

  if (outer && inner) {
    const cx = inner.x + inner.w / 2;
    const cy = inner.y + inner.h / 2;

    return [
      { x1: cx, y1: outer.y, x2: cx, y2: inner.y, value: inner.y - outer.y },
      { x1: cx, y1: inner.y + inner.h, x2: cx, y2: outer.y + outer.h, value: outer.y + outer.h - inner.y - inner.h },
      { x1: outer.x, y1: cy, x2: inner.x, y2: cy, value: inner.x - outer.x },
      { x1: inner.x + inner.w, y1: cy, x2: outer.x + outer.w, y2: cy, value: outer.x + outer.w - inner.x - inner.w },
    ].filter((l) => l.value > 0.5);
  }
  const out: Line[] = [];
  // side by side: the horizontal gap, drawn where the two overlap vertically (or level with the first box)
  const [left, right] = a.x + a.w <= b.x ? [a, b] : b.x + b.w <= a.x ? [b, a] : [null, null];

  if (left && right) {
    const top = Math.max(left.y, right.y);
    const bottom = Math.min(left.y + left.h, right.y + right.h);
    const y = top < bottom ? (top + bottom) / 2 : left.y + left.h / 2;

    out.push({ x1: left.x + left.w, y1: y, x2: right.x, y2: y, value: right.x - left.x - left.w });
  }
  const [upper, lower] = a.y + a.h <= b.y ? [a, b] : b.y + b.h <= a.y ? [b, a] : [null, null];

  if (upper && lower) {
    const l = Math.max(upper.x, lower.x);
    const r = Math.min(upper.x + upper.w, lower.x + lower.w);
    const x = l < r ? (l + r) / 2 : upper.x + upper.w / 2;

    out.push({ x1: x, y1: upper.y + upper.h, x2: x, y2: lower.y, value: lower.y - upper.y - upper.h });
  }

  return out;
};

/** The deepest element of `root` under the point, the last painted one winning; for screens on the board and components in the catalog, which are inert to the pointer. */
export const deepestAt = (root: Element, x: number, y: number): Element | null => {
  let found: Element | null = null;
  const walk = (el: Element) => {
    for (const c of el.children) {
      const r = c.getBoundingClientRect();

      if (r.width && r.height && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
        found = c;
        walk(c);
      }
    }
  };

  walk(root);

  return found;
};

/** How much a screen is scaled on the page (a page zoomed out in the prototype, a card on the board): drawn width over its own. */
export const scaleOf = (el: Element) => {
  const screen = el.closest<HTMLElement>('.pd-card__inner, .pd-stage__frame, .pd-dsb__live');

  return screen?.offsetWidth ? screen.getBoundingClientRect().width / screen.offsetWidth : 1;
};

/**
 * Whether measuring is on: always in a seat that draws it (Dev), otherwise while Alt (Option) is held, like in Figma.
 * The views mount <Measure> when this is true, so releasing Alt, Esc, leaving the window or the tab takes the layer
 * away with everything it drew and picked.
 */
export const useMeasureOn = (): boolean => {
  const { overlays } = useSeat();
  const alt = useMeasureKey();

  return overlays.measure || alt;
};

/**
 * Hover an element of a screen to see its size and its distances to the edges of the element around it, in the
 * design's own pixels. A distance that equals a spacing token is named by the token, which is what the developer should
 * use.
 *
 * On the board a click on the selected screen pins the element under the pointer (`pin`, which the board's click asks
 * before anything else it does): hovering another element then shows the distance between the two, and in the Dev mode
 * the right panel reads the pinned element with its tokens. A click on the same element, outside the screen or on the
 * empty board, Esc (the board's own Esc lets go of the pin first, so a menu or a bubble open over the board keeps its
 * Esc), or measuring turning off lets go. A click on a screen that is not selected still selects it.
 *
 * The prototype only measures what is hovered: a click there always does what the screen does (it follows its links),
 * whatever the mode.
 */
export const Measure = ({
  host,
  on,
  pin,
  moved,
}: {
  host: RefObject<HTMLElement | null>;
  on: 'prototype' | 'board';
  /** On the board: where the board's click asks whether it pinned (`true`: the click is taken). */
  pin?: RefObject<((x: number, y: number) => boolean) | null>;
  /** On the board: what follows the camera; the layer redraws there while it draws something. */
  moved?: RefObject<Set<() => void>>;
}) => {
  const [hovered, setHovered] = useState<Element | null>(null);
  const pinnedNow = usePinned();
  const pinned = on === 'board' && pinnedNow?.isConnected ? pinnedNow : null;
  const { selected } = useShell();
  const [, redraw] = useState(0);
  const drawn = useRef(false);
  const selectedRef = useRef(selected);

  drawn.current = !!hovered || !!pinned;
  selectedRef.current = selected;

  useEffect(() => {
    const el = host.current;

    if (!el || on !== 'board') return;
    const at = (x: number, y: number) => {
      const card = document.elementFromPoint(x, y)?.closest('[data-pd-card]');
      const screen = card?.querySelector('.pd-card__inner');

      setHovered(screen ? deepestAt(screen, x, y) : null);
    };
    const move = (e: PointerEvent) => at(e.clientX, e.clientY);
    const start = lastPointer();

    // Alt pressed over a screen: measure it at once, without waiting for the pointer to move
    if (start) at(start.x, start.y);
    // the camera moves the screens: measure again once the pointer moves
    const clear = () => setHovered(null);

    // the active screen scrolls inside its card: what is drawn moves with it
    const scroll = () => {
      if (drawn.current) redraw((n) => n + 1);
    };

    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', clear);
    el.addEventListener('wheel', clear, { passive: true });
    el.addEventListener('pointerdown', clear);
    el.addEventListener('scroll', scroll, true);

    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', clear);
      el.removeEventListener('wheel', clear);
      el.removeEventListener('pointerdown', clear);
      el.removeEventListener('scroll', scroll, true);
    };
  }, [host, on]);

  // pinning, on the board only
  useEffect(() => {
    if (on !== 'board' || !pin) return;
    const slot = pin;

    slot.current = (x, y) => {
      const under = document.elementFromPoint(x, y);
      // the screen selected however it was (a click, the left panel, the search), not a small reference card
      const card = under?.closest<HTMLElement>('[data-pd-card]');
      const screen =
        card && selectedRef.current && card.dataset.screen === selectedRef.current
          ? card.querySelector('.pd-card__inner')
          : null;
      const r = screen?.getBoundingClientRect();
      const inside =
        !!r && !under?.closest('[data-pd-ui]') && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;

      if (!screen || !inside) {
        setPinned(null);

        return false;
      }
      const hit = deepestAt(screen, x, y) ?? screen.firstElementChild;

      setPinned(hit && getPinned() !== hit ? hit : null);

      return true;
    };
    return () => {
      slot.current = null;
      setPinned(null);
    };
  }, [on, pin]);

  // another screen selected (the left panel, the search): the pin was on the one before
  useEffect(() => {
    const p = getPinned();

    if (p && (!p.isConnected || p.closest<HTMLElement>('[data-pd-card]')?.dataset.screen !== selected)) setPinned(null);
  }, [selected]);

  // the layer follows the camera only while it draws something
  useEffect(() => {
    const set = moved?.current;

    if (!set) return;
    const f = () => {
      if (drawn.current) redraw((n) => n + 1);
    };

    set.add(f);

    return () => {
      set.delete(f);
    };
  }, [moved]);

  useEffect(() => {
    const root = on === 'prototype' ? host.current?.querySelector<HTMLElement>('.pd-stage__frame') : null;

    if (!root) return;
    const inside = (e: Event) =>
      e.target instanceof Element && root.contains(e.target) && e.target !== root ? e.target : null;
    const move = (e: PointerEvent) => setHovered(inside(e));
    const start = lastPointer();
    const under = start ? document.elementFromPoint(start.x, start.y) : null;

    if (under && root.contains(under) && under !== root) setHovered(under);
    const leave = () => setHovered(null);
    // the screen scrolls inside its frame: the boxes move with it
    const scroll = () => redraw((n) => n + 1);

    root.addEventListener('pointermove', move);
    root.addEventListener('pointerleave', leave);
    root.addEventListener('scroll', scroll, true);

    return () => {
      root.removeEventListener('pointermove', move);
      root.removeEventListener('pointerleave', leave);
      root.removeEventListener('scroll', scroll, true);
    };
  }, [host, on]);

  return <MeasureLayer hovered={hovered ?? pinned} picked={pinned} />;
};

/** The spacing tokens by their size in px: a distance that equals one is named by it. */
const useSpacing = () => {
  const { ds } = useViewer();

  return useMemo(() => {
    const byPx = new Map<number, string>();

    for (const tk of ds.report.tokens.space ?? []) {
      const m = /^(-?[\d.]+)(px|rem)$/.exec(tk.value.trim());

      if (m) byPx.set(Math.round(Number(m[1]) * (m[2] === 'rem' ? 16 : 1)), tk.name);
    }

    return byPx;
  }, [ds]);
};

/**
 * What measuring draws over the view: the hovered element with its size, and its distances to the picked element (or,
 * with none picked, to the element around it), in the design's own pixels. Shared by the prototype, the board and the
 * catalog, which each decide what is hovered and picked. It stays mounted, so the layer knows where it is.
 */
export const MeasureLayer = ({ hovered, picked }: { hovered: Element | null; picked: Element | null }) => {
  const spacing = useSpacing();
  const layer = useRef<SVGSVGElement>(null);
  const origin = layer.current?.getBoundingClientRect();

  if (!origin || !hovered) return <svg ref={layer} className="pd-measure" aria-hidden="true" />;
  const h = boxOf(hovered, origin);
  const ref =
    picked && picked !== hovered
      ? boxOf(picked, origin)
      : hovered.parentElement
        ? boxOf(hovered.parentElement, origin)
        : null;
  const lines = ref ? distances(ref, h) : [];
  // on-screen pixels back to the design's own
  const zoom = scaleOf(hovered);
  const px = (v: number) => Math.round(v / zoom);
  const label = (v: number) => {
    const n = px(v);
    const token = spacing.get(n);

    return token ? `${n} · ${token}` : String(n);
  };

  return (
    <svg ref={layer} className="pd-measure" aria-hidden="true">
      {picked && picked !== hovered && ref && (
        <rect className="pd-measure__picked" x={ref.x} y={ref.y} width={ref.w} height={ref.h} />
      )}
      <rect className="pd-measure__box" x={h.x} y={h.y} width={h.w} height={h.h} />
      {lines.map((l, i) => {
        const text = label(l.value);
        const mx = (l.x1 + l.x2) / 2;
        const my = (l.y1 + l.y2) / 2;
        const w = text.length * 6.4 + 10;

        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: the lines are measured again on every move, never reordered
          <g key={i}>
            <line className="pd-measure__line" x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />
            <rect className="pd-measure__tag" x={mx - w / 2} y={my - 9} width={w} height={18} rx={4} />
            <text className="pd-measure__text" x={mx} y={my + 4}>
              {text}
            </text>
          </g>
        );
      })}
      <g>
        <rect className="pd-measure__size" x={h.x + h.w / 2 - 40} y={h.y + h.h + 4} width={80} height={18} rx={4} />
        <text className="pd-measure__text" x={h.x + h.w / 2} y={h.y + h.h + 17}>
          {px(h.w)} × {px(h.h)}
        </text>
      </g>
    </svg>
  );
};
