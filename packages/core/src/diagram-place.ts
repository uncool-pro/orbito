/**
 * The layout of one feature, in its own coordinates: the main path in rows, the states under their step, the branches
 * below the row they leave from, channels above a row for the arrows that skip or return along it, the cards that lead
 * into other features, and the layout hints. Pure functions, in the order `layoutFeature` runs them: each reads the cards
 * placed so far and returns the ones it places.
 */
import { rectsOverlap } from './diagram-route.ts';
import type { Rect } from './diagram-route.ts';
import type { Size } from './diagram.ts';
import type { Branch, GEdge, GNode, Group } from './diagram-structure.ts';
import {
  CARD_MARGIN,
  HINT_ROW_GAP,
  LABEL_MARGIN,
  LANE_AIR,
  LANE_BASE,
  LANE_LABELLED,
  LOOSE,
  NORMAL,
  SETTLE_TRIES,
  STATES_AIR,
  TIGHT,
  labelW,
  shownLabel,
} from './diagram-units.ts';
import type { Ctx } from './diagram-units.ts';

/** A feature laid out in its own coordinates (the top left of its cards at 0, 0 or below). */
export type Local = {
  rects: Map<string, Rect>;
  /** Channel arrows above a row: edge id → lane and the row (index into rowTops). */
  lanes: Map<string, { lane: number; row: number }>;
  rowTops: number[];
  lanePitch: number[];
  laneOffset: number[];
  /** Screens whose layout hint was left out: the cell it names would put the card (or its states) over another. */
  blocked: string[];
};

/** A card and where it is. */
export type Placed = { id: string; r: Rect };
/** The cards placed so far, in the order they were placed: what a phase reads and never changes. */
export type Cells = { readonly rects: ReadonlyMap<string, Rect>; readonly placed: readonly Placed[] };

const EMPTY: Cells = { rects: new Map(), placed: [] };

/** The cells with more cards placed (a card placed again moves). */
export const withPlaced = (cells: Cells, more: readonly Placed[]): Cells => {
  if (!more.length) return cells;
  const rects = new Map(cells.rects);

  for (const p of more) rects.set(p.id, p.r);

  return { rects, placed: [...cells.placed, ...more] };
};

/** A branch as the cards draw it: the ids of its cards (a screen another feature draws is its small card). */
type BranchIds = Omit<Branch, 'ids' | 'from' | 'to'> & { ids: string[]; from?: string; to?: string };

/** What every phase of one feature's layout reads: the feature, its visible cards and arrows, and its measures. */
export type FeatureFacts = {
  c: Ctx;
  /** The cell every card of the feature is placed in: its biggest card. Its width is the unit of every gap. */
  cell: Size;
  g: Group;
  nodes: GNode[];
  edges: GEdge[];
  branches: BranchIds[];
  visible: Set<string>;
  byId: Map<string, GNode>;
  /** An arrow by its two ends. */
  edgeOf: (from: string, to: string) => GEdge | undefined;
  statesOf: (id: string) => GNode[];
  idOf: (screen: string) => string;
  /** A gap of `k` card widths (a wide card counts as at most `unitMax`). */
  gap: (k: number) => number;
  /** The room an arrow's label needs between two cards: its capsule and a margin on either side. */
  need: (e: GEdge | undefined) => number;
};

export const featureFacts = (g: Group, nodes: GNode[], edges: GEdge[], c: Ctx, cell: Size): FeatureFacts => {
  // the structure names screens; a node is its screen, or the small card of one another feature draws
  const idOf = (screen: string) => g.nodes.get(screen)?.id ?? screen;
  const edgeOf = new Map(edges.map((e) => [`${e.from}\u0000${e.to}`, e]));
  const stateLists = new Map<string, GNode[]>();

  for (const n of nodes)
    if (n.kind === 'state' && n.of) stateLists.set(idOf(n.of), [...(stateLists.get(idOf(n.of)) ?? []), n]);

  return {
    c,
    cell,
    g,
    nodes,
    edges,
    branches: g.branches.map((b) => ({
      ...b,
      ids: b.ids.map(idOf),
      from: b.from === undefined ? undefined : idOf(b.from),
      to: b.to === undefined ? undefined : idOf(b.to),
    })),
    visible: new Set(nodes.map((n) => n.id)),
    byId: new Map(nodes.map((n) => [n.id, n])),
    edgeOf: (from, to) => edgeOf.get(`${from}\u0000${to}`),
    statesOf: (id) => stateLists.get(id) ?? [],
    idOf,
    gap: (k) => k * Math.min(cell.w, c.S.unitMax),
    need: (e) => {
      const w = e ? labelW(c, shownLabel(c, e), e.wait) : 0;

      return w ? w + 2 * LABEL_MARGIN : 0;
    },
  };
};

