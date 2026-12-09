/**
 * The arrows of a diagram, once its cards are placed: which side of each card an arrow leaves and enters by, where on that
 * side (arrows that share a side are spread apart; on the board an arrow starts beside the element that triggers it),
 * and the right-angle way around the cards (`diagram-route.ts`). Pure functions, in the order `routeEdges` runs them.
 */
import { portOn, routeOrtho, UsedSegments } from './diagram-route.ts';
import type { Obstacle, Pt, Rect, Side } from './diagram-route.ts';
import type { GEdge } from './diagram-structure.ts';
import type { CrossShown, Placement } from './diagram-arrange.ts';
import { LANE_BASE, labelW, shownLabel } from './diagram-units.ts';
import type { Ctx } from './diagram-units.ts';
import type { DiagramCards, DiagramEdge, DiagramNode } from './diagram.ts';

/** An arrow to route: its sides when they follow from where its cards stand, or its channel above a row. */
export type Todo = {
  e: GEdge;
  p?: Placement;
  /** The top left of `p`'s field. */
  at?: Pt;
  fromSide?: Side;
  toSide?: Side;
  channel?: { lane: number; row: number };
};

/** Where the cards stand: their rectangles and fields by id. */
export type Cards = { rect: ReadonlyMap<string, Rect>; field: ReadonlyMap<string, string> };

/** The point an arrow starts from, from the top left of its card: beside the element that triggers it (the board). */
export type Anchor = (from: string, to: string) => Pt | undefined;

// ports on a side of a card
/** Never closer than this to a corner of a card. */
const PORT_CORNER = 14;
/** Between two ports on one side, without labels; with labels, the widest label and this. */
const PORT_STEP = 14;
const PORT_LABEL_AIR = 12;
const PORT_LABELLED_MIN = 28;
/** A free port is at least this far from a taken one; the search tries this many points. */
const PORT_CLEAR = 12;
const PORT_TRIES = 12;
/** An arrow's start is kept this far inside its card's edge. */
const ANCHOR_INSET = 8;
/** An arrow that starts beside its element runs straight across into a card it meets this far inside its edge. */
const STRAIGHT_INSET = 12;

/**
 * The arrows to route, in the order they are routed (the order of the flows, then the links, then the ways out), each
 * with the sides that follow from where its cards stand: side by side in a row, one under the other, or a channel.
 */
export const planEdges = (
  placements: readonly Placement[],
  origins: readonly Pt[],
  crossShown: readonly CrossShown[],
  cards: Cards,
): Todo[] => {
  const todo: Todo[] = [];

  placements.forEach((p, i) => {
    for (const e of p.edges) {
      const ch = p.local.lanes.get(e.id);
      const a = cards.rect.get(e.from);
      const b = cards.rect.get(e.to);

      if (!a || !b) continue;
      const t: Todo = { e, p, at: origins[i] };

      if (ch) t.channel = ch;
      else if (Math.abs(a.y - b.y) < 1 && b.x >= a.x + a.w) {
        t.fromSide = 'r';
        t.toSide = 'l';
      } else if (Math.abs(a.y - b.y) < 1 && b.x + b.w <= a.x) {
        t.fromSide = 'l';
        t.toSide = 'r';
      } else if (Math.abs(a.x - b.x) < 1 && b.y !== a.y) {
        t.fromSide = b.y > a.y ? 'b' : 't';
        t.toSide = b.y > a.y ? 't' : 'b';
      }
      todo.push(t);
    }
  });
  for (const x of crossShown) {
    const i = placements.findIndex((q) => q.g.index === x.from);

    todo.push({ e: x.e, p: placements[i], at: origins[i] });
  }
  todo.sort((a, b) => a.e.ord - b.e.ord);
  for (const t of todo)
    if (t.channel) {
      t.fromSide = 't';
      t.toSide = 't';
    }

  return todo;
};

