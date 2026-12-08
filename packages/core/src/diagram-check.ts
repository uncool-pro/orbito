/**
 * Is a flows diagram readable? An objective check, so nobody has to judge by eye whether the layout works: nothing
 * overlaps, no arrow runs through a card, no two labels collide, and no gap between two cards is narrower than the
 * label it carries. Pure geometry on the output of `buildDiagram`; the rules that place things are goals, this is the
 * test of whether the goals were met.
 */
import { buildDiagram, SHOW_FEATURE } from './diagram.ts';
import type { Diagram, DiagramInput, DiagramWarning } from './diagram.ts';
import { rectsOverlap, segmentHitsRect } from './diagram-route.ts';
import type { Pt, Rect } from './diagram-route.ts';

export type ReadabilityIssue = {
  kind: 'overlap' | 'crossing' | 'label' | 'gap';
  message: string;
  /** Ids of the cards or arrows involved. */
  ids: string[];
};

const LABEL_ROOM = 16; // a label needs this much of the line it sits on, beyond its own width

const segments = (pts: Pt[]) => pts.slice(1).map((q, i) => ({ a: pts[i]!, b: q }));

/** Everything in a diagram that hurts reading it. An empty list means it is readable. */
export const checkDiagram = (d: Diagram): ReadabilityIssue[] => {
  const issues: ReadabilityIssue[] = [];
  const cards: { id: string; r: Rect; what: string }[] = [
    ...d.nodes.map((n) => ({ id: n.id, r: { x: n.x, y: n.y, w: n.w, h: n.h }, what: `card "${n.label}"` })),
    ...d.fields.map((f) => ({ id: `head:${f.key}`, r: f.head, what: `the name of "${f.name}"` })),
  ];

  for (let i = 0; i < cards.length; i++)
    for (let j = i + 1; j < cards.length; j++)
      if (rectsOverlap(cards[i]!.r, cards[j]!.r, -0.5))
        issues.push({
          kind: 'overlap',
          message: `${cards[i]!.what} overlaps ${cards[j]!.what}`,
          ids: [cards[i]!.id, cards[j]!.id],
        });
  for (let i = 0; i < d.fields.length; i++)
    for (let j = i + 1; j < d.fields.length; j++)
      if (rectsOverlap(d.fields[i]!, d.fields[j]!, -0.5))
        issues.push({
          kind: 'overlap',
          message: `the field "${d.fields[i]!.name}" overlaps "${d.fields[j]!.name}"`,
          ids: [d.fields[i]!.key, d.fields[j]!.key],
        });

  for (const e of d.edges) {
    for (const c of cards)
      if (segments(e.pts).some((s) => segmentHitsRect(s.a, s.b, c.r)))
        issues.push({
          kind: 'crossing',
          message: `the arrow ${e.from} → ${e.to} runs through ${c.what}`,
          ids: [e.id, c.id],
        });
    if (!e.labelRect || !e.label) continue;
    const l = e.labelRect;

    for (const c of cards)
      if (rectsOverlap(l, c.r, 0))
        issues.push({ kind: 'label', message: `the label "${e.label}" covers ${c.what}`, ids: [e.id, c.id] });
    for (const o of d.edges)
      if (o !== e && segments(o.pts).some((s) => segmentHitsRect(s.a, s.b, l)))
        issues.push({
          kind: 'label',
          message: `the label "${e.label}" sits on the arrow ${o.from} → ${o.to}`,
          ids: [e.id, o.id],
        });
    for (const o of d.edges)
      if (o.id > e.id && o.labelRect && rectsOverlap(l, o.labelRect, 1))
        issues.push({ kind: 'label', message: `the labels "${e.label}" and "${o.label}" collide`, ids: [e.id, o.id] });
    // the stretch of line the label sits on must be longer than the label plus room on both sides
    const cx = l.x + l.w / 2;
    const cy = l.y + l.h / 2;
    const under = segments(e.pts).find((s) => {
      const horizontal = Math.abs(s.a.y - s.b.y) < 0.5;

      return horizontal
        ? Math.abs(s.a.y - cy) < 1 && cx >= Math.min(s.a.x, s.b.x) - 1 && cx <= Math.max(s.a.x, s.b.x) + 1
        : Math.abs(s.a.x - cx) < 1 && cy >= Math.min(s.a.y, s.b.y) - 1 && cy <= Math.max(s.a.y, s.b.y) + 1;
    });

    if (under) {
      const horizontal = Math.abs(under.a.y - under.b.y) < 0.5;
      const len = Math.abs(under.a.x - under.b.x) + Math.abs(under.a.y - under.b.y);

      if (len < (horizontal ? l.w : l.h) + LABEL_ROOM)
        issues.push({
          kind: 'gap',
          message: `the gap for "${e.label}" (${Math.round(len)} px) is narrower than its label`,
          ids: [e.id],
        });
    }
  }

  return issues;
};

export type FlowsCheck = {
  /** The structure no longer matches the project (a screen is gone, a state points nowhere, a link is not drawn). */
  warnings: DiagramWarning[];
  /** The layout is hard to read. */
  issues: ReadabilityIssue[];
};

/**
 * The whole check for a page's flows: warns about structure that names screens that are gone, then lays the page and
 * every feature out with everything shown and reports what is hard to read. The links are optional (the command line has
 * none; the board has the ones its probe found).
 */
export const checkFlows = (input: DiagramInput): FlowsCheck => {
  const page = buildDiagram(input, { level: 'page', show: { states: true, loops: true, errors: true, other: true } });
  const warnings = [...page.warnings];
  const issues = checkDiagram(page).map((i) => ({ ...i, message: `page: ${i.message}` }));

  for (const f of page.fields) {
    const one = buildDiagram(input, { level: 'feature', flowKey: f.flows[0], show: { ...SHOW_FEATURE, errors: true } });

    issues.push(...checkDiagram(one).map((i) => ({ ...i, message: `${f.key}: ${i.message}` })));
  }

  return { warnings, issues };
};
