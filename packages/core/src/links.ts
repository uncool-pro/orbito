import { MAX_LABEL } from './diagram-units.ts';

/**
 * A link found in a rendered screen: an element marked `data-pd-to` (or `data-pd-back`).
 * Positions are in the screen's own pixels (frame coordinates, before any board scaling), so the board can start
 * an arrow at the element that triggers it.
 */
export type Hotspot = {
  /** Target screen id; `null` for a back link. */
  to: string | null;
  /** What the element says (aria-label or text), shown on the arrow. */
  label: string;
  /** Interaction that triggers it (`tap` by default; `swipe`, `long-press`, `auto` ...). */
  trigger: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** The element sits below the first screenful (reachable by scrolling). */
  belowFold: boolean;
  /** For a way taken by itself (`auto`): after how many milliseconds, when the screen says. */
  after?: number;
};

/**
 * What a link element says, for its arrow: its `aria-label` (or `title`) when it has one, else its text, each text node
 * apart (an element's `textContent` glues "S.A." and "Price" into "S.A.Price"). A big trigger, a card with a name, a
 * price and a date, is named by its first text that reads as a name (more than three letters, so not a badge) when the
 * whole of it would not fit on an arrow. The probe reads
 * the element; this decides what it says.
 */
export const linkLabel = (named: string | null | undefined, texts: readonly string[]): string => {
  const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();
  const own = tidy(named ?? '');

  if (own) return own;
  const parts = texts.map(tidy).filter(Boolean);
  const all = parts.join(' ');

  // the first text that reads as a name: a badge before it ("New", "-20%") is not what the card is called
  const name = parts.find((p) => (p.match(/\p{L}/gu)?.length ?? 0) > 3) ?? parts[0] ?? '';

  return all.length <= MAX_LABEL ? all : name;
};

/** Hotspots of every probed screen, by screen id. */
export type LinkMap = Record<string, Hotspot[]>;

/** Distinct forward targets of a screen, in the order they appear (top to bottom). */
export const targetsOf = (links: LinkMap, id: string): string[] => {
  const out: string[] = [];

  [...(links[id] ?? [])]
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .forEach((h) => {
      if (h.to && h.to !== id && !out.includes(h.to)) out.push(h.to);
    });

  return out;
};

/**
 * The screens that lead to each screen: the link map read the other way round, each list in the order of the map.
 * Computed once for a project; asking "what leads here?" per screen would walk every link every time.
 */
export const linkSources = (links: LinkMap): Map<string, string[]> => {
  const sources = new Map<string, string[]>();

  for (const from of Object.keys(links)) {
    for (const to of targetsOf(links, from)) {
      const list = sources.get(to);

      if (list) list.push(from);
      else sources.set(to, [from]);
    }
  }

  return sources;
};