const sideKey = (id: string, side: Side) => `${id}|${side}`;

/** The arrows that meet one side of one card, with the place of the card at their other end. */
export type SideUse = Map<string, { t: Todo; end: 'from' | 'to'; other: number }[]>;
/** Where each arrow meets its two sides, as an offset from the middle of the side. */
export type Ports = { offsets: Map<Todo, { from: number; to: number }>; fixed: SideUse; slots: Map<string, number[]> };

/**
 * The ports of the arrows whose sides are known: the arrows that share a side of a card are spread along it, in the
 * order of the cards at their other ends, far enough apart for their labels.
 */
export const spreadPorts = (todo: readonly Todo[], cards: Cards, c: Ctx): Ports => {
  const fixed: SideUse = new Map();
  const slots = new Map<string, number[]>();
  const offsets = new Map<Todo, { from: number; to: number }>();

  for (const t of todo) {
    const a = cards.rect.get(t.e.from)!;
    const b = cards.rect.get(t.e.to)!;

    if (t.fromSide && t.toSide) {
      const vertical = t.fromSide === 't' || t.fromSide === 'b';

      fixed.set(sideKey(t.e.from, t.fromSide), [
        ...(fixed.get(sideKey(t.e.from, t.fromSide)) ?? []),
        { t, end: 'from', other: vertical ? b.x + b.w / 2 : b.y + b.h / 2 },
      ]);
      fixed.set(sideKey(t.e.to, t.toSide), [
        ...(fixed.get(sideKey(t.e.to, t.toSide)) ?? []),
        { t, end: 'to', other: vertical ? a.x + a.w / 2 : a.y + a.h / 2 },
      ]);
    }
  }
  for (const [k, list] of fixed) {
    const [id, side] = k.split('|') as [string, Side];
    const r = cards.rect.get(id)!;
    const len = side === 't' || side === 'b' ? r.w : r.h;
    const lw = Math.max(0, ...list.map((q) => labelW(c, q.t.e.label, q.t.e.wait)));
    const want = list.length > 1 && lw ? Math.max(PORT_LABELLED_MIN, lw + PORT_LABEL_AIR) : PORT_STEP;
    const spacing = list.length > 1 ? Math.min(want, (len - 2 * PORT_CORNER) / (list.length - 1)) : 0;
    const sorted = [...list].sort((p, q) => p.other - q.other || p.t.e.ord - q.t.e.ord);
    const used: number[] = [];

    sorted.forEach((q, i) => {
      const off = (i - (sorted.length - 1) / 2) * spacing;
      const cur = offsets.get(q.t) ?? { from: 0, to: 0 };

      if (q.end === 'from') cur.from = off;
      else cur.to = off;
      offsets.set(q.t, cur);
      used.push(off);
    });
    slots.set(k, used);
  }

  return { offsets, fixed, slots };
};

/**
 * Every arrow's way, in the order of `todo`: a channel arrow straight up, along its lane and down; an arrow with known
 * sides routed between its ports; any other by the cheapest of the sides that face the other card, then routed again
 * between free ports there. Each arrow avoids the cards, the name cards and, a little, the other fields and arrows.
 */
