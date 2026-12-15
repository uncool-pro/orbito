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
// the same four directions by index, for the inner loop of the search: a step in x and y, and the way back
const STEP_X = [-1, 1, 0, 0];
const STEP_Y = [0, 0, -1, 1];
const BACK = [1, 0, 3, 2];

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
  used?: UsedSegments;
  /** Cost of one turn (default 24). */
  bend?: number;
  /** Give up (`null`) once it is sure the route costs this much or more: when only a cheaper route than one in hand is wanted. */
  limit?: number;
};

/** The route and its cost, or `null` when no right-angle route exists. */
export type Routed = { pts: Pt[]; cost: number };

/**
 * The straight stretches other arrows already take, so a new arrow pays to share one and parallel arrows part. Kept by
 * their end points (in either order) in nested maps of numbers: asking costs no text built per step of the search.
 */
export class UsedSegments {
  private readonly at = new Map<number, Map<number, Map<number, Set<number>>>>();

  add(x: number, y: number, x2: number, y2: number) {
    const [a, b, c, d] = x < x2 || (x === x2 && y < y2) ? [x, y, x2, y2] : [x2, y2, x, y];
    const byY = this.at.get(a) ?? this.at.set(a, new Map()).get(a)!;
    const byX2 = byY.get(b) ?? byY.set(b, new Map()).get(b)!;
    const ys = byX2.get(c) ?? byX2.set(c, new Set()).get(c)!;

    ys.add(d);
  }

  has(x: number, y: number, x2: number, y2: number): boolean {
    const [a, b, c, d] = x < x2 || (x === x2 && y < y2) ? [x, y, x2, y2] : [x2, y2, x, y];

    return !!this.at.get(a)?.get(b)?.get(c)?.has(d);
  }

  clone(): UsedSegments {
    const copy = new UsedSegments();

    for (const [a, byY] of this.at)
      for (const [b, byX2] of byY) for (const [c, ys] of byX2) for (const d of ys) copy.add(a, b, c, d);

    return copy;
  }
}

/**
 * Which rectangles hold a point, or come near a rectangle, answered from a grid of buckets instead of asking every
 * rectangle: a route asks for every step of its search, and a page has hundreds of cards. The answers are the same as
 * testing each rectangle in turn, in the order the rectangles were given.
 */
const BIG = 64;

export class RectIndex {
  private readonly buckets = new Map<number, number[]>();
  /** Rectangles that would fill more than `BIG` buckets (a feature's whole field): asked every time instead. */
  private readonly big: number[] = [];
  private readonly rects: readonly Rect[];
  private readonly size: number;

  constructor(rects: readonly Rect[], size = 96) {
    this.rects = rects;
    this.size = size;
    rects.forEach((r, i) => this.insert(r, i));
  }

  private cell(v: number) {
    return Math.floor(v / this.size);
  }

  private static key(bx: number, by: number) {
    return (bx + 1_000_000) * 2_000_003 + (by + 1_000_000);
  }

  private insert(r: Rect, i: number) {
    if ((this.cell(r.x + r.w) - this.cell(r.x) + 1) * (this.cell(r.y + r.h) - this.cell(r.y) + 1) > BIG) {
      this.big.push(i);

      return;
    }
    for (let bx = this.cell(r.x); bx <= this.cell(r.x + r.w); bx++)
      for (let by = this.cell(r.y); by <= this.cell(r.y + r.h); by++) {
        const k = RectIndex.key(bx, by);
        const list = this.buckets.get(k);

        if (list) list.push(i);
        else this.buckets.set(k, [i]);
      }
  }

  /** The indexes of the rectangles that hold the point strictly inside (not on an edge), in the order they were given. */
  containing(x: number, y: number): number[] {
    const list = this.buckets.get(RectIndex.key(this.cell(x), this.cell(y)));
    const found = list ? list.filter((i) => inside(x, y, this.rects[i]!)) : [];

    if (!this.big.length) return found;
    for (const i of this.big) if (inside(x, y, this.rects[i]!)) found.push(i);

    return found.sort((a, b) => a - b);
  }

  /** The indexes of the rectangles that may meet `q` grown by `margin` (a superset: test each), in the order given. */
  near(q: Rect, margin = 0): number[] {
    const out = new Set<number>(this.big);

    for (let bx = this.cell(q.x - margin); bx <= this.cell(q.x + q.w + margin); bx++)
      for (let by = this.cell(q.y - margin); by <= this.cell(q.y + q.h + margin); by++)
        for (const i of this.buckets.get(RectIndex.key(bx, by)) ?? []) out.add(i);

    return [...out].sort((a, b) => a - b);
  }
}

