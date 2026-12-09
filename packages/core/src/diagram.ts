/**
 * The flows diagram: a feature drawn the way a product designer draws it. Pure functions, no React and no DOM.
 *
 * What goes in is structure, not coordinates: the flows of a page (screens in order, `path`, optional `states` and
 * `layout` hints), the links the probe found in the screens, and the names of the screens. What comes out is a laid-out
 * diagram: fields (one per feature), cards, right-angle arrows with their labels, counts for the filter, and warnings
 * when the structure no longer matches the project.
 *
 * The layout is a sensible default computed from the structure, with general rules as goals rather than fixed
 * coordinates (a card width W is the unit): the main path runs in one row (wrapping past `layout.wrap` steps); states
 * hang under their step; an alternative flow is a branch one row lower that leaves the main path where it first shares
 * a screen and rejoins where it shares a later one; a negative flow is an error branch; loops run in a channel above
 * the row, never across cards; ways into other features are dark cards at the end of a row (or arrows between fields on
 * the page). There is more room next to branches and loops than in a plain run, and never less than a label plus
 * margins. `layout` hints written by Claude move single things; `checkDiagram` (diagram-check.ts) says whether the
 * result is readable.
 *
 * The flows of one page that share a screen are one feature: each screen is drawn once, the first happy flow is the
 * main path. Flows that share nothing are separate features.
 */
import { portOn, rectsOverlap, routeOrtho, segmentHitsRect, UsedSegments } from './diagram-route.ts';
import type { Obstacle, Pt, Rect, Side } from './diagram-route.ts';
import { layoutFeature } from './diagram-place.ts';
import { buildStructure } from './diagram-structure.ts';
import type { CrossLink, GEdge, GNode, Group } from './diagram-structure.ts';
import { FIELD_GAP, headWidth, LANE_BASE, labelW, shownLabel } from './diagram-units.ts';
import type { Ctx } from './diagram-units.ts';
import type { Local } from './diagram-place.ts';
import type { LinkMap } from './links.ts';
import type { Flow, Page } from './model.ts';

export type { Pt, Rect } from './diagram-route.ts';
export { chevron, roundedPath } from './diagram-route.ts';

/** What the "Show" filter can hide. The main path and its steps are always there. */
export type FilterGroup = 'states' | 'loops' | 'errors' | 'other';
export type DiagramShow = Record<FilterGroup, boolean>;

/** The page starts quiet (no loops, no errors); one feature shows loops too. */
export const SHOW_PAGE: DiagramShow = { states: true, loops: false, errors: false, other: true };
export const SHOW_FEATURE: DiagramShow = { states: true, loops: true, errors: false, other: true };

/** The feature colours, in order; a feature takes the next one. */
export const FEATURE_HUES = ['teal', 'orange', 'mustard', 'rose', 'blue'] as const;

export type DiagramLevel = 'page' | 'feature';

/** Card size per level: the card width W is the unit every gap is measured in. */
export const DIAGRAM_CARD = { page: { w: 136, h: 42 }, feature: { w: 156, h: 46 } } as const;

export type Size = { w: number; h: number };

/**
 * The distances that do not follow the card width, in px: around the diagram, inside a field, between rows. The Flows
 * view uses `DIAGRAM_SPACE`; the board, whose cards are live screens with their own interface above and below them,
 * passes roomier ones.
 */
export type DiagramSpace = {
  /** Room around the whole diagram for arrows that go round it. */
  out: number;
  /** Inside a field, around its cards. */
  pad: number;
  /** The dark card with the feature's name, and the room under it. */
  headH: number;
  headGap: number;
  /** The size of the head's text, as a multiple of the diagram's (13 px). */
  headText: number;
  /** A step and the state under it (about one line of title apart), and the same with a label on the arrow between. */
  stateGap: number;
  stateGapLabelled: number;
  /** Between the bands of a wrapped path, and above a branch row. */
  bandGap: number;
  /** From the top of a row to the first channel above it, without and with labels on the channel's arrows. */
  laneTop: number;
  laneTopLabelled: number;
  /** Between fields one above the other on a page. */
  fieldGap: number;
  /** How wide a row of features that lead nowhere grows before the next one starts. */
  rowWidth: number;
  /**
   * The widest the page may be for its height: features that lead into each other stand in columns, left to right, and
   * the columns wrap into rows past this proportion (width over height), as text wraps.
   */
  aspect: number;
  /** The most a card's width counts as the unit of the gaps: wide cards (a web page) still sit close in a plain run. */
  unitMax: number;
  /** A label's capsule: its height and the size of its text, as a multiple of the diagram's (12 px). */
  labelH: number;
  labelText: number;
};