export const routeEdges = (
  todo: readonly Todo[],
  ports: Ports,
  cards: Cards,
  /** The same array for every arrow: the router keeps what it learns about it. */
  obstacles: Obstacle[],
  fields: ReadonlyMap<string, Rect>,
  c: Ctx,
  anchor?: Anchor,
): DiagramEdge[] => {
  const S = c.S;
  const used = new UsedSegments();
  const slots = new Map([...ports.slots].map(([k, v]) => [k, [...v]]));
  const rectOf = cards.rect;
  /** A free point on a side of a card, as near to `near` (an offset from the middle) as it can be. */
  const takeSlot = (id: string, side: Side, near = 0): number => {
    const k = sideKey(id, side);
    const r = rectOf.get(id)!;
    const limit = (side === 't' || side === 'b' ? r.w : r.h) / 2 - PORT_CORNER;
    const taken = slots.get(k) ?? [];

    for (let i = 0; i < PORT_TRIES; i++) {
      const off = near + (i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * PORT_STEP);

      if (Math.abs(off) > limit) continue;
      if (taken.every((t) => Math.abs(t - off) >= PORT_CLEAR)) {
        slots.set(k, [...taken, off]);

        return off;
      }
    }

    return near;
  };
  // the board: an arrow starts on the edge of its card right beside the element that triggers it
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const startOffset = (e: GEdge, side: Side, otherwise: number): number => {
    const r = rectOf.get(e.from);
    const at = r ? anchor?.(e.from, e.target) : undefined;

    if (!r || !at) return otherwise;

    return side === 'l' || side === 'r'
      ? clamp(at.y, ANCHOR_INSET, r.h - ANCHOR_INSET) - r.h / 2
      : clamp(at.x, ANCHOR_INSET, r.w - ANCHOR_INSET) - r.w / 2;
  };
  /** An arrow that starts beside its element and is the only one into that side runs straight across when it can. */
  const endOffset = (t: Todo, start: number, otherwise: number): number => {
    const a = rectOf.get(t.e.from)!;
    const b = rectOf.get(t.e.to)!;
    const alone = (ports.fixed.get(sideKey(t.e.to, t.toSide!)) ?? []).length === 1;

    if (!anchor || !alone || (t.fromSide !== 'r' && t.fromSide !== 'l')) return otherwise;
    const y = a.y + a.h / 2 + start;

    return y >= b.y + STRAIGHT_INSET && y <= b.y + b.h - STRAIGHT_INSET ? y - (b.y + b.h / 2) : otherwise;
  };
  // two cards that lead to each other (a step and its state, both ways): each arrow keeps its own lane
  const pairs = new Set(todo.map((o) => `${o.e.from}\u0000${o.e.to}\u0000${o.fromSide}`));

  const place = (t: Todo): DiagramEdge | undefined => {
    const { e } = t;
    const a = rectOf.get(e.from);
    const b = rectOf.get(e.to);

    if (!a || !b) return undefined;
    const fa = cards.field.get(e.from)!;
    const fb = cards.field.get(e.to)!;
    // other fields cost a little to cross
    const soft = [...fields].filter(([k]) => k !== fa && k !== fb).map(([, r]) => ({ r, weight: 3 }));
    let pts: Pt[] | undefined;

    if (t.channel) {
      const row = t.channel.row;
      const p = t.p!;
      const top = (p.local.rowTops[row] ?? 0) + t.at!.y + S.pad + S.headH + S.headGap;
      const y = top - (p.local.laneOffset[row] ?? LANE_BASE) - t.channel.lane * (p.local.lanePitch[row] ?? LANE_BASE);
      const off = ports.offsets.get(t) ?? { from: 0, to: 0 };
      const pa = portOn(a, 't', startOffset(e, 't', off.from));
      const pb = portOn(b, 't', off.to);

      pts = [pa, { x: pa.x, y }, { x: pb.x, y }, pb];
    } else if (t.fromSide && t.toSide) {
      const off = ports.offsets.get(t) ?? { from: 0, to: 0 };
      // two cards that lead to each other (a step and its state, both ways): each arrow keeps its own lane, straight
      // across, rather than both starting beside their elements and sharing a stretch of line
      const both = pairs.has(`${e.to}\u0000${e.from}\u0000${t.toSide}`);
      const start = both ? off.from : startOffset(e, t.fromSide, off.from);
      const r = routeOrtho({
        from: portOn(a, t.fromSide, start),
        to: portOn(b, t.toSide, both ? off.from : endOffset(t, start, off.to)),
        obstacles,
        ends: [e.from, e.to],
        soft,
        used,
      });

      pts = r?.pts;
    }
    if (!pts) {
      // cheapest of the sides that face the other card
      const horiz = (x: Rect, y: Rect): Side => (y.x + y.w / 2 >= x.x + x.w / 2 ? 'r' : 'l');
      const vert = (x: Rect, y: Rect): Side => (y.y + y.h / 2 >= x.y + x.h / 2 ? 'b' : 't');
      const flip = (s: Side): Side => ({ l: 'r', r: 'l', t: 'b', b: 't' })[s] as Side;
      const ca: Side[] = [horiz(a, b), vert(a, b)];
      const cb: Side[] = [flip(horiz(a, b)), flip(vert(a, b))];
      let best: { pts: Pt[]; cost: number; fs: Side; ts: Side } | undefined;

      for (const fs of ca)
        for (const ts of cb) {
          // only a cheaper route than the best so far matters: the search stops once it cannot be one
          const r = routeOrtho({
            from: portOn(a, fs, startOffset(e, fs, 0)),
            to: portOn(b, ts, 0),
            obstacles,
            ends: [e.from, e.to],
            soft,
            used: used.clone(),
            limit: best?.cost,
          });

          if (r && (!best || r.cost < best.cost)) best = { pts: r.pts, cost: r.cost, fs, ts };
        }
      if (best) {
        const fo = startOffset(e, best.fs, Number.NaN);
        // beside its element, but never on the point where another arrow meets the same side
        const from = takeSlot(e.from, best.fs, Number.isNaN(fo) ? 0 : fo);
        const to = takeSlot(e.to, best.ts);
        const r = routeOrtho({
          from: portOn(a, best.fs, from),
          to: portOn(b, best.ts, to),
          obstacles,
          ends: [e.from, e.to],
          soft,
          used,
        });

        pts = r?.pts ?? best.pts;
      }
    }
    if (!pts) pts = [portOn(a, 'r', startOffset(e, 'r', 0)), portOn(b, 'l')];
    const label = shownLabel(c, e);

    return {
      id: e.id,
      from: e.from,
      to: e.to,
      field: fa,
      kind: e.kind,
      dashed: e.dashed,
      tone: e.tone,
      pts,
      label,
      ...(label && e.full ? { title: e.full } : {}),
      ...(label && e.wait ? { wait: e.wait } : {}),
      group: e.group,
      flows: [...e.flows],
    };
  };
  const routed: DiagramEdge[] = [];

  for (const t of todo) {
    const r = place(t);

    if (r) routed.push(r);
  }

  return routed;
};