type Prepared = {
  grown: Rect[];
  index: RectIndex;
  /** The grown edges, sorted and without repeats: every search starts its grid lines from these. */
  edgesX: number[];
  edgesY: number[];
};

/** The grown obstacles of one list of cards and their index, made once per list (a diagram routes every arrow on it). */
const prepared = new WeakMap<readonly Obstacle[], Map<number, Prepared>>();
const prepare = (obstacles: readonly Obstacle[], margin: number): Prepared => {
  const byMargin = prepared.get(obstacles) ?? prepared.set(obstacles, new Map()).get(obstacles)!;
  let hit = byMargin.get(margin);

  if (!hit) {
    const grown = obstacles.map((b) => growRect(b.r, margin));

    hit = {
      grown,
      index: new RectIndex(grown),
      edgesX: uniqueSorted(grown.flatMap((r) => [r.x, r.x + r.w])),
      edgesY: uniqueSorted(grown.flatMap((r) => [r.y, r.y + r.h])),
    };
    byMargin.set(margin, hit);
  }

  return hit;
};

/** The index of one list of soft areas, made once per list (every arrow of a diagram is routed with the same one). */
const softIndexes = new WeakMap<readonly { r: Rect }[], RectIndex>();
const softIndexOf = (soft: readonly { r: Rect }[]): RectIndex =>
  softIndexes.get(soft) ?? softIndexes.set(soft, new RectIndex(soft.map((s) => s.r))).get(soft)!;

/** A binary min-heap of (priority, state), in two flat arrays: no pair is allocated per push. */
class Heap {
  private readonly f: number[] = [];
  private readonly v: number[] = [];

  get size() {
    return this.f.length;
  }

  private swap(i: number, j: number) {
    const { f, v } = this;
    const tf = f[i]!;
    const tv = v[i]!;

    f[i] = f[j]!;
    v[i] = v[j]!;
    f[j] = tf;
    v[j] = tv;
  }

  push(priority: number, state: number) {
    const { f, v } = this;

    f.push(priority);
    v.push(state);
    let i = f.length - 1;

    while (i > 0) {
      const p = (i - 1) >> 1;

      if (f[p]! <= f[i]!) break;
      this.swap(p, i);
      i = p;
    }
  }

  /** The lowest priority on the heap. */
  peek(): number {
    return this.f[0]!;
  }

  /** Takes the state with the lowest priority off the heap. */
  pop(): number {
    const { f, v } = this;
    const top = v[0]!;
    const lastF = f.pop()!;
    const lastV = v.pop()!;

    if (f.length) {
      f[0] = lastF;
      v[0] = lastV;
      let i = 0;

      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;

        if (l < f.length && f[l]! < f[m]!) m = l;
        if (r < f.length && f[r]! < f[m]!) m = r;
        if (m === i) break;
        this.swap(m, i);
        i = m;
      }
    }

    return top;
  }
}

/**
 * The working memory of a search, kept between searches: a page routes hundreds of arrows, each on a grid of thousands of
 * points, and clearing or allocating that every time costs more than the search. A slot counts only when its stamp is
 * the current search's.
 */
const work = {
  gen: 0,
  stamp: new Uint32Array(0),
  dist: new Float64Array(0),
  prev: new Int32Array(0),
  wStamp: new Uint32Array(0),
  weight: new Float64Array(0),
};
const startWork = (states: number) => {
  if (work.stamp.length < states || work.gen >= 0xfffffff0) {
    const n = Math.max(states, work.stamp.length * 2);

    work.stamp = new Uint32Array(n);
    work.dist = new Float64Array(n);
    work.prev = new Int32Array(n);
    work.wStamp = new Uint32Array(n);
    work.weight = new Float64Array(n);
    work.gen = 0;
  }
  work.gen++;

  return work;
};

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

