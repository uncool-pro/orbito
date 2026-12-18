/**
 * The features of a diagram as fields: what each one shows (its cards, its arrows, its ways into other features), each
 * laid out on its own, then placed on the page (columns by how they lead into each other, wrapped into rows; the loose
 * ones below), and drawn in the diagram's coordinates. Pure functions, in the order `buildDiagram` runs them.
 */
import type { Obstacle, Pt, Rect } from './diagram-route.ts';
import type { CrossLink, GEdge, GNode, Group, Structure } from './diagram-structure.ts';
import { layoutFeature } from './diagram-place.ts';
import type { Local } from './diagram-place.ts';
import { cardsTop, CROSS_LABEL_ROOM, FIELD_GAP, headWidth, labelW, LOOSE_ROWS_GAP } from './diagram-units.ts';
import type { Ctx } from './diagram-units.ts';
import type { DiagramField, DiagramLevel, DiagramNode, DiagramShow, Size } from './diagram.ts';

// the order arrows are routed in (`GEdge.ord`): a feature's own arrows first (their order in the flows, below 1000),
// then the ways out to another feature, then the arrows between fields; each block is far above the one before it
const EXIT_ORD = 1000;
const CROSS_ORD = 2000;

/** What one feature shows: its cards and arrows that are not hidden, and its arrows into other fields (on a page). */
export type Shown = { g: Group; nodes: GNode[]; edges: GEdge[]; cross: GEdge[] };
/** What the "Show" filter counts in one feature, hidden or not, and how many ways it has into other features. */
type Tally = { states: number; loops: number; errors: number; other: number; screens: number };

/** What a feature has, whatever is hidden: its states, loops, errors and the screens it draws live. */
export const countOf = (g: Group) => {
  const states = [...g.nodes.values()].filter((n) => n.group === 'states').length;
  const loops =
    [...g.nodes.values()].filter((n) => n.group === 'loops').length + g.edges.filter((e) => e.kind === 'loop').length;
  const errors = [...g.nodes.values()].filter((n) => n.group === 'errors').length;

  return { states, loops, errors, screens: [...g.nodes.values()].filter((n) => n.kind === 'step' && !n.ref).length };
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** `3 screens`, and on a feature's own diagram `· 1 state · 1 loop`. */
export const metaOf = (g: Group, level: DiagramLevel) => {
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

/**
 * What one feature shows: its cards and arrows the filter does not hide, and its ways into other features: cards on a
 * feature's own diagram, arrows between fields on the page (one per pair of screens).
 */
export const showFeature = (
  g: Group,
  structure: Pick<Structure, 'groups'>,
  level: DiagramLevel,
  show: DiagramShow,
): { shown: Shown; tally: Tally } => {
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
        ord: EXIT_ORD + exitEdges.length,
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
        ord: CROSS_ORD + crossEdges.length,
      });
    }
  }
  const visibleNode = (q: GNode) => !q.group || show[q.group];
  const nodes = [...g.nodes.values(), ...exitNodes].filter(visibleNode);
  const ids = new Set(nodes.map((q) => q.id));
  const edges = [...g.edges, ...exitEdges].filter(
    (e) => ids.has(e.from) && ids.has(e.to) && (!e.group || show[e.group]),
  );

  return {
    shown: { g, nodes, edges, cross: crossEdges },
    tally: { states: n.states, loops: n.loops, errors: n.errors, other: others.size, screens: n.screens },
  };
};

/** One feature laid out on its own: its cards from the top left of its cards area, and the size of its field. */
export type Placement = Shown & {
  local: Local;
  w: number;
  h: number;
  headW: number;
  /** The size every card of this feature is placed in. */
  cell: Size;
};

/**
 * The cell the cards of one feature are placed in: its biggest card, so every gap is measured in the same unit. The small
 * cards of screens drawn elsewhere do not set it, unless the feature has nothing else.
 */
const cellOf = (nodes: GNode[], sizeOf: (n: GNode) => Size, fallback: Size): Size => {
  const cards = nodes.filter((n) => n.kind !== 'exit');
  const own = cards.filter((n) => !n.ref);
  const sizes = (own.length ? own : cards).map(sizeOf);

  return sizes.length
    ? { w: Math.max(...sizes.map((q) => q.w)), h: Math.max(...sizes.map((q) => q.h)) }
    : { w: fallback.w, h: fallback.h };
};

