import { CARD_UI } from './card-ui.ts';
import { buildDiagram, diagramFeatures, diagramInputFor } from './diagram.ts';
import type {
  DiagramCards,
  DiagramEdge,
  DiagramField,
  DiagramInput,
  DiagramNode,
  DiagramSpace,
  Pt,
} from './diagram.ts';
import type { Hotspot, LinkMap } from './links.ts';
import { screenName } from './model.ts';
import type { Page, Screen, Viewport } from './model.ts';

/**
 * The board, in world units (1 unit = 1 CSS px at zoom 100%): where each card and arrow is.
 *
 * The board is the flows diagram drawn with live screens. It is laid out by the same engine as the Flows view
 * (`diagram.ts`): one field per feature (a happy flow, with the alternative and error flows that leave it), the main
 * path in one row, states
 * under their step, an alternative or error flow a branch one row lower, loops in a channel above the row, ways into
 * other features as exit cards (one feature) or dashed arrows between fields (the page), gaps that follow the structure.
 * What the board adds is the cards: each screen keeps its own size (a phone and a web page differ), the arrows start
 * beside the element that triggers them, every arrow carries its label, and the spacing leaves room for the interface
 * of a card above and below it (the version switch, the "In review" tag).
 *
 * Nothing here knows about changes to approve: the flows and links it gets are the ones the view draws
 * (`changes(...).view(...)`).
 */
export const G = {
  cardPad: 10,
  cardHead: 46,
  /** Height a device frame gets on the board; page frames get a fixed width instead. */
  deviceFrameH: 360,
  pageFrameW: 440,
} as const;

export type CardSize = { scale: number; frameW: number; frameH: number; w: number; h: number };

export const cardSize = (vp: Viewport): CardSize => {
  const scale = vp.kind === 'device' ? G.deviceFrameH / vp.height : G.pageFrameW / vp.width;
  const frameW = Math.round(vp.width * scale);
  const frameH = Math.round(vp.height * scale);

  return { scale, frameW, frameH, w: frameW + G.cardPad * 2, h: G.cardHead + frameH + G.cardPad * 2 };
};

/**
 * The bands of interface a card carries outside its box, which arrows and other cards keep clear of (`card-ui.ts`, one
 * source with the CSS): the version switch above it and the "In review" tag under its screen, which sits a little below
 * the card. The engine lays out the card with these bands; the card itself is drawn without them.
 */
const UI_ABOVE = CARD_UI.switchTop + CARD_UI.air.above;
const UI_BELOW = CARD_UI.tagGap + CARD_UI.tagH - G.cardPad + CARD_UI.air.below;

/** Room on the board: live screens with a title row, labels in the board's bigger type. */
const BOARD_SPACE: Partial<DiagramSpace> = {
  out: 120,
  pad: 48,
  headH: 56,
  headGap: 28,
  headText: 18 / 13,
  stateGap: 56,
  stateGapLabelled: 64,
  bandGap: 100,
  laneTop: 24,
  laneTopLabelled: 36,
  fieldGap: 160,
  rowWidth: 4000,
  // a web page counts as a little more than a phone in the gaps, so a run of web pages stays tight
  unitMax: 240,
  labelH: 28,
  labelText: 15 / 12,
};
const EXIT_CARD = { w: 240, h: 72 };

/** A screen on the board. */
export type Card = {
  key: string;
  screenId: string;
  /** The feature (field) it is drawn in: the key of the feature's main flow. */
  field: string;
  /** A step of a path, or another look of a step drawn under it. */
  kind: 'step' | 'state';
  /** The small tag of a state: `Empty`, `State`, `Error`, `Loop`. */
  tag?: string;
  /** The flows this screen is in. */
  flows: string[];
  x: number;
  y: number;
  w: number;
  h: number;
  /** Where the scaled screen sits inside the card (world units) and its scale. */
  frame: { x: number; y: number; w: number; h: number; scale: number };
};

export type BoardLayout = {
  w: number;
  h: number;
  /** One per feature, with the dark card of its name. */
  fields: DiagramField[];
  cards: Card[];
  /** Cards that lead into another feature (when the board shows one feature). */
  exits: DiagramNode[];
  /**
   * Small cards of screens another feature draws live (`ref.field` is that feature): a feature that passes through a
   * screen keeps its place in the row and its arrows, and a click there goes to the live card.
   */
  refs: DiagramNode[];
  /** Right-angle arrows: `from` and `to` are screen ids, or an exit card's id. */
  edges: DiagramEdge[];
};

