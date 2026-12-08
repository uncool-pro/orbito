/**
 * Right-angle routing for the flows diagram: pure geometry, no React and no DOM.
 *
 * A route leaves a card straight out of a side, ends straight into a side, and in between turns only at right angles,
 * never through another card. It is found on the grid made by the cards' own edges (every card grown by a margin) and
 * the middle of every gap between them, with a small cost for every turn, so a straight run wins when there is one.
 */

export type Pt = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };
export type Side = 'l' | 'r' | 't' | 'b';
/** Where an arrow touches a card: the point on its edge, and the side it leaves or enters by. */
export type Port = Pt & { side: Side };
export type Obstacle = { id: string; r: Rect };

const EPS = 0.01;
const VEC: Record<Side, Pt> = { l: { x: -1, y: 0 }, r: { x: 1, y: 0 }, t: { x: 0, y: -1 }, b: { x: 0, y: 1 } };
const OPPOSITE: Record<Side, Side> = { l: 'r', r: 'l', t: 'b', b: 't' };
const SIDES: Side[] = ['l', 'r', 't', 'b'];

export const oppositeSide = (s: Side): Side => OPPOSITE[s];
export const sideVector = (s: Side): Pt => VEC[s];

/** True when two rectangles share area, each grown by `margin` first (a negative margin shrinks them). */
export const rectsOverlap = (a: Rect, b: Rect, margin = 0): boolean =>
  a.x - margin < b.x + b.w + margin &&
  b.x - margin < a.x + a.w + margin &&
  a.y - margin < b.y + b.h + margin &&
  b.y - margin < a.y + a.h + margin;

export const growRect = (r: Rect, by: number): Rect => ({ x: r.x - by, y: r.y - by, w: r.w + 2 * by, h: r.h + 2 * by });

/** True when the straight horizontal or vertical segment passes through the inside of the rectangle. */
export const segmentHitsRect = (p: Pt, q: Pt, r: Rect): boolean => {
  const x1 = Math.min(p.x, q.x);
  const x2 = Math.max(p.x, q.x);
  const y1 = Math.min(p.y, q.y);
  const y2 = Math.max(p.y, q.y);

  return x2 > r.x + EPS && x1 < r.x + r.w - EPS && y2 > r.y + EPS && y1 < r.y + r.h - EPS;
};

export const pathLength = (pts: Pt[]): number =>
  pts.slice(1).reduce((n, p, i) => n + Math.abs(p.x - pts[i]!.x) + Math.abs(p.y - pts[i]!.y), 0);

/** Drops points that sit on a straight line between their neighbours, and repeated points. */
export const simplify = (pts: Pt[]): Pt[] => {
  const out: Pt[] = [];

  for (const p of pts) {
    const last = out[out.length - 1];

    if (last && Math.abs(last.x - p.x) < EPS && Math.abs(last.y - p.y) < EPS) continue;
    out.push({ x: p.x, y: p.y });
  }
  for (let i = 1; i < out.length - 1; ) {
    const a = out[i - 1]!;
    const b = out[i]!;
    const c = out[i + 1]!;
    const straight =
      (Math.abs(a.x - b.x) < EPS && Math.abs(b.x - c.x) < EPS) ||
      (Math.abs(a.y - b.y) < EPS && Math.abs(b.y - c.y) < EPS);

    if (straight) out.splice(i, 1);
    else i++;
  }

  return out;
};

/** The point on a side of a card, `offset` px from the middle of that side (along it). */
export const portOn = (r: Rect, side: Side, offset = 0): Port => {
  if (side === 'l') return { x: r.x, y: r.y + r.h / 2 + offset, side };
  if (side === 'r') return { x: r.x + r.w, y: r.y + r.h / 2 + offset, side };
  if (side === 't') return { x: r.x + r.w / 2 + offset, y: r.y, side };

  return { x: r.x + r.w / 2 + offset, y: r.y + r.h, side };
};

export type RouteOptions = {
  from: Port;
  to: Port;
  /** Every card an arrow must not cross, with the ids of the two it joins (those are left out of the straight-line shortcut only). */
  obstacles: Obstacle[];
  ends: [string, string];
  /** How far from a card an arrow keeps (default 12; it is also the length of the straight stub out of a card). */
  margin?: number;
  /** Areas that are allowed but costly to cross (the field of another feature), with a cost multiplier. */
  soft?: { r: Rect; weight: number }[];
  /** Grid segments already used by other arrows: reusing one costs extra, so parallel arrows part. */
  used?: Set<string>;
  /** Cost of one turn (default 24). */
  bend?: number;
};

/** The route and its cost, or `null` when no right-angle route exists. */
export type Routed = { pts: Pt[]; cost: number };

const key = (x: number, y: number, x2: number, y2: number) =>
  x < x2 || (x === x2 && y < y2) ? `${x},${y}|${x2},${y2}` : `${x2},${y2}|${x},${y}`;

class Heap {
  private a: [number, number][] = [];