/** One feature laid out in its field: its cards moved to start at 0, 0, the field as big as its cards and its name. */
export const placeFeature = (
  shown: Shown,
  c: Ctx,
  sizeOf: (n: GNode) => Size,
  fallback: Size,
  meta: string,
): Placement => {
  const { g, nodes, edges } = shown;
  const S = c.S;
  const cell = cellOf(nodes, sizeOf, fallback);
  const laid = layoutFeature(g, nodes, edges, c, cell);
  const rs = [...laid.rects.values()];
  const minX = Math.min(0, ...rs.map((r) => r.x));
  const minY = Math.min(0, ...rs.map((r) => r.y));
  const rects = new Map([...laid.rects].map(([id, r]) => [id, { ...r, x: r.x - minX, y: r.y - minY }]));
  const local: Local = { ...laid, rects, channels: new Map([...laid.channels].map(([id, y]) => [id, y - minY])) };
  const cw = Math.max(0, ...[...rects.values()].map((r) => r.x + r.w));
  const ch = Math.max(0, ...[...rects.values()].map((r) => r.y + r.h));
  const headW = headWidth(c, g.name, meta);

  return {
    ...shown,
    local,
    // the field holds its cards, and its name card with what the view draws beside it
    w: Math.max(S.pad * 2 + cw, S.pad * 2 + headW + c.headBeside),
    h: S.pad + S.headH + S.headGap + ch + S.pad,
    headW,
    cell,
  };
};

/** An arrow between two fields: from the feature it leaves (`from`, an index into the groups) to the one it enters. */
export type CrossShown = { from: number; to: number; e: GEdge };

/**
 * Where each field goes on a page (its top left, in the order of `placements`). Features that lead into each other stand
 * in columns, left to right in the order the ways lead (a way back moves nothing), and the columns wrap into rows: the
 * fewest rows that keep the page within its proportion (else the closest to it). The features that lead nowhere follow
 * in rows below, each row as wide as the columns (at least `rowWidth`).
 */
export const arrangePage = (placements: readonly Placement[], crossShown: readonly CrossShown[], c: Ctx): Pt[] => {
  const S = c.S;
  const at = new Map<Placement, Pt>();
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
  const gapX = Math.max(FIELD_GAP * unit, maxLabel + CROSS_LABEL_ROOM);
  const gapY = S.fieldGap;
  const cols = new Map<number, Placement[]>();

  for (const p of placements)
    if (linked.has(p.g.index)) cols.set(rank.get(p.g.index) ?? 0, [...(cols.get(rank.get(p.g.index) ?? 0) ?? []), p]);
  const columns = [...cols.keys()].sort((a, b) => a - b).map((r) => cols.get(r)!);
  const colW = columns.map((col) => Math.max(...col.map((p) => p.w)));
  const colH = columns.map((col) => col.reduce((acc, p) => acc + p.h, 0) + (col.length - 1) * gapY);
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
        at.set(p, { x, y });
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
  let ly = gridH ? gridH + gapY + LOOSE_ROWS_GAP : S.out;
  let rowH = 0;

  for (const p of loose) {
    if (lx > S.out && lx + p.w > S.out + target) {
      lx = S.out;
      ly += rowH + gapY;
      rowH = 0;
    }
    at.set(p, { x: lx, y: ly });
    lx += p.w + gapX * 0.5;
    rowH = Math.max(rowH, p.h);
  }

  return placements.map((p) => at.get(p) ?? { x: 0, y: 0 });
};

/** The fields and cards in the diagram's coordinates, and what the arrows are routed around. */
export type Drawn = {
  fields: DiagramField[];
  nodes: DiagramNode[];
  /** Each card's rectangle and field, by id. */
  rect: Map<string, Rect>;
  field: Map<string, string>;
  /** The name cards of the fields: arrows go round them like round cards. */
  heads: Obstacle[];
};

/**
 * Every field and card where it is drawn. Each card keeps its own size, at the top left of its cell: the titles of a row
 * stay on one line. The small card of a screen drawn elsewhere is as wide as the cell, as high as an exit card, in the
 * middle of the cell's height.
 */
export const drawFeatures = (
  placements: readonly Placement[],
  origins: readonly Pt[],
  c: Ctx,
  sizeOf: (n: GNode) => Size,
  metaFor: (g: Group) => string,
  hueOf: (g: Group) => DiagramField['hue'],
): Drawn => {
  const S = c.S;
  const out: Drawn = { fields: [], nodes: [], rect: new Map(), field: new Map(), heads: [] };

  placements.forEach((p, i) => {
    const { x: ox, y: oy } = origins[i]!;
    const key = p.g.key;
    const hue = hueOf(p.g);
    const head: Rect = { x: ox + S.pad, y: oy + S.pad, w: p.headW, h: S.headH };
    const ex = ox + S.pad;
    const ey = cardsTop(oy, S);

    out.fields.push({
      key,
      name: p.g.name,
      hue,
      x: ox,
      y: oy,
      w: p.w,
      h: p.h,
      head,
      meta: metaFor(p.g),
      flows: p.g.flows.map((f) => f.key),
    });
    out.heads.push({ id: `head:${key}`, r: head });
    for (const n of p.nodes) {
      const r0 = p.local.rects.get(n.id);

      if (!r0) continue;
      const own = n.ref ? { w: p.cell.w, h: Math.min(p.cell.h, c.exit.h) } : sizeOf(n);
      const dy = n.ref ? Math.round((p.cell.h - own.h) / 2) : 0;
      const r = { x: r0.x + ex, y: r0.y + ey + dy, w: own.w, h: own.h };

      out.rect.set(n.id, r);
      out.field.set(n.id, key);
      out.nodes.push({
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

  return out;
};