export type BoardInput = {
  /** Every page of the project: a link to a screen another page shows is not a missing piece of this one. */
  pages: readonly Page[];
  /** The page, with its flows as the view draws them. */
  page: Page;
  /** One feature only: the one this flow is in. */
  flowKey?: string;
  screens: ReadonlyMap<string, Screen>;
  viewports: Record<string, Viewport>;
  defaultViewport?: string;
  /** The links the probe found (as the view draws them); `null` while it runs. */
  links: LinkMap | null;
  /** Navigation most screens repeat: no arrows are drawn to it. */
  shared?: Set<string>;
  /** Width in px of a text at 12 px. */
  measure?: (text: string) => number;
  /**
   * Which cards carry interface above them (the version switch) and below them (the "In review" tag). Every card of a
   * feature where one card has it is laid out with room for it, so a row stays level; an arrow into a card without one
   * ends at the card, not in the empty room. A feature where no card has it gets no room for it. Nothing: every card
   * has both.
   */
  ui?: (screen: string) => { above: boolean; below: boolean };
  /**
   * Screens whose feature keeps the room for that interface even where this view draws none (a screen a change touches,
   * in Approved), so switching what the board shows never moves a field. Nothing: only `ui` decides.
   */
  room?: (screen: string) => boolean;
};

const EVERYTHING = { states: true, loops: true, errors: true, other: true };

/** The input of the diagram engine for a board: the same one `orbito check flows` and the Flows view build. */
const inputOf = (b: BoardInput): DiagramInput =>
  diagramInputFor(b.pages, b.page, {
    links: b.links,
    shared: b.shared,
    measure: b.measure,
    exists: (id) => b.screens.has(id),
    nameOf: (id) => {
      const s = b.screens.get(id);

      return s ? screenName(s) : id;
    },
  });

/** The features of a page as the board draws them, one field each: for the left panel, so both always agree. */
export const boardFeatures = (b: Omit<BoardInput, 'flowKey'>): { key: string; name: string; flows: string[] }[] =>
  diagramFeatures(inputOf(b));

/** The room kept above and below a card for its interface. */
type Bands = { above: number; below: number };

/**
 * The bands of each screen's card: a feature keeps room for the interface any of its cards carries (so its rows stay
 * level), and a feature where no card carries any keeps none. A screen two features pass through gets the room either
 * keeps. Without `ui`, every card keeps both.
 */
const bandsFor = (b: BoardInput, input: DiagramInput): ((screen: string) => Bands) => {
  const full: Bands = { above: UI_ABOVE, below: UI_BELOW };

  if (!b.ui) return () => full;
  const ui = b.ui;
  const byScreen = new Map<string, Bands>();

  for (const feature of diagramFeatures(input)) {
    const screens = feature.flows.flatMap((key) => {
      const flow = b.page.flows.find((f) => f.key === key);

      return flow ? [...flow.screens, ...(flow.states ?? []).flatMap((st) => [st.screen, st.of])] : [];
    });
    const has = screens.map((id) => {
      const keep = b.room?.(id) ?? false;
      const drawn = ui(id);

      return { above: drawn.above || keep, below: drawn.below || keep };
    });
    const above = has.some((h) => h.above) ? UI_ABOVE : 0;
    const below = has.some((h) => h.below) ? UI_BELOW : 0;

    for (const id of screens) {
      const was = byScreen.get(id);

      byScreen.set(id, { above: Math.max(above, was?.above ?? 0), below: Math.max(below, was?.below ?? 0) });
    }
  }

  return (screen) => byScreen.get(screen) ?? { above: 0, below: 0 };
};

/** The element a link starts from: the first one (top to bottom) that leads to the target. */
const trigger = (links: LinkMap | null, from: string, to: string): Hotspot | undefined =>
  [...(links?.[from] ?? [])].filter((h) => h.to === to).sort((a, b) => a.y - b.y || a.x - b.x)[0];

/**
 * An arrow that meets a card on its top or bottom edge, where the card has no interface, is drawn on to the card itself:
 * it never starts or ends in the empty room kept for a version switch or a tag.
 */