/** The width of the states under a card, side by side. */
const statesWidth = (f: FeatureFacts, n: GNode) => {
  const k = Math.min(f.statesOf(n.id).length, f.g.perRow);

  return k ? k * f.cell.w + (k - 1) * f.gap(TIGHT) : 0;
};

/** A card next to a branch or a loop: the gaps beside it are roomier. */
const branching = (f: FeatureFacts, n: GNode) =>
  f.branches.some((b) => (b.from === n.id || b.to === n.id) && b.ids.some((id) => f.visible.has(id))) ||
  f.nodes.some((s) => s.of !== undefined && f.idOf(s.of) === n.id && s.group === 'loops') ||
  f.edges.some((e) => e.kind === 'loop' && (e.from === n.id || e.to === n.id));

/** Where a card of size w × h goes at `y` or below: pushed under every card in its way. */
export const settle = (cells: Cells, x: number, w: number, y: number, h: number, vgap: number): number => {
  let cy = y;

  for (let guard = 0; guard < SETTLE_TRIES; guard++) {
    const hit = cells.placed.find((p) => rectsOverlap({ x, y: cy, w, h }, p.r, CARD_MARGIN));

    if (!hit) return cy;
    cy = hit.r.y + hit.r.h + vgap;
  }

  return cy;
};

/** The states under a card placed at `r`, side by side, `perRow` a row. */
export const statesUnder = (f: FeatureFacts, owner: GNode, r: Rect): Placed[] => {
  const { w: W, h: H } = f.cell;
  const { S } = f.c;

  return f.statesOf(owner.id).map((s, i) => {
    const col = i % f.g.perRow;
    const row = Math.floor(i / f.g.perRow);
    const labelled = f.need(f.edgeOf(owner.id, s.id)) ? S.stateGapLabelled : S.stateGap;
    const y = r.y + r.h + labelled + row * (H + S.stateGap);

    return { id: s.id, r: { x: r.x + col * (W + f.gap(TIGHT)), y, w: W, h: H } };
  });
};

/** The main path in rows of `wrap` steps. */
export const rowsOf = (f: FeatureFacts): GNode[][] => {
  const rows: GNode[][] = [];
  const steps = f.nodes.filter((n) => n.step);

  for (let i = 0; i < steps.length; i += f.g.wrap) rows.push(steps.slice(i, i + f.g.wrap));

  return rows;
};

/**
 * The arrows that skip or return along a row go in channels above it: each in the lowest lane its span leaves free, the
 * shortest first. Says how much room the channels take above the row, and how far apart their lanes are.
 */
export const channelsOf = (
  f: FeatureFacts,
  row: GNode[],
): { lanes: Map<string, number>; reserve: number; pitch: number; offset: number } => {
  const idxs = new Map(row.map((n, i) => [n.id, i]));
  const channel = f.edges.filter(
    (e) => idxs.has(e.from) && idxs.has(e.to) && !(e.kind === 'next' && idxs.get(e.to)! === idxs.get(e.from)! + 1),
  );
  const labelled = channel.some((e) => shownLabel(f.c, e));
  const pitch = labelled ? LANE_LABELLED : LANE_BASE;
  const offset = labelled ? f.c.S.laneTopLabelled : f.c.S.laneTop;
  const taken: { lo: number; hi: number }[][] = [];
  const lanes = new Map<string, number>();

  for (const e of [...channel].sort(
    (p, q) => Math.abs(idxs.get(p.to)! - idxs.get(p.from)!) - Math.abs(idxs.get(q.to)! - idxs.get(q.from)!),
  )) {
    const lo = Math.min(idxs.get(e.from)!, idxs.get(e.to)!);
    const hi = Math.max(idxs.get(e.from)!, idxs.get(e.to)!);
    let lane = 0;

    while ((taken[lane] ?? []).some((t) => lo <= t.hi && hi >= t.lo)) lane++;
    taken[lane] = [...(taken[lane] ?? []), { lo, hi }];
    lanes.set(e.id, lane);
  }

  return { lanes, reserve: channel.length ? offset + (taken.length - 1) * pitch + LANE_AIR : 0, pitch, offset };
};

/** The x of each step of a row: tight in a plain run, roomier at a branch or a loop, never less than a label plus margins. */
export const stepsAlong = (f: FeatureFacts, row: GNode[]): Map<string, number> => {
  const W = f.cell.w;
  const xOf = new Map<string, number>();
  let x = 0;

  row.forEach((n, i) => {
    xOf.set(n.id, x);
    const nxt = row[i + 1];

    if (nxt) {
      const base = branching(f, n) || branching(f, nxt) ? f.gap(LOOSE) : f.gap(NORMAL);
      const g1 = Math.max(base, f.need(f.edgeOf(n.id, nxt.id)));
      const extent = Math.max(W, statesWidth(f, n));

      x += Math.max(W + g1, extent + Math.max(f.gap(TIGHT), g1 * 0.5 + STATES_AIR));
    }
  });

  return xOf;
};

