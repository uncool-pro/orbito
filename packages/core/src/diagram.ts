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
import { arrangePage, drawFeatures, metaOf, placeFeature, showFeature } from './diagram-arrange.ts';
import type { CrossShown } from './diagram-arrange.ts';
import { ontoCards, planEdges, routeEdges, spreadPorts } from './diagram-edges.ts';
import { placeLabels } from './diagram-labels.ts';
import type { Obstacle, Pt, Rect } from './diagram-route.ts';
import { buildStructure } from './diagram-structure.ts';
import type { GNode } from './diagram-structure.ts';
import { estimate, nameCard } from './diagram-units.ts';
import type { Ctx } from './diagram-units.ts';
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
  /**
   * Room kept above and below a screen's card for what is drawn around it (the board's version switch above, its tag
   * below), and whether the card draws it now. The card is laid out with that room, a link's start is measured from the
   * card itself, and an arrow that meets the card's top or bottom where nothing is drawn runs on to the card, never
   * ending in the empty room.
   */
  inset?: (screen: string) => { above: number; below: number; drawn: { above: boolean; below: boolean } };
  space?: Partial<DiagramSpace>;
  /** `all`: every arrow carries its label, on a page too (the board). By default a page labels only the ways between features. */
  labels?: 'all';
  /**
   * Room in px kept beside every feature's name card for what the view draws there (the board's work status and
   * handover stage): a field is never narrower than its name card and this, so they are never squeezed. Nothing: 0.
   */
  headBeside?: number;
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

/**
 * The diagram of a page or of one feature, in phases with small hand-offs, each a pure function of its own module:
 * the structure (`diagram-structure.ts`: features, steps, states, branches, arrows); what each feature shows and its
 * layout in its field (`diagram-arrange.ts`, `diagram-place.ts`); where the fields stand on the page; the arrows
 * (`diagram-edges.ts`, routed by `diagram-route.ts`); their labels (`diagram-labels.ts`); and the margin.
 */