  get size() {
    return this.a.length;
  }

  push(f: number, v: number) {
    const a = this.a;

    a.push([f, v]);
    let i = a.length - 1;

    while (i > 0) {
      const p = (i - 1) >> 1;

      if (a[p]![0] <= a[i]![0]) break;
      [a[p], a[i]] = [a[i]!, a[p]!];
      i = p;
    }
  }

  pop(): [number, number] {
    const a = this.a;
    const top = a[0]!;
    const last = a.pop()!;

    if (a.length) {
      a[0] = last;
      let i = 0;

      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;

        if (l < a.length && a[l]![0] < a[m]![0]) m = l;
        if (r < a.length && a[r]![0] < a[m]![0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i]!, a[m]!];
        i = m;
      }
    }

    return top;
  }
}

const uniqueSorted = (values: number[]): number[] => {
  const sorted = [...values].sort((a, b) => a - b);
  const out: number[] = [];

  for (const v of sorted) if (!out.length || v - out[out.length - 1]! > EPS) out.push(v);

  return out;
};

/** Grid lines: every grown edge, the middle of every roomy gap between two lines, and a line well outside everything. */
const lines = (edges: number[], extra: number[]): number[] => {
  const base = uniqueSorted([...edges, ...extra]);
  const withMids = [...base];

  for (let i = 1; i < base.length; i++) if (base[i]! - base[i - 1]! >= 20) withMids.push((base[i]! + base[i - 1]!) / 2);
  withMids.push(base[0]! - 40, base[base.length - 1]! + 40);

  return uniqueSorted(withMids);
};

const insideAny = (x: number, y: number, rects: Rect[]): boolean =>
  rects.some((r) => x > r.x + EPS && x < r.x + r.w - EPS && y > r.y + EPS && y < r.y + r.h - EPS);

/**
 * Finds a right-angle route from one port to another around the obstacles. Straight when the two ports face each other
 * and nothing is between them; otherwise the cheapest route on the grid (length plus a price per turn).
 */