/** The lowest edge of the cards placed at `y` or below, and never above `floor`. */
const bottomFrom = (cells: Cells, y: number, floor: number) =>
  Math.max(...cells.placed.filter((p) => p.r.y >= y - 1).map((p) => p.r.y + p.r.h), floor);

/**
 * The branches that leave from (or rejoin at) a step of this row, or a branch already placed in it, one line below the
 * row: under the step they leave from, else in the first column of the row where they fit. `done` are the branches
 * placed already (in earlier rows); the ones placed here are added to it in the answer.
 */
export const branchesBelow = (
  f: FeatureFacts,
  row: GNode[],
  y: number,
  xOf: ReadonlyMap<string, number>,
  start: Cells,
  done: ReadonlySet<BranchIds>,
): { placed: Placed[]; done: Set<BranchIds>; bottom: number } => {
  const { w: W, h: H } = f.cell;
  const { S } = f.c;
  const band = new Set(row.map((n) => n.id));
  const placedNow: Placed[] = [];
  const doneNow = new Set(done);
  let cells = start;
  let bottom = bottomFrom(cells, y, y + H);

  for (let progress = true; progress; ) {
    progress = false;
    for (const b of f.branches) {
      if (doneNow.has(b)) continue;
      const anchor = b.from ?? b.to;

      if (!anchor || !band.has(anchor)) continue;
      doneNow.add(b);
      progress = true;
      const ids = b.ids.filter((id) => f.visible.has(id));

      if (!ids.length) continue;
      const widths = ids.map((_, k) =>
        k < ids.length - 1 ? W + Math.max(f.gap(NORMAL), f.need(f.edgeOf(ids[k]!, ids[k + 1]!))) : W,
      );
      const total = widths.reduce((acc, w) => acc + w, 0);
      const ar = cells.rects.get(anchor)!;
      // leaving: starts under the step; only rejoining: ends under it
      const free = statesWidth(f, f.byId.get(anchor)!);
      const startX = b.from ? ar.x : ar.x - (total - W);
      const vgap = S.bandGap;
      const baseY = y + H + vgap;
      // the first column of this row where the branch fits on the first line below it: under its step, else under the next steps
      const cols = [
        startX,
        ...row.map((n) => xOf.get(n.id)!).filter((x) => x > startX),
        ...row
          .map((n) => xOf.get(n.id)!)
          .filter((x) => x < startX)
          .reverse(),
      ];
      const free2 = cols.find(
        (x) => !cells.placed.some((p) => rectsOverlap({ x, y: baseY, w: total, h: H }, p.r, CARD_MARGIN)),
      );
      const sx = b.from && free ? startX : (free2 ?? startX);
      const top = settle(cells, sx, total, baseY, H, vgap);
      const line: Placed[] = [];
      let bx = sx;

      ids.forEach((id, k) => {
        line.push({ id, r: { x: bx, y: top, w: W, h: H } });
        band.add(id);
        bx += widths[k]!;
      });
      cells = withPlaced(cells, line);
      const under = line.flatMap((p) => statesUnder(f, f.byId.get(p.id)!, p.r));

      cells = withPlaced(cells, under);
      placedNow.push(...line, ...under);
      bottom = Math.max(bottom, bottomFrom(cells, top, Number.NEGATIVE_INFINITY));
    }
  }

  return { placed: placedNow, done: doneNow, bottom };
};

/** What has no place after the rows (a branch whose anchor is hidden): below everything else, one under another. */
export const leftoversBelow = (f: FeatureFacts, start: Cells): Placed[] => {
  const { w: W, h: H } = f.cell;
  const { S } = f.c;
  const out: Placed[] = [];
  let cells = start;

  for (const n of f.nodes.filter((q) => q.kind !== 'exit' && !cells.rects.has(q.id))) {
    const y = settle(cells, 0, W, Math.max(0, ...cells.placed.map((p) => p.r.y + p.r.h)) + S.bandGap, H, S.bandGap);
    const p = { id: n.id, r: { x: 0, y, w: W, h: H } };

    cells = withPlaced(cells, [p]);
    out.push(p);
  }

  return out;
};

