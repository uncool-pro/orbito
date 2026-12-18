/**
 * The units every phase of the diagram engine measures in: the context of one layout (the level, the spacing, how
 * labels are measured), the named distances that do not follow the card width, and the size of a label. The cell a
 * feature's cards are placed in is the feature's own (its biggest card), handed to its layout with it, never kept here.
 */
import type { DiagramLevel, DiagramSpace, Size } from './diagram.ts';
import type { GEdge } from './diagram-structure.ts';

export type Ctx = {
  level: DiagramLevel;
  /** The size of an exit card. */
  exit: Size;
  measure: (text: string) => number;
  S: DiagramSpace;
  allLabels: boolean;
  /** Room kept beside every feature's name card (see `DiagramCards.headBeside`). */
  headBeside: number;
};

/** An arrow's label is cut past this many characters (with an ellipsis); the whole of it is the arrow's `title`. */
export const MAX_LABEL = 26;

/** The width of a text when the view does not measure it: an average letter of the diagram's type. */
export const estimate = (text: string) => text.length * 6.4;

/** A screen's name on a Flows card: 13 px type against the 12 px of the measure, and the card's padding and border. */
const NAME_TEXT = 13 / 12;
const NAME_PAD = 30;

/** How many lines a name takes in a text box `room` wide, broken between words. */
const linesOf = (width: (text: string) => number, words: string[], room: number) => {
  let lines = 1;
  let line = '';

  for (const w of words) {
    const next = line ? `${line} ${w}` : w;

    if (line && width(next) > room) {
      lines++;
      line = w;
    } else line = next;
  }

  return lines;
};

/** The lines a Flows card gives a screen's name; its height holds them. */
export const NAME_LINES = 2;

/**
 * A Flows card that shows the screen's whole name, never cut: in at most two lines at the level's width, and only a
 * name that does not fit in two lines widens its card, as little as it needs.
 */
export const nameCard = (c: Pick<Ctx, 'measure'>, base: { w: number; h: number }, name: string) => {
  const width = (text: string) => Math.ceil(c.measure(text) * NAME_TEXT);
  const words = name.split(/\s+/).filter(Boolean);
  const longest = Math.max(0, ...words.map(width));
  let w = Math.max(base.w, longest + NAME_PAD);

  while (linesOf(width, words, w - NAME_PAD) > NAME_LINES) w += 8;

  return { w, h: base.h };
};

/** The top of a field's cards: under its padding and its name card. `top` is the top of the field. */
export const cardsTop = (top: number, S: DiagramSpace) => top + S.pad + S.headH + S.headGap;

// gaps between cards, as a part of the width of a feature's cell (its biggest card)
/** States side by side. */
export const TIGHT = 0.25;
/** Step to step in a plain run. */
export const NORMAL = 0.75;
/** Next to a branch or a loop. */
export const LOOSE = 1;
/** Between features. */
export const FIELD_GAP = 1.5;

/** Never less than this between a capsule and the card on either side. */
export const LABEL_MARGIN = 12;
/** The distance between two channels above a row, without and with labels on their arrows. */
export const LANE_BASE = 14;
export const LANE_LABELLED = 30;
/** Room under the highest channel above a row, before the row's cards. */
export const LANE_AIR = 8;
/** The least room kept around a card when another is placed or pushed down next to it. */
export const CARD_MARGIN = 14;
/** How many times a card is pushed down below the card in its way before it stays where it is. */
export const SETTLE_TRIES = 400;
/** Past the half of a labelled gap, the room a step keeps beside the states under the step before it. */
export const STATES_AIR = 8;
/** The height of a row of the grid a layout hint names, over the height of a card. */
export const HINT_ROW_GAP = 40;
/** On a page: the room beside the widest label of the arrows between fields. */
export const CROSS_LABEL_ROOM = 56;
/** On a page: the extra room above the rows of features that lead nowhere. */
export const LOOSE_ROWS_GAP = 24;

/** A label's capsule: the padding of its text, and the padding with a clock before it (a way taken by itself). */
const LABEL_PAD = 18;
const LABEL_PAD_CLOCK = 34;

/** A label's capsule: its text, its padding, and a clock (an icon of the text's size and a gap) on a way taken by itself. */
export const labelW = (c: Pick<Ctx, 'measure' | 'S'>, text: string | undefined, wait?: unknown) =>
  text
    ? Math.round(c.measure(text) * c.S.labelText) + Math.round((wait ? LABEL_PAD_CLOCK : LABEL_PAD) * c.S.labelText)
    : 0;

/** The label an arrow carries on this level: everything on a feature (or the board), only the ways between features on a page. */
export const shownLabel = (c: Pick<Ctx, 'level' | 'allLabels'>, e: GEdge): string | undefined =>
  c.level === 'feature' || c.allLabels || e.kind === 'cross' ? e.label : undefined;

// the dark card with a feature's name: its padding, the colour mark and the gaps around it, then the name (bold) and
// the count (smaller), each measured at the diagram's text size. The lead is what stands before the text, as
// `.pd-dg-head` draws it: 12 px of padding on each side, the 10 px colour mark and the 8 px gap after it
const HEAD_PAD = 12;
const HEAD_MARK = 10;
const HEAD_MARK_GAP = 8;
const HEAD_LEAD = HEAD_PAD * 2 + HEAD_MARK + HEAD_MARK_GAP;
const HEAD_GAP = 10;
const HEAD_NAME = 1.12;
const HEAD_META = 0.95;

/** The width of a feature's name card. */
export const headWidth = (c: Pick<Ctx, 'measure' | 'S'>, name: string, meta: string) => {
  const k = c.S.headText;

  return Math.round((HEAD_LEAD + c.measure(name) * HEAD_NAME + HEAD_GAP + c.measure(meta) * HEAD_META) * k);
};