export const DIAGRAM_SPACE: DiagramSpace = {
  out: 48,
  pad: 20,
  headH: 40,
  headGap: 20,
  headText: 1,
  stateGap: 28,
  stateGapLabelled: 54,
  bandGap: 56,
  laneTop: 14,
  laneTopLabelled: 22,
  fieldGap: 64,
  rowWidth: 1300,
  aspect: 1.6,
  unitMax: Number.POSITIVE_INFINITY,
  labelH: 22,
  labelText: 1,
};

/**
 * What the cards are. By default the Flows view's small named cards, one size per level. The board passes its live
 * screens: each screen's own size (a phone and a web page differ), where in a screen each link starts, and its spacing.
 */
export type DiagramCards = {
  /** The size of a screen's card. */
  size: (screen: string) => Size;
  /** The size of a card that leads into another feature. */
  exit: Size;
  /**
   * Where the link from `from` to `to` starts in the card of `from`, from the card's top-left corner: an arrow then
   * starts on the card's edge right beside it. Nothing: the arrow starts where the layout finds room.
   */
  anchor?: (from: string, to: string) => Pt | undefined;
  space?: Partial<DiagramSpace>;
  /** `all`: every arrow carries its label, on a page too (the board). By default a page labels only the ways between features. */
  labels?: 'all';
};

export type DiagramWarning = {
  kind: 'missing-screen' | 'bad-state' | 'unknown-hint' | 'blocked-hint' | 'unshown-link' | 'undrawn-link';
  /** `warning`: the structure no longer matches the project. `info`: something to know, nothing is wrong. */
  severity: 'warning' | 'info';
  message: string;
  flow?: string;
  screen?: string;
};

export type DiagramField = {
  key: string;
  name: string;
  hue: (typeof FEATURE_HUES)[number];
  x: number;
  y: number;
  w: number;
  h: number;
  /** The dark card with the feature's name, in diagram coordinates. */
  head: Rect;
  /** `3 screens`, and on a feature's own diagram `· 1 state · 1 loop`. */
  meta: string;
  /** Keys of the flows that make up this feature (the first is the main path). */
  flows: string[];
};

export type DiagramNode = {
  id: string;
  /** Screen id; for an exit card the id of the screen it leaves from. */
  screen: string;
  label: string;
  field: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'step' | 'state' | 'exit';
  tone: 'normal' | 'error';
  /** The small tag: `Empty`, `State`, `Error`, `Loop`. */
  tag?: string;
  group?: FilterGroup;
  /** Keys of the flows this screen is in. */
  flows: string[];
  /** For an exit card: the feature it leads to (open it with its `flowKey`). */
  exit?: { flowKey: string; name: string };
  /**
   * A screen another feature draws: this feature passes through it, so it keeps its place in the row (with its arrows),
   * but as a small card that points to the live one. `field` is the key of the feature that draws it.
   */
  ref?: { field: string; name: string };
};

export type DiagramEdgeKind = 'next' | 'state' | 'branch' | 'error' | 'loop' | 'cross' | 'exit';

export type DiagramEdge = {
  id: string;
  from: string;
  to: string;
  field: string;
  kind: DiagramEdgeKind;
  dashed: boolean;
  tone: 'normal' | 'error';
  /** The way: a right-angle polyline from the start dot to the tip of the arrowhead. */
  pts: Pt[];
  label?: string;
  labelRect?: Rect;
  /** The whole label, when the one drawn is shortened. */
  title?: string;
  /**
   * A way the screen takes by itself (a `<Transition on="auto">`): drawn with a clock, the label starting with the wait
   * when the screen gives one (`after`, in ms).
   */
  wait?: { after?: number };
  group?: FilterGroup;
  flows: string[];
};

export type Diagram = {
  w: number;
  h: number;
  fields: DiagramField[];
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  /** What each filter would show (all of it, whatever is hidden now), so a hidden kind keeps its count. */
  counts: Record<FilterGroup, number>;
  screens: number;
  warnings: DiagramWarning[];
  level: DiagramLevel;
};

export type DiagramInput = {
  /** The flows of one page. */
  flows: Flow[];
  /** The links the probe found; `null` while it runs (the structure is drawn without labels or ways out). */
  links: LinkMap | null;
  /** Navigation most screens repeat; links to it are not drawn. */
  shared?: Set<string>;
  exists: (id: string) => boolean;
  nameOf: (id: string) => string;
  /** True for a screen that is on a feature of another page: a link to it is not a missing piece of this one. */
  elsewhere?: (id: string) => boolean;
  /** Width in px of a text at 12 px, for the labels; a rough estimate by default. */
  measure?: (text: string) => number;
};

/**
 * The input for the diagram of one page: the one place it is put together, used by the board and by `orbito check flows`,
 * so they agree on what is a warning. A screen is "elsewhere" when any page of the project shows it, as a step or as a
 * state: a link to it is then not a missing piece of this page.
 */