/** The ways into other features: a card to the right of the card it leaves from, else below it. */
export const exitsBeside = (f: FeatureFacts, start: Cells): Placed[] => {
  const { h: H } = f.cell;
  const { S } = f.c;
  const { w: EW, h: EH } = f.c.exit;
  const out: Placed[] = [];
  let cells = start;

  for (const n of f.nodes.filter((q) => q.kind === 'exit')) {
    const src = cells.rects.get(n.from!);

    if (!src) continue;
    const lw = f.need(f.edgeOf(n.from!, n.id));
    const rightX = src.x + src.w + Math.max(f.gap(LOOSE), lw);
    const clearRight =
      !cells.placed.some(
        (p) => p.id !== n.from && rectsOverlap({ x: rightX, y: src.y, w: EW, h: EH }, p.r, CARD_MARGIN),
      ) &&
      !cells.placed.some(
        (p) => p.id !== n.from && Math.abs(p.r.y - src.y) < H && p.r.x > src.x + src.w - 1 && p.r.x < rightX + EW,
      );
    let p: Placed;

    if (clearRight) p = { id: n.id, r: { x: rightX, y: src.y, w: EW, h: EH } };
    else {
      const vgap = Math.max(S.stateGap, lw ? S.stateGapLabelled : 0);
      const y = settle(cells, src.x, EW, src.y + src.h + vgap, EH, vgap);

      p = { id: n.id, r: { x: src.x, y, w: EW, h: EH } };
    }
    cells = withPlaced(cells, [p]);
    out.push(p);
  }

  return out;
};

/**
 * The layout hints: a screen at a cell of the grid (columns a card and a plain gap apart, rows from the top of the main
 * path), its states with it. A cell that would put them over another card is left out (`blocked`), never drawn on top.
 */
export const hintsApplied = (
  f: FeatureFacts,
  rects: ReadonlyMap<string, Rect>,
  mainTop: number,
): { rects: Map<string, Rect>; blocked: string[] } => {
  const { w: W, h: H } = f.cell;
  const colPitch = W + f.gap(NORMAL);
  const rowPitch = H + HINT_ROW_GAP;
  const out = new Map(rects);
  const blocked: string[] = [];

  for (const [screen, cell] of Object.entries(f.g.place)) {
    const id = f.idOf(screen);
    const r = out.get(id);

    if (!r) continue;
    const dx = (cell.col !== undefined ? cell.col * colPitch : r.x) - r.x;
    const dy = (cell.row !== undefined ? mainTop + cell.row * rowPitch : r.y) - r.y;
    const moving = new Set([id, ...f.statesOf(id).map((s) => s.id)].filter((x) => out.has(x)));
    const moved = [...moving].map((x) => {
      const q = out.get(x)!;

      return [x, { ...q, x: q.x + dx, y: q.y + dy }] as const;
    });
    const over = moved.some(([, q]) => [...out].some(([o, p]) => !moving.has(o) && rectsOverlap(q, p, CARD_MARGIN)));

    if (over) blocked.push(screen);
    else for (const [x, q] of moved) out.set(x, q);
  }

  return { rects: out, blocked };
};

/** One feature laid out in its own coordinates: rows with their channels, states and branches, then the rest. */
export const layoutFeature = (g: Group, nodes: GNode[], edges: GEdge[], c: Ctx, cell: Size): Local => {
  const f = featureFacts(g, nodes, edges, c, cell);
  const { S } = c;
  const { w: W, h: H } = cell;
  const lanes = new Map<string, { lane: number; row: number }>();
  const rowTops: number[] = [];
  const lanePitch: number[] = [];
  const laneOffset: number[] = [];
  let cells = EMPTY;
  let done: ReadonlySet<BranchIds> = new Set();
  let bandTop = 0;

  rowsOf(f).forEach((row, r) => {
    const channels = channelsOf(f, row);

    for (const [id, lane] of channels.lanes) lanes.set(id, { lane, row: r });
    const y = bandTop + channels.reserve;

    rowTops[r] = y;
    lanePitch[r] = channels.pitch;
    laneOffset[r] = channels.offset;
    const xOf = stepsAlong(f, row);
    const steps = row.map((n) => ({ id: n.id, r: { x: xOf.get(n.id)!, y, w: W, h: H } }));

    cells = withPlaced(cells, steps);
    cells = withPlaced(
      cells,
      steps.flatMap((p, i) => statesUnder(f, row[i]!, p.r)),
    );
    const below = branchesBelow(f, row, y, xOf, cells, done);

    cells = withPlaced(cells, below.placed);
    done = below.done;
    bandTop = below.bottom + S.bandGap;
  });
  // steps are always there, so the rows cover them; the rest (a branch whose anchor is not a step of a row) goes below
  cells = withPlaced(cells, leftoversBelow(f, cells));
  cells = withPlaced(cells, exitsBeside(f, cells));
  const hinted = hintsApplied(f, cells.rects, rowTops[0] ?? 0);

  return { rects: hinted.rects, lanes, rowTops, lanePitch, laneOffset, blocked: hinted.blocked };
};