export const routeOrtho = (o: RouteOptions): Routed | null => {
  const m = o.margin ?? 12;
  const bend = o.bend ?? 24;
  const { from, to } = o;

  // a straight shortcut: the ports line up and face each other, and no other card is in the way
  const aligned =
    (Math.abs(from.x - to.x) < EPS && from.side === 'b' && to.side === 't' && to.y >= from.y) ||
    (Math.abs(from.x - to.x) < EPS && from.side === 't' && to.side === 'b' && to.y <= from.y) ||
    (Math.abs(from.y - to.y) < EPS && from.side === 'r' && to.side === 'l' && to.x >= from.x) ||
    (Math.abs(from.y - to.y) < EPS && from.side === 'l' && to.side === 'r' && to.x <= from.x);

  if (aligned) {
    const others = o.obstacles.filter((b) => b.id !== o.ends[0] && b.id !== o.ends[1]);

    if (!others.some((b) => segmentHitsRect(from, to, b.r))) return { pts: [from, to], cost: pathLength([from, to]) };
  }

  const grown = o.obstacles.map((b) => growRect(b.r, m));
  const sv = VEC[from.side];
  const tv = VEC[to.side];
  const s: Pt = { x: from.x + sv.x * m, y: from.y + sv.y * m };
  const e: Pt = { x: to.x + tv.x * m, y: to.y + tv.y * m };
  const xs = lines(
    grown.flatMap((r) => [r.x, r.x + r.w]),
    [s.x, e.x, from.x, to.x],
  );
  const ys = lines(
    grown.flatMap((r) => [r.y, r.y + r.h]),
    [s.y, e.y, from.y, to.y],
  );
  const nx = xs.length;
  const xi = new Map(xs.map((v, i) => [v, i]));
  const yi = new Map(ys.map((v, i) => [v, i]));
  const near = (map: Map<number, number>, list: number[], v: number) => {
    const hit = map.get(v);

    if (hit !== undefined) return hit;
    let best = 0;

    for (let i = 1; i < list.length; i++) if (Math.abs(list[i]! - v) < Math.abs(list[best]! - v)) best = i;

    return best;
  };
  const si = near(xi, xs, s.x);
  const sj = near(yi, ys, s.y);
  const ei = near(xi, xs, e.x);
  const ej = near(yi, ys, e.y);
  const goalDir = OPPOSITE[to.side];
  const dirs = SIDES;
  const dist = new Map<number, number>();
  const prev = new Map<number, number>();
  const heap = new Heap();
  const state = (i: number, j: number, d: number) => (j * nx + i) * 4 + d;
  const startDir = dirs.indexOf(from.side);
  const goalDirIx = dirs.indexOf(goalDir);
  const h = (i: number, j: number) => Math.abs(xs[i]! - xs[ei]!) + Math.abs(ys[j]! - ys[ej]!);
  const blockedCache = new Map<string, number>();
  // the multiplier of a grid segment: 0 = blocked, otherwise its cost per px
  const weight = (x1: number, y1: number, x2: number, y2: number): number => {
    const k = `${x1},${y1}|${x2},${y2}`;
    const hit = blockedCache.get(k);

    if (hit !== undefined) return hit;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    let w = insideAny(mx, my, grown) ? 0 : 1;

    if (w && o.soft) for (const sft of o.soft) if (insideAny(mx, my, [sft.r])) w = Math.max(w, sft.weight);
    blockedCache.set(k, w);

    return w;
  };

  dist.set(state(si, sj, startDir), 0);
  heap.push(h(si, sj), state(si, sj, startDir));
  let found = -1;

  while (heap.size) {
    const [, cur] = heap.pop();
    const d = cur % 4;
    const cell = (cur - d) / 4;
    const i = cell % nx;
    const j = (cell - i) / nx;
    const g = dist.get(cur)!;

    if (i === ei && j === ej && d === goalDirIx) {
      found = cur;
      break;
    }
    for (let nd = 0; nd < 4; nd++) {
      const v = VEC[dirs[nd]!];
      const back = VEC[dirs[d]!];

      if (v.x === -back.x && v.y === -back.y) continue;
      const ni = i + v.x;
      const nj = j + v.y;

      if (ni < 0 || nj < 0 || ni >= nx || nj >= ys.length) continue;
      const x1 = xs[i]!;
      const y1 = ys[j]!;
      const x2 = xs[ni]!;
      const y2 = ys[nj]!;
      const w = weight(x1, y1, x2, y2);

      if (w === 0) continue;
      const len = Math.abs(x2 - x1) + Math.abs(y2 - y1);
      const reuse = o.used?.has(key(x1, y1, x2, y2)) ? 25 : 0;
      const ng = g + len * w + (nd === d ? 0 : bend) + reuse;
      const ns = state(ni, nj, nd);

      if (ng < (dist.get(ns) ?? Infinity)) {
        dist.set(ns, ng);
        prev.set(ns, cur);
        heap.push(ng + h(ni, nj), ns);
      }
    }
  }
  if (found < 0) return null;

  const pts: Pt[] = [];

  for (let cur: number | undefined = found; cur !== undefined; cur = prev.get(cur)) {
    const d = cur % 4;
    const cell = (cur - d) / 4;
    const i = cell % nx;

    pts.push({ x: xs[i]!, y: ys[(cell - i) / nx]! });
  }
  pts.reverse();
  // the stubs sit exactly on the grid lines, the ports on the card: join them with straight runs
  const full = simplify([from, ...(pts.length ? pts : [s]), to]);

  // keep the route made of right angles only
  for (let i = 1; i < full.length; i++) {
    const a = full[i - 1]!;
    const b = full[i]!;

    if (Math.abs(a.x - b.x) > EPS && Math.abs(a.y - b.y) > EPS) full.splice(i, 0, { x: b.x, y: a.y });
  }
  const cost = dist.get(found)!;

  for (let i = 1; i < full.length; i++) o.used?.add(key(full[i - 1]!.x, full[i - 1]!.y, full[i]!.x, full[i]!.y));

  return { pts: simplify(full), cost };
};

/** Right-angled path through the points, corners rounded (radius `r`, never more than half a segment). */
export const roundedPath = (pts: Pt[], r = 10): string => {
  if (pts.length < 2) return '';
  let d = `M${pts[0]!.x} ${pts[0]!.y}`;

  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i - 1]!;
    const c = pts[i]!;
    const n = pts[i + 1]!;
    const inLen = Math.hypot(c.x - p.x, c.y - p.y) || 1;
    const outLen = Math.hypot(n.x - c.x, n.y - c.y) || 1;
    const rr = Math.min(r, inLen / 2, outLen / 2);

    d += ` L${c.x - ((c.x - p.x) / inLen) * rr} ${c.y - ((c.y - p.y) / inLen) * rr}`;
    d += ` Q${c.x} ${c.y} ${c.x + ((n.x - c.x) / outLen) * rr} ${c.y + ((n.y - c.y) / outLen) * rr}`;
  }
  const last = pts[pts.length - 1]!;

  return `${d} L${last.x} ${last.y}`;
};

/**
 * The two strokes of the open arrowhead at the end of a path: 7 px long and 9 px wide, fixed in size, so it never
 * grows with the line. Returns the three points of the chevron (one arm, the tip, the other arm).
 */
export const chevron = (pts: Pt[]): [Pt, Pt, Pt] => {
  const tip = pts[pts.length - 1]!;
  const from = pts[pts.length - 2] ?? tip;
  const len = Math.hypot(tip.x - from.x, tip.y - from.y) || 1;
  const ux = (tip.x - from.x) / len;
  const uy = (tip.y - from.y) / len;
  const arm = (s: number): Pt => ({ x: tip.x - ux * 7 - uy * 4.5 * s, y: tip.y - uy * 7 + ux * 4.5 * s });

  return [arm(1), tip, arm(-1)];
};