export const buildDiagram = (input: DiagramInput, options: DiagramOptions): Diagram => {
  const level = options.level;
  const structure = buildStructure(input, level === 'feature' ? options.flowKey : undefined);
  const size = DIAGRAM_CARD[level];
  const cards = options.cards;
  const show: DiagramShow = { ...(level === 'page' ? SHOW_PAGE : SHOW_FEATURE), ...options.show };
  const S: DiagramSpace = { ...DIAGRAM_SPACE, ...cards?.space };
  const c: Ctx = {
    level,
    exit: cards?.exit ?? size,
    measure: input.measure ?? estimate,
    S,
    allLabels: cards?.labels === 'all',
    headBeside: Math.max(0, cards?.headBeside ?? 0),
  };
  /** A screen's card with the room around it for its interface. */
  const boxOf = (screen: string): Size => {
    const s = cards!.size(screen);
    const room = cards!.inset?.(screen);

    return room ? { w: s.w, h: room.above + s.h + room.below } : s;
  };
  /** The card of a node: its screen's own size, an exit card's, or a Flows card as wide as the screen's name. */
  const sizeOf = (n: GNode): Size =>
    n.kind === 'exit' ? c.exit : cards ? boxOf(n.screen) : nameCard(c, size, n.label);
  /** Where a link starts in its card, measured from the top of the card's box. */
  const inset = cards?.inset;
  const anchor =
    cards?.anchor &&
    (inset
      ? (from: string, to: string): Pt | undefined => {
          const p = cards.anchor!(from, to);

          return p && { x: p.x, y: p.y + inset(from).above };
        }
      : cards.anchor);
  const pick =
    level === 'feature'
      ? (structure.groups.find((g) => g.flows.some((f) => f.key === options.flowKey)) ?? structure.groups[0])
      : undefined;
  const groups = level === 'feature' ? (pick ? [pick] : []) : structure.groups;

  // what each feature shows, and the counts for the filter
  const counts: Diagram['counts'] = { states: 0, loops: 0, errors: 0, other: 0 };
  let screens = 0;
  const shown = groups.map((g) => {
    const { shown: s, tally } = showFeature(g, structure, level, show);

    counts.states += tally.states;
    counts.loops += tally.loops;
    counts.errors += tally.errors;
    counts.other += tally.other;
    screens += tally.screens;

    return s;
  });
  // each feature on its own, then where the fields stand: columns and rows on a page, one field on a feature's diagram
  const placements = shown.map((s) => placeFeature(s, c, sizeOf, size, metaOf(s.g, level)));
  const visibleIds = new Set(placements.flatMap((p) => p.nodes.map((n) => n.id)));
  const crossShown: CrossShown[] = shown
    .flatMap((s) => s.cross.map((e) => ({ from: s.g.index, to: structure.owner.get(e.to)!, e })))
    .filter((x) => visibleIds.has(x.e.from) && visibleIds.has(x.e.to));
  const origins: Pt[] =
    level === 'page' ? arrangePage(placements, crossShown, c) : placements.map(() => ({ x: S.out, y: S.out }));
  const drawn = drawFeatures(
    placements,
    origins,
    c,
    sizeOf,
    (g) => metaOf(g, level),
    (g) => FEATURE_HUES[structure.groups.indexOf(g) % FEATURE_HUES.length]!,
  );

  // the arrows, then their labels once every arrow is drawn (a label then finds a stretch no arrow crosses)
  const obstacles: Obstacle[] = [...drawn.nodes.map((n) => ({ id: n.id, r: drawn.rect.get(n.id)! })), ...drawn.heads];
  const fieldRect = new Map(drawn.fields.map((f) => [f.key, { x: f.x, y: f.y, w: f.w, h: f.h } as Rect]));
  const placed = { rect: drawn.rect, field: drawn.field };
  const todo = planEdges(placements, origins, crossShown, placed, c.S);
  const routed = routeEdges(todo, spreadPorts(todo, placed, c), placed, obstacles, fieldRect, c, anchor);
  const labelled = placeLabels(routed, obstacles, c);
  const edges = routed.map((e) => {
    const r = labelled.get(e);

    return r ? { ...e, labelRect: r } : e;
  });
  const { w, h } = intoMargin(drawn.fields, drawn.nodes, edges, S.out);

  return {
    w,
    h,
    fields: drawn.fields,
    nodes: drawn.nodes,
    edges: inset ? ontoCards(edges, drawn.nodes, inset) : edges,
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

/**
 * An arrow routed round the outside, or a label set beside it, may reach past the top or the left: the whole drawing
 * moves so that nothing starts before half the outer margin (a view fits 0 to w, and would cut it). Moves the fields,
 * cards, arrows and labels in place and says how big the drawing is, with the outer margin.
 */
const intoMargin = (
  fields: DiagramField[],
  nodes: DiagramNode[],
  edges: DiagramEdge[],
  out: number,
): { w: number; h: number } => {
  const labels = edges.flatMap((e) => (e.labelRect ? [e.labelRect] : []));
  const minX = Math.min(
    ...fields.map((f) => f.x),
    ...edges.flatMap((e) => e.pts.map((q) => q.x)),
    ...labels.map((r) => r.x),
  );
  const minY = Math.min(
    ...fields.map((f) => f.y),
    ...edges.flatMap((e) => e.pts.map((q) => q.y)),
    ...labels.map((r) => r.y),
  );
  const dx = Number.isFinite(minX) ? Math.max(0, out / 2 - minX) : 0;
  const dy = Number.isFinite(minY) ? Math.max(0, out / 2 - minY) : 0;

  if (dx || dy) {
    const move = (r: { x: number; y: number }) => {
      r.x += dx;
      r.y += dy;
    };

    for (const f of fields) {
      move(f);
      move(f.head);
    }
    for (const n of nodes) move(n);
    for (const e of edges) {
      e.pts = e.pts.map((q) => ({ x: q.x + dx, y: q.y + dy }));
      if (e.labelRect) move(e.labelRect);
    }
  }
  const maxX = Math.max(
    0,
    ...fields.map((f) => f.x + f.w),
    ...edges.flatMap((e) => e.pts.map((q) => q.x)),
    ...labels.map((r) => r.x + r.w),
  );
  const maxY = Math.max(
    0,
    ...fields.map((f) => f.y + f.h),
    ...edges.flatMap((e) => e.pts.map((q) => q.y)),
    ...labels.map((r) => r.y + r.h),
  );

  return { w: maxX + out, h: maxY + out };
};

/** The features of a page as the diagram groups them: one per happy flow, with the flows that branch off it. */
export const diagramFeatures = (input: DiagramInput): { key: string; name: string; flows: string[] }[] =>
  buildStructure(input).groups.map((g) => ({ key: g.key, name: g.name, flows: g.flows.map((f) => f.key) }));