function inside(x: number, y: number, r: Rect): boolean {
  return x > r.x + EPS && x < r.x + r.w - EPS && y > r.y + EPS && y < r.y + r.h - EPS;
}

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

  const prep = prepare(o.obstacles, m);
  const { index } = prep;
  const sv = VEC[from.side];
  const tv = VEC[to.side];
  const s: Pt = { x: from.x + sv.x * m, y: from.y + sv.y * m };
  const e: Pt = { x: to.x + tv.x * m, y: to.y + tv.y * m };
  // a stub inside another card's margin can neither leave nor be reached (every step out of it ends inside that card):
  // say so at once instead of searching the whole grid to find out
  const same = Math.abs(s.x - e.x) < EPS && Math.abs(s.y - e.y) < EPS;

  if (!same && (index.containing(s.x, s.y).length || index.containing(e.x, e.y).length)) return null;

  return search(o, { ...prep, s, e, bend });
};

type Grid = Prepared & {
  /** The stubs out of the two cards. */
  s: Pt;
  e: Pt;
  bend: number;
};

/** The cheapest route on the grid of the cards' grown edges (A*: length, a price per turn, the cost of soft areas). */
const search = (o: RouteOptions, { index, edgesX, edgesY, s, e, bend }: Grid): Routed | null => {
  const { from, to } = o;
  // the edges come without repeats already: dropping repeats again after adding the ends gives the same lines
  const xs = lines(edgesX, [s.x, e.x, from.x, to.x]);
  const ys = lines(edgesY, [s.y, e.y, from.y, to.y]);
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
  const { gen, stamp, dist, prev, wStamp, weight: wCache } = startWork(nx * ys.length * 4);
  const heap = new Heap();
  const state = (i: number, j: number, d: number) => (j * nx + i) * 4 + d;
  const startDir = dirs.indexOf(from.side);
  const goalDirIx = dirs.indexOf(goalDir);
  const h = (i: number, j: number) => Math.abs(xs[i]! - xs[ei]!) + Math.abs(ys[j]! - ys[ej]!);
  const soft = o.soft ?? [];
  const softIndex = soft.length > 8 ? softIndexOf(soft) : null;
  // the multiplier of the grid segment from cell `a` to its neighbour `b`: 0 = blocked, otherwise its cost per px
  const weight = (a: number, b: number, x1: number, y1: number, x2: number, y2: number): number => {
    const k = Math.min(a, b) * 2 + (y1 === y2 ? 0 : 1);

    if (wStamp[k] === gen) return wCache[k]!;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    let w = index.containing(mx, my).length ? 0 : 1;

    if (w && softIndex) for (const i of softIndex.containing(mx, my)) w = Math.max(w, soft[i]!.weight);
    else if (w) for (const s of soft) if (inside(mx, my, s.r)) w = Math.max(w, s.weight);
    wStamp[k] = gen;
    wCache[k] = w;

    return w;
  };

  const start = state(si, sj, startDir);

  stamp[start] = gen;
  dist[start] = 0;
  prev[start] = -1;
  heap.push(h(si, sj), start);
  let found = -1;

  while (heap.size) {
    if (o.limit !== undefined && heap.peek() >= o.limit) break;
    const cur = heap.pop();
    const d = cur % 4;
    const cell = (cur - d) / 4;
    const i = cell % nx;
    const j = (cell - i) / nx;
    const g = dist[cur]!;

    if (i === ei && j === ej && d === goalDirIx) {
      found = cur;
      break;
    }
    for (let nd = 0; nd < 4; nd++) {
      if (nd === BACK[d]) continue;
      const ni = i + STEP_X[nd]!;
      const nj = j + STEP_Y[nd]!;

      if (ni < 0 || nj < 0 || ni >= nx || nj >= ys.length) continue;
      const x1 = xs[i]!;
      const y1 = ys[j]!;
      const x2 = xs[ni]!;
      const y2 = ys[nj]!;
      const w = weight(j * nx + i, nj * nx + ni, x1, y1, x2, y2);

      if (w === 0) continue;
      const len = Math.abs(x2 - x1) + Math.abs(y2 - y1);
      const reuse = o.used?.has(x1, y1, x2, y2) ? 25 : 0;
      const ng = g + len * w + (nd === d ? 0 : bend) + reuse;
      const ns = state(ni, nj, nd);

      if (stamp[ns] !== gen || ng < dist[ns]!) {
        stamp[ns] = gen;
        dist[ns] = ng;
        prev[ns] = cur;
        heap.push(ng + h(ni, nj), ns);
      }
    }
  }
  if (found < 0) return null;

  const pts: Pt[] = [];

  for (let cur = found; cur >= 0; cur = prev[cur]!) {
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
  const cost = dist[found]!;

  for (let i = 1; i < full.length; i++) o.used?.add(full[i - 1]!.x, full[i - 1]!.y, full[i]!.x, full[i]!.y);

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