/**
 * The last step on a board, once the drawing is in its margin: an arrow that meets a screen's card on its top or bottom,
 * where the card draws nothing in the room kept for its interface, runs on to the card itself, so it never starts or
 * ends in that empty room. Exit cards and the small cards of screens drawn elsewhere keep no room.
 */
export const ontoCards = (
  edges: readonly DiagramEdge[],
  nodes: readonly DiagramNode[],
  inset: NonNullable<DiagramCards['inset']>,
): DiagramEdge[] => {
  const byId = new Map(nodes.map((n) => [n.id, n]));

  return edges.map((e) => {
    if (e.pts.length < 2) return e;
    const pts = e.pts.map((p) => ({ ...p }));
    const end = (i: number, j: number, id: string) => {
      const n = byId.get(id);

      if (!n || n.kind === 'exit' || n.ref) return;
      const p = pts[i]!;
      const q = pts[j]!;
      const room = inset(n.screen);

      if (Math.abs(q.x - p.x) > 0.5) return;
      if (Math.abs(p.y - n.y) < 0.5 && !room.drawn.above) p.y += room.above;
      else if (Math.abs(p.y - (n.y + n.h)) < 0.5 && !room.drawn.below) p.y -= room.below;
    };

    end(0, 1, e.from);
    end(pts.length - 1, pts.length - 2, e.to);

    return { ...e, pts };
  });
};