const toTheCard = (
  e: DiagramEdge,
  nodes: ReadonlyMap<string, DiagramNode>,
  ui: BoardInput['ui'],
  bands: (screen: string) => Bands,
): DiagramEdge => {
  if (!ui || e.pts.length < 2) return e;
  const pts = e.pts.map((p) => ({ ...p }));
  const end = (i: number, j: number, id: string) => {
    const n = nodes.get(id);

    if (!n || n.kind === 'exit' || n.ref) return;
    const p = pts[i]!;
    const q = pts[j]!;
    const has = ui(n.screen);
    const band = bands(n.screen);

    if (Math.abs(q.x - p.x) > 0.5) return;
    if (Math.abs(p.y - n.y) < 0.5 && !has.above) p.y += band.above;
    else if (Math.abs(p.y - (n.y + n.h)) < 0.5 && !has.below) p.y -= band.below;
  };

  end(0, 1, e.from);
  end(pts.length - 1, pts.length - 2, e.to);

  return { ...e, pts };
};

/** Lays the board out: every card and arrow of a page (or of one feature), from the structure of its flows. */
export const layoutBoard = (b: BoardInput): BoardLayout => {
  const vpOf = (s: Screen): Viewport =>
    b.viewports[s.viewport ?? b.defaultViewport ?? ''] ?? b.viewports.mobile ?? Object.values(b.viewports)[0]!;
  const sizes = new Map<string, CardSize>();
  const sizeOf = (id: string): CardSize => {
    const known = sizes.get(id);

    if (known) return known;
    const s = b.screens.get(id);
    const size = cardSize(s ? vpOf(s) : (b.viewports.mobile ?? Object.values(b.viewports)[0]!));

    sizes.set(id, size);

    return size;
  };
  // the element that triggers a link, in the card's coordinates: an element below the first screenful sits at its foot
  const anchor = (from: string, to: string): Pt | undefined => {
    const h = trigger(b.links, from, to);

    if (!h) return undefined;
    const s = sizeOf(from);
    const y = h.belowFold ? s.frameH - 8 : (h.y + h.h / 2) * s.scale;

    return {
      x: G.cardPad + Math.min(s.frameW, Math.max(0, (h.x + h.w / 2) * s.scale)),
      y: G.cardHead + G.cardPad + Math.min(s.frameH - 6, Math.max(6, y)),
    };
  };
  // the engine lays out each card with the bands of its interface (see UI_ABOVE)
  const input = inputOf(b);
  const bands = bandsFor(b, input);
  const boxOf = (id: string) => {
    const s = sizeOf(id);
    const band = bands(id);

    return { w: s.w, h: band.above + s.h + band.below };
  };
  const anchorInBox = (from: string, to: string): Pt | undefined => {
    const p = anchor(from, to);

    return p && { x: p.x, y: p.y + bands(from).above };
  };
  const cards: DiagramCards = {
    size: boxOf,
    exit: EXIT_CARD,
    anchor: anchorInBox,
    space: BOARD_SPACE,
    labels: 'all',
  };
  const d0 = buildDiagram(input, {
    level: b.flowKey ? 'feature' : 'page',
    flowKey: b.flowKey,
    show: EVERYTHING,
    cards,
  });

  const nodeOf = new Map(d0.nodes.map((n) => [n.id, n]));
  const d = { ...d0, edges: d0.edges.map((e) => toTheCard(e, nodeOf, b.ui, bands)) };

  return {
    w: d.w,
    h: d.h,
    fields: d.fields,
    cards: d.nodes
      .filter((n) => n.kind !== 'exit' && !n.ref)
      .map((n) => {
        const s = sizeOf(n.screen);
        const y = n.y + bands(n.screen).above;

        return {
          key: `${n.field}:${n.screen}`,
          screenId: n.screen,
          field: n.field,
          kind: n.kind === 'state' ? 'state' : 'step',
          ...(n.tag ? { tag: n.tag } : {}),
          flows: n.flows,
          x: n.x,
          y,
          w: s.w,
          h: s.h,
          frame: { x: n.x + G.cardPad, y: y + G.cardHead + G.cardPad, w: s.frameW, h: s.frameH, scale: s.scale },
        };
      }),
    exits: d.nodes.filter((n) => n.kind === 'exit'),
    refs: d.nodes.filter((n) => n.ref),
    edges: d.edges,
  };
};