export const diagramInputFor = (
  pages: readonly Page[],
  page: Page,
  env: Pick<DiagramInput, 'exists' | 'nameOf' | 'links' | 'shared' | 'measure'>,
): DiagramInput => {
  const onPages = new Set(
    pages.flatMap((p) => p.flows.flatMap((f) => [...f.screens, ...(f.states ?? []).map((s) => s.screen)])),
  );

  return { ...env, flows: page.flows, elsewhere: (id) => onPages.has(id) };
};

/** The flows of a page with the screens they declare as states taken out of the steps: what the flow graph (dead ends, unreachable screens) reads. */
export const flowsWithoutStates = (flows: Flow[]): Flow[] => {
  const states = new Set(flows.flatMap((f) => (f.states ?? []).map((s) => s.screen)));

  return flows.map((f) => ({ ...f, screens: f.screens.filter((id) => !states.has(id)) }));
};

export type DiagramOptions = {
  level: DiagramLevel;
  /** For `feature`: a flow of the feature to draw (any of its flows). Defaults to the first feature. */
  flowKey?: string;
  show?: Partial<DiagramShow>;
  /** The cards and their spacing: the Flows view's small cards when left out. */
  cards?: DiagramCards;
};

const estimate = (text: string) => text.length * 6.4;

const countOf = (g: Group) => {
  const states = [...g.nodes.values()].filter((n) => n.group === 'states').length;
  const loops =
    [...g.nodes.values()].filter((n) => n.group === 'loops').length + g.edges.filter((e) => e.kind === 'loop').length;
  const errors = [...g.nodes.values()].filter((n) => n.group === 'errors').length;

  return { states, loops, errors, screens: [...g.nodes.values()].filter((n) => n.kind === 'step' && !n.ref).length };
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

type Placement = {
  g: Group;
  nodes: GNode[];
  edges: GEdge[];
  local: Local;
  ox: number;
  oy: number;
  w: number;
  h: number;
  headW: number;
  /** The size every card of this feature is placed in. */
  cell: Size;
};

/** Draws the page (every feature as a field) or one feature, from the structure of its flows and the links found. */
export const buildDiagram = (input: DiagramInput, options: DiagramOptions): Diagram => {
  const level = options.level;
  const structure = buildStructure(input, level === 'feature' ? options.flowKey : undefined);
  const size = DIAGRAM_CARD[level];
  const cards = options.cards;
  const show: DiagramShow = { ...(level === 'page' ? SHOW_PAGE : SHOW_FEATURE), ...options.show };
  const S: DiagramSpace = { ...DIAGRAM_SPACE, ...cards?.space };
  const c: Ctx = {
    level,
    W: size.w,
    H: size.h,
    exit: cards?.exit ?? size,
    show,
    measure: input.measure ?? estimate,
    S,
    allLabels: cards?.labels === 'all',
  };
  /** The card of a node: its screen's own size, an exit card's, or the level's one size. */
  const sizeOf = (n: GNode): Size => (n.kind === 'exit' ? c.exit : (cards?.size(n.screen) ?? size));
  /** The cell the cards of one feature are placed in: its biggest card, so every gap is measured in the same unit. */
  const cellOf = (nodes: GNode[]): Size => {
    const cards2 = nodes.filter((n) => n.kind !== 'exit');
    // the small cards of screens drawn elsewhere do not set it, unless the feature has nothing else
    const own = cards2.filter((n) => !n.ref);
    const sizes = (own.length ? own : cards2).map(sizeOf);

    return sizes.length
      ? { w: Math.max(...sizes.map((q) => q.w)), h: Math.max(...sizes.map((q) => q.h)) }
      : { w: size.w, h: size.h };
  };
  let groups = structure.groups;

  if (level === 'feature') {
    const pick = groups.find((g) => g.flows.some((f) => f.key === options.flowKey)) ?? groups[0];

    groups = pick ? [pick] : [];
  }
  const counts: Diagram['counts'] = { states: 0, loops: 0, errors: 0, other: 0 };
  let screens = 0;
  const visibleNode = (n: GNode) => !n.group || show[n.group];

  // ways into other features: cards on a feature's own diagram, arrows between fields on the page
  type Prepared = { g: Group; nodes: GNode[]; edges: GEdge[]; cross: GEdge[] };
  const prepared: Prepared[] = groups.map((g) => {
    const n = countOf(g);
    const others = new Map<string, CrossLink>();
    const crossEdges: GEdge[] = [];
    const exitNodes: GNode[] = [];
    const exitEdges: GEdge[] = [];

    for (const x of g.cross) {
      const target = structure.groups[x.target]!;
      // on the page, a feature that passes through this screen already draws the way on from its small card
      const mine = target.nodes.get(x.from);

      if (level === 'page' && mine?.ref && target.edges.some((e) => e.from === mine.id && e.target === x.to)) continue;

      if (level === 'feature') {
        const id = `exit:${x.from}:${target.key}`;

        if (others.has(id)) continue;
        others.set(id, x);
        exitNodes.push({
          id,
          screen: x.from,
          label: target.name,
          kind: 'exit',
          tone: 'normal',
          group: 'other',
          flows: new Set(),
          exit: { flowKey: target.key, name: target.name },
          from: x.from,
          order: 0,
        });
        exitEdges.push({
          id: `${x.from}>${id}`,
          from: x.from,
          to: id,
          target: x.to,
          kind: 'exit',
          label: x.label?.text,
          full: x.label?.full,
          wait: x.label?.wait,
          dashed: true,
          tone: 'normal',
          group: 'other',
          flows: new Set(),
          ord: 1000 + exitEdges.length,
        });
      } else {
        const id = `${x.from}>${x.to}`;

        if (others.has(id)) continue;
        others.set(id, x);
        crossEdges.push({
          id: `x:${id}`,
          from: x.from,
          to: x.to,
          target: x.to,
          kind: 'cross',
          label: x.label?.text,
          full: x.label?.full,
          wait: x.label?.wait,
          dashed: true,
          tone: 'normal',
          group: 'other',
          flows: new Set(),
          ord: 2000 + crossEdges.length,
        });
      }
    }
    counts.states += n.states;
    counts.loops += n.loops;
    counts.errors += n.errors;
    counts.other += others.size;
    screens += n.screens;
    const all = [...g.nodes.values(), ...exitNodes];
    const nodes = all.filter(visibleNode);
    const ids = new Set(nodes.map((q) => q.id));
    const edges = [...g.edges, ...exitEdges].filter(
      (e) => ids.has(e.from) && ids.has(e.to) && (!e.group || show[e.group]),
    );

    return { g, nodes, edges, cross: crossEdges };
  });

  const metaFor = (g: Group) => {
    const n = countOf(g);

    return level === 'page'
      ? plural(n.screens, 'screen')
      : [
          plural(n.screens, 'screen'),
          n.states ? plural(n.states, 'state') : '',
          n.loops ? plural(n.loops, 'loop') : '',
          n.errors ? plural(n.errors, 'error') : '',
        ]
          .filter(Boolean)
          .join(' · ');
  };

  // each feature on its own
  const placements: Placement[] = prepared.map(({ g, nodes, edges }) => {
    const cell = cellOf(nodes);
    const local = layoutFeature(g, nodes, edges, { ...c, W: cell.w, H: cell.h });
    const rs = [...local.rects.values()];
    const minX = Math.min(0, ...rs.map((r) => r.x));
    const minY = Math.min(0, ...rs.map((r) => r.y));

    for (const [id, r] of local.rects) local.rects.set(id, { ...r, x: r.x - minX, y: r.y - minY });
    local.rowTops = local.rowTops.map((t) => t - minY);
    const cw = Math.max(0, ...[...local.rects.values()].map((r) => r.x + r.w));
    const ch = Math.max(0, ...[...local.rects.values()].map((r) => r.y + r.h));
    const meta = metaFor(g);
    const headW = headWidth(c, g.name, meta);

    return {
      g,
      nodes,
      edges,
      local,
      ox: 0,
      oy: 0,
      w: Math.max(S.pad * 2 + cw, S.pad * 2 + headW),
      h: S.pad + S.headH + S.headGap + ch + S.pad,
      headW,
      cell,
    };
  });
  // features on the page: columns by how they lead into each other, the loose ones in rows below
  const allCross = prepared.flatMap((p) =>
    p.cross.map((e) => ({ from: p.g.index, to: structure.owner.get(e.to)!, e })),
  );
  const visibleIds = new Set(placements.flatMap((p) => p.nodes.map((n) => n.id)));
  const crossShown = allCross.filter((x) => visibleIds.has(x.e.from) && visibleIds.has(x.e.to));

  if (level === 'page') {
    const rank = new Map<number, number>();
    const state = new Map<number, 0 | 1 | 2>();
    const out = new Map<number, number[]>();

    for (const x of crossShown) out.set(x.from, [...(out.get(x.from) ?? []), x.to]);
    const forward = new Map<number, number[]>();
    const visit = (i: number) => {
      state.set(i, 1);
      for (const j of out.get(i) ?? []) {
        if (j === i) continue;
        if (state.get(j) === 1) continue; // a way back: it does not move anything
        forward.set(i, [...(forward.get(i) ?? []), j]);
        if (!state.get(j)) visit(j);
      }
      state.set(i, 2);
    };

    for (const p of placements) if (!state.get(p.g.index)) visit(p.g.index);
    const depth = (i: number): number => {
      const hit = rank.get(i);

      if (hit !== undefined) return hit;
      rank.set(i, 0);
      const incoming = [...forward].filter(([, to]) => to.includes(i)).map(([from]) => from);
      const r = incoming.length ? Math.max(...incoming.map(depth)) + 1 : 0;

      rank.set(i, r);

      return r;
    };

    placements.forEach((p) => depth(p.g.index));
    const linked = new Set(crossShown.flatMap((x) => [x.from, x.to]));
    const maxLabel = Math.max(0, ...crossShown.map((x) => labelW(c, x.e.label, x.e.wait)));
    // the unit is the widest card on the page
    const unit = Math.min(S.unitMax, Math.max(...placements.map((p) => p.cell.w)));
    const gapX = Math.max(FIELD_GAP * unit, maxLabel + 56);
    const gapY = S.fieldGap;
    const cols = new Map<number, Placement[]>();

    for (const p of placements)
      if (linked.has(p.g.index)) cols.set(rank.get(p.g.index) ?? 0, [...(cols.get(rank.get(p.g.index) ?? 0) ?? []), p]);
    const columns = [...cols.keys()].sort((a, b) => a - b).map((r) => cols.get(r)!);
    const colW = columns.map((col) => Math.max(...col.map((p) => p.w)));
    const colH = columns.map((col) => col.reduce((acc, p) => acc + p.h, 0) + (col.length - 1) * gapY);
    // the columns in rows: the fewest rows that keep the page within its proportion (else the closest to it)
    const split = (n: number): number[][] => {
      const total = colW.reduce((acc, w) => acc + w, 0) + (colW.length - 1) * gapX;
      const target = total / n;
      const rows: number[][] = [[]];
      let width = 0;

      colW.forEach((w, i) => {
        const row = rows.at(-1)!;

        if (row.length && width + gapX + w > target + 1 && rows.length < n) {
          rows.push([i]);
          width = w;
        } else {
          row.push(i);
          width += (row.length > 1 ? gapX : 0) + w;
        }
      });

      return rows;
    };
    const shape = (rows: number[][]) => {
      const w = Math.max(...rows.map((r) => r.reduce((acc, i) => acc + colW[i]!, 0) + (r.length - 1) * gapX));
      const h = rows.reduce((acc, r) => acc + Math.max(...r.map((i) => colH[i]!)), 0) + (rows.length - 1) * gapY;

      return w / Math.max(1, h);
    };
    let rows = split(1);

    for (let n = 2; n <= columns.length && shape(rows) > S.aspect; n++) {
      const next = split(n);

      if (Math.abs(shape(next) - S.aspect) < Math.abs(shape(rows) - S.aspect)) rows = next;
    }
    let y0 = S.out;
    let gridW = S.out;
    let gridH = 0;

    for (const row of columns.length ? rows : []) {
      let x = S.out;
      let rowBottom = y0;

      for (const i of row) {
        let y = y0;

        for (const p of columns[i]!) {
          p.ox = x;
          p.oy = y;
          y += p.h + gapY;
        }
        rowBottom = Math.max(rowBottom, y - gapY);
        x += colW[i]! + gapX;
      }
      gridW = Math.max(gridW, x - gapX);
      gridH = rowBottom;
      y0 = rowBottom + gapY;
    }
    const loose = placements.filter((p) => !linked.has(p.g.index));
    const target = Math.max(S.rowWidth, gridW - S.out);
    let lx = S.out;
    let ly = gridH ? gridH + gapY + 24 : S.out;
    let rowH = 0;

    for (const p of loose) {
      if (lx > S.out && lx + p.w > S.out + target) {
        lx = S.out;
        ly += rowH + gapY;
        rowH = 0;
      }
      p.ox = lx;
      p.oy = ly;
      lx += p.w + gapX * 0.5;
      rowH = Math.max(rowH, p.h);
    }
  } else if (placements[0]) {
    placements[0].ox = S.out;
    placements[0].oy = S.out;
  }

  // absolute cards, fields
  const nodeOut: DiagramNode[] = [];
  const fieldOut: DiagramField[] = [];
  const nodeRect = new Map<string, Rect>();
  const nodeField = new Map<string, string>();
  const heads: Obstacle[] = [];

  placements.forEach((p) => {
    const key = p.g.key;
    const hue = FEATURE_HUES[structure.groups.indexOf(p.g) % FEATURE_HUES.length]!;
    const head: Rect = { x: p.ox + S.pad, y: p.oy + S.pad, w: p.headW, h: S.headH };
    const ex = p.ox + S.pad;
    const ey = p.oy + S.pad + S.headH + S.headGap;

    fieldOut.push({
      key,
      name: p.g.name,
      hue,
      x: p.ox,
      y: p.oy,
      w: p.w,
      h: p.h,
      head,
      meta: metaFor(p.g),
      flows: p.g.flows.map((f) => f.key),
    });
    heads.push({ id: `head:${key}`, r: head });
    for (const n of p.nodes) {
      const r0 = p.local.rects.get(n.id);

      if (!r0) continue;
      // each card keeps its own size, at the top left of its cell: the titles of a row stay on one line. The small card of
      // a screen drawn elsewhere is as wide as the cell, as high as an exit card, in the middle of the cell's height
      const own = n.ref ? { w: p.cell.w, h: Math.min(p.cell.h, c.exit.h) } : sizeOf(n);
      const dy = n.ref ? Math.round((p.cell.h - own.h) / 2) : 0;
      const r = { x: r0.x + ex, y: r0.y + ey + dy, w: own.w, h: own.h };

      nodeRect.set(n.id, r);
      nodeField.set(n.id, key);
      nodeOut.push({
        id: n.id,
        screen: n.screen,
        label: n.label,
        field: key,
        ...r,
        kind: n.kind,
        tone: n.tone,
        tag: n.tag,
        group: n.group,
        flows: [...n.flows],
        exit: n.exit,
        ...(n.ref ? { ref: { field: n.ref.key, name: n.ref.name } } : {}),
      });
    }
  });

  // arrows
  const obstacles: Obstacle[] = [...nodeOut.map((n) => ({ id: n.id, r: nodeRect.get(n.id)! })), ...heads];
  const fieldRect = new Map(fieldOut.map((f) => [f.key, { x: f.x, y: f.y, w: f.w, h: f.h } as Rect]));
  const used = new UsedSegments();
  const routed: DiagramEdge[] = [];
  type Todo = { e: GEdge; p?: Placement; fromSide?: Side; toSide?: Side; channel?: { lane: number; row: number } };
  const todo: Todo[] = [];

  for (const p of placements) {
    for (const e of p.edges) {
      const ch = p.local.lanes.get(e.id);
      const a = nodeRect.get(e.from);
      const b = nodeRect.get(e.to);

      if (!a || !b) continue;
      const t: Todo = { e, p };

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
  }
  for (const x of crossShown) {
    const p = placements.find((q) => q.g.index === x.from)!;

    todo.push({ e: x.e, p });
  }
  todo.sort((a, b) => a.e.ord - b.e.ord);

  // ports on one side of one card are spread so arrows that share a side do not share a point
  const slots = new Map<string, number[]>();
  const fixed = new Map<string, { t: Todo; end: 'from' | 'to'; other: number }[]>();
  const sideKey = (id: string, side: Side) => `${id}|${side}`;

  for (const t of todo) {
    const a = nodeRect.get(t.e.from)!;
    const b = nodeRect.get(t.e.to)!;

    if (t.channel) {
      t.fromSide = 't';
      t.toSide = 't';
    }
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
  const offsets = new Map<Todo, { from: number; to: number }>();

  for (const [k, list] of fixed) {
    const [id, side] = k.split('|') as [string, Side];
    const r = nodeRect.get(id)!;
    const len = side === 't' || side === 'b' ? r.w : r.h;
    const lw = Math.max(0, ...list.map((q) => labelW(c, q.t.e.label, q.t.e.wait)));
    const want = list.length > 1 && lw ? Math.max(28, lw + 12) : 14;
    const spacing = list.length > 1 ? Math.min(want, (len - 28) / (list.length - 1)) : 0;
    const sorted = [...list].sort((p, q) => p.other - q.other || p.t.e.ord - q.t.e.ord);
    const used2: number[] = [];

    sorted.forEach((q, i) => {
      const off = (i - (sorted.length - 1) / 2) * spacing;
      const cur = offsets.get(q.t) ?? { from: 0, to: 0 };

      if (q.end === 'from') cur.from = off;
      else cur.to = off;
      offsets.set(q.t, cur);
      used2.push(off);
    });
    slots.set(k, used2);
  }
  /** A free point on a side of a card, as near to `near` (an offset from the middle) as it can be. */
  const takeSlot = (id: string, side: Side, near = 0): number => {
    const k = sideKey(id, side);
    const r = nodeRect.get(id)!;
    const limit = (side === 't' || side === 'b' ? r.w : r.h) / 2 - 14;
    const taken = slots.get(k) ?? [];

    for (let i = 0; i < 12; i++) {
      const off = near + (i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 14);

      if (Math.abs(off) > limit) continue;
      if (taken.every((t) => Math.abs(t - off) >= 12)) {
        slots.set(k, [...taken, off]);

        return off;
      }
    }

    return near;
  };

  // the board: an arrow starts on the edge of its card right beside the element that triggers it
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const startOffset = (e: GEdge, side: Side, otherwise: number): number => {
    const r = nodeRect.get(e.from);
    const at = r ? cards?.anchor?.(e.from, e.target) : undefined;

    if (!r || !at) return otherwise;

    return side === 'l' || side === 'r' ? clamp(at.y, 8, r.h - 8) - r.h / 2 : clamp(at.x, 8, r.w - 8) - r.w / 2;
  };
  /** An arrow that starts beside its element and is the only one into that side runs straight across when it can. */
  const endOffset = (t: Todo, start: number, otherwise: number): number => {
    const a = nodeRect.get(t.e.from)!;
    const b = nodeRect.get(t.e.to)!;
    const alone = (fixed.get(sideKey(t.e.to, t.toSide!)) ?? []).length === 1;

    if (!cards?.anchor || !alone || (t.fromSide !== 'r' && t.fromSide !== 'l')) return otherwise;
    const y = a.y + a.h / 2 + start;

    return y >= b.y + 12 && y <= b.y + b.h - 12 ? y - (b.y + b.h / 2) : otherwise;
  };

  // a label goes on a stretch of its arrow that has room, away from cards, from other arrows and from other labels
  const placedLabels: Rect[] = [];
  const segs = (pts: Pt[]) =>
    pts.slice(1).map((q, i) => ({ a: pts[i]!, b: q, len: Math.abs(q.x - pts[i]!.x) + Math.abs(q.y - pts[i]!.y) }));
  const labelEdge = (e: DiagramEdge) => {
    if (!e.label) return;
    const w = labelW(c, e.label, e.wait);
    const options2: Rect[] = [];
    const ordered = [...segs(e.pts)].sort((p, q) => q.len - p.len);

    for (const s of ordered) {
      const horizontal = Math.abs(s.a.y - s.b.y) < 0.5;
      const need2 = (horizontal ? w : S.labelH) + 16;

      if (s.len < need2) continue;
      for (const f of [0.5, 0.35, 0.65, 0.2, 0.8]) {
        if (f * s.len < need2 / 2 || (1 - f) * s.len < need2 / 2) continue;
        const mx = s.a.x + (s.b.x - s.a.x) * f;
        const my = s.a.y + (s.b.y - s.a.y) * f;

        options2.push({ x: mx - w / 2, y: my - S.labelH / 2, w, h: S.labelH });
      }
    }
    // beside a vertical stretch, when there is no room over it
    for (const s of ordered) {
      if (Math.abs(s.a.x - s.b.x) > 0.5 || s.len < S.labelH + 16) continue;
      const my = (s.a.y + s.b.y) / 2;

      options2.push(
        { x: s.a.x + 8, y: my - S.labelH / 2, w, h: S.labelH },
        { x: s.a.x - w - 8, y: my - S.labelH / 2, w, h: S.labelH },
      );
    }
    // last resort: any spot along the arrow, then beside it
    for (const s of ordered) {
      const horizontal = Math.abs(s.a.y - s.b.y) < 0.5;
      const half = (horizontal ? w : S.labelH) / 2;

      const roomy = s.len >= half * 2 + 16;

      for (let d = 8; d <= s.len - 8; d += 6) {
        const f = d / s.len;
        const mx = s.a.x + (s.b.x - s.a.x) * f;
        const my = s.a.y + (s.b.y - s.a.y) * f;

        if (roomy && d >= half + 8 && d <= s.len - half - 8)
          options2.push({ x: mx - w / 2, y: my - S.labelH / 2, w, h: S.labelH });
        if (horizontal) {
          options2.push(
            { x: mx - w / 2, y: my - S.labelH - 4, w, h: S.labelH },
            { x: mx - w / 2, y: my + 4, w, h: S.labelH },
          );
        }
      }
    }
    const clear = (r: Rect) =>
      !placedLabels.some((q) => rectsOverlap(r, q, 3)) &&
      !obstacles.some((o) => rectsOverlap(r, o.r, 2)) &&
      !routed.some((o) => o !== e && segs(o.pts).some((sg) => segmentHitsRect(sg.a, sg.b, r)));
    // no clear spot: the one that covers the least (a card worst, then another label, then an arrow)
    const cost = (r: Rect) =>
      obstacles.filter((o) => rectsOverlap(r, o.r, 2)).length * 4 +
      placedLabels.filter((q) => rectsOverlap(r, q, 3)).length * 3 +
      routed.filter((o) => o !== e && segs(o.pts).some((sg) => segmentHitsRect(sg.a, sg.b, r))).length;
    const pick =
      options2.find(clear) ??
      options2
        .slice(0, 80)
        .reduce<Rect | undefined>((best, r) => (!best || cost(r) < cost(best) ? r : best), undefined);

    if (pick) {
      e.labelRect = pick;
      placedLabels.push(pick);
    }
  };

  const place = (t: Todo): DiagramEdge | undefined => {
    const { e } = t;
    const a = nodeRect.get(e.from);
    const b = nodeRect.get(e.to);

    if (!a || !b) return undefined;
    const fa = nodeField.get(e.from)!;
    const fb = nodeField.get(e.to)!;
    // other fields cost a little to cross (labels are placed once every arrow is routed, so they are not here)
    const soft = [...fieldRect].filter(([k]) => k !== fa && k !== fb).map(([, r]) => ({ r, weight: 3 }));
    let pts: Pt[] | undefined;

    if (t.channel) {
      const row = t.channel.row;
      const p = t.p!;
      const top = (p.local.rowTops[row] ?? 0) + p.oy + S.pad + S.headH + S.headGap;
      const y = top - (p.local.laneOffset[row] ?? LANE_BASE) - t.channel.lane * (p.local.lanePitch[row] ?? LANE_BASE);
      const off = offsets.get(t) ?? { from: 0, to: 0 };
      const pa = portOn(a, 't', startOffset(e, 't', off.from));
      const pb = portOn(b, 't', off.to);

      pts = [pa, { x: pa.x, y }, { x: pb.x, y }, pb];
    } else if (t.fromSide && t.toSide) {
      const off = offsets.get(t) ?? { from: 0, to: 0 };
      // two cards that lead to each other (a step and its state, both ways): each arrow keeps its own lane, straight
      // across, rather than both starting beside their elements and sharing a stretch of line
      const both = todo.some((o) => o.e.from === e.to && o.e.to === e.from && o.fromSide === t.toSide);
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

    return {
      id: e.id,
      from: e.from,
      to: e.to,
      field: fa,
      kind: e.kind,
      dashed: e.dashed,
      tone: e.tone,
      pts,
      label: shownLabel(c, e),
      ...(shownLabel(c, e) && e.full ? { title: e.full } : {}),
      ...(shownLabel(c, e) && e.wait ? { wait: e.wait } : {}),
      group: e.group,
      flows: [...e.flows],
    };
  };

  for (const t of todo) {
    const r = place(t);

    if (!r) continue;
    routed.push(r);
  }
  // labels once every arrow is drawn: a label then finds a stretch no arrow crosses, a later arrow included
  // the arrows with the least room first: a short arrow has few spots, a long one finds another
  const room = (e: DiagramEdge) => Math.max(0, ...segs(e.pts).map((sg) => sg.len));

  for (const r of [...routed].sort((p, q) => room(p) - room(q))) labelEdge(r);

  // an arrow routed round the outside, or a label set beside it, may reach past the top or the left: the whole drawing
  // moves so that nothing starts before the margin (a view fits 0 to w, and would cut it)
  const labels = routed.flatMap((e) => (e.labelRect ? [e.labelRect] : []));
  const minX = Math.min(
    ...fieldOut.map((f) => f.x),
    ...routed.flatMap((e) => e.pts.map((q) => q.x)),
    ...labels.map((r) => r.x),
  );
  const minY = Math.min(
    ...fieldOut.map((f) => f.y),
    ...routed.flatMap((e) => e.pts.map((q) => q.y)),
    ...labels.map((r) => r.y),
  );
  const dx = Number.isFinite(minX) ? Math.max(0, S.out / 2 - minX) : 0;
  const dy = Number.isFinite(minY) ? Math.max(0, S.out / 2 - minY) : 0;

  if (dx || dy) {
    const move = (r: { x: number; y: number }) => {
      r.x += dx;
      r.y += dy;
    };

    for (const f of fieldOut) {
      move(f);
      move(f.head);
    }
    for (const n of nodeOut) move(n);
    for (const e of routed) {
      e.pts = e.pts.map((q) => ({ x: q.x + dx, y: q.y + dy }));
      if (e.labelRect) move(e.labelRect);
    }
  }
  const maxX = Math.max(
    0,
    ...fieldOut.map((f) => f.x + f.w),
    ...routed.flatMap((e) => e.pts.map((q) => q.x)),
    ...labels.map((r) => r.x + r.w),
  );
  const maxY = Math.max(
    0,
    ...fieldOut.map((f) => f.y + f.h),
    ...routed.flatMap((e) => e.pts.map((q) => q.y)),
    ...labels.map((r) => r.y + r.h),
  );

  return {
    w: maxX + S.out,
    h: maxY + S.out,
    fields: fieldOut,
    nodes: nodeOut,
    edges: routed,
    counts,
    screens,
    warnings: [
      ...structure.warnings,
      ...placements.flatMap((p) =>
        p.local.blocked.map(
          (screen): DiagramWarning => ({
            kind: 'blocked-hint',
            severity: 'info',
            screen,
            message: `${p.g.key}: the layout hint for "${screen}" would put it over another card, so it is drawn where the flow puts it`,
          }),
        ),
      ),
    ],
    level,
  };
};

/** The features of a page as the diagram groups them: one per happy flow, with the flows that branch off it. */
export const diagramFeatures = (input: DiagramInput): { key: string; name: string; flows: string[] }[] =>
  buildStructure(input).groups.map((g) => ({ key: g.key, name: g.name, flows: g.flows.map((f) => f.key) }));
