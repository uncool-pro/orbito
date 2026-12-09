/**
 * The labels of a diagram's arrows, once every arrow is routed: each on a stretch of its arrow that has room, away from
 * the cards, from the other arrows and from the labels placed before it. A pure function.
 */
import { rectsOverlap, segmentHitsRect } from './diagram-route.ts';
import type { Obstacle, Pt, Rect } from './diagram-route.ts';
import { labelW } from './diagram-units.ts';
import type { Ctx } from './diagram-units.ts';
import type { DiagramEdge } from './diagram.ts';

type Seg = { a: Pt; b: Pt; len: number };

const segs = (pts: Pt[]): Seg[] =>
  pts.slice(1).map((q, i) => ({ a: pts[i]!, b: q, len: Math.abs(q.x - pts[i]!.x) + Math.abs(q.y - pts[i]!.y) }));

/** A capsule is kept this far from the ends of its stretch, and from the line it sits beside. */
const LABEL_END = 8;
const LABEL_BESIDE = 4;
/** A stretch holds a capsule over it with this much room to spare. */
const LABEL_ROOM = 16;
/** The places along a stretch a capsule is tried at first: the middle, then out towards the ends. */
const LABEL_SPOTS = [0.5, 0.35, 0.65, 0.2, 0.8];
/** The step of the last resort, along the whole arrow. */
const LABEL_STEP = 6;
/** With no clear spot, the least covering of this many first candidates. */
const LABEL_FALLBACKS = 80;
/** Room kept around another label and around a card. */
const LABEL_CLEAR = 3;
const CARD_CLEAR = 2;

/** Where a label of width `w` may go on an arrow, best first. */
const candidates = (pts: Pt[], w: number, labelH: number): Rect[] => {
  const out: Rect[] = [];
  const ordered = [...segs(pts)].sort((p, q) => q.len - p.len);

  for (const s of ordered) {
    const horizontal = Math.abs(s.a.y - s.b.y) < 0.5;
    const need = (horizontal ? w : labelH) + LABEL_ROOM;

    if (s.len < need) continue;
    for (const f of LABEL_SPOTS) {
      if (f * s.len < need / 2 || (1 - f) * s.len < need / 2) continue;
      const mx = s.a.x + (s.b.x - s.a.x) * f;
      const my = s.a.y + (s.b.y - s.a.y) * f;

      out.push({ x: mx - w / 2, y: my - labelH / 2, w, h: labelH });
    }
  }
  // beside a vertical stretch, when there is no room over it
  for (const s of ordered) {
    if (Math.abs(s.a.x - s.b.x) > 0.5 || s.len < labelH + LABEL_ROOM) continue;
    const my = (s.a.y + s.b.y) / 2;

    out.push(
      { x: s.a.x + LABEL_END, y: my - labelH / 2, w, h: labelH },
      { x: s.a.x - w - LABEL_END, y: my - labelH / 2, w, h: labelH },
    );
  }
  // last resort: any spot along the arrow, then beside it
  for (const s of ordered) {
    const horizontal = Math.abs(s.a.y - s.b.y) < 0.5;
    const half = (horizontal ? w : labelH) / 2;
    const roomy = s.len >= half * 2 + LABEL_ROOM;

    for (let d = LABEL_END; d <= s.len - LABEL_END; d += LABEL_STEP) {
      const f = d / s.len;
      const mx = s.a.x + (s.b.x - s.a.x) * f;
      const my = s.a.y + (s.b.y - s.a.y) * f;

      if (roomy && d >= half + LABEL_END && d <= s.len - half - LABEL_END)
        out.push({ x: mx - w / 2, y: my - labelH / 2, w, h: labelH });
      if (horizontal) {
        out.push(
          { x: mx - w / 2, y: my - labelH - LABEL_BESIDE, w, h: labelH },
          { x: mx - w / 2, y: my + LABEL_BESIDE, w, h: labelH },
        );
      }
    }
  }

  return out;
};

/**
 * The capsule of each labelled arrow (by arrow id), placed once every arrow is routed, so a label finds a stretch no
 * arrow crosses, a later arrow included. The arrows with the least room go first: a short arrow has few spots, a long
 * one finds another. With no clear spot a label takes the one that covers the least: a card worst, then another label,
 * then an arrow.
 */
export const placeLabels = (
  routed: readonly DiagramEdge[],
  obstacles: readonly Obstacle[],
  c: Pick<Ctx, 'measure' | 'S'>,
): Map<DiagramEdge, Rect> => {
  const placed = new Map<DiagramEdge, Rect>();
  const placedRects: Rect[] = [];
  // every arrow's stretches, worked out once (each label looks at every other arrow)
  const lines = routed.map((e) => ({ e, segs: segs(e.pts) }));
  const room = new Map(lines.map((l) => [l.e, Math.max(0, ...l.segs.map((sg) => sg.len))]));
  const crossing = (e: DiagramEdge, r: Rect) =>
    lines.filter((o) => o.e !== e && o.segs.some((sg) => segmentHitsRect(sg.a, sg.b, r))).length;

  for (const e of [...routed].sort((p, q) => room.get(p)! - room.get(q)!)) {
    if (!e.label) continue;
    const w = labelW(c, e.label, e.wait);
    const options = candidates(e.pts, w, c.S.labelH);
    const clear = (r: Rect) =>
      !placedRects.some((q) => rectsOverlap(r, q, LABEL_CLEAR)) &&
      !obstacles.some((o) => rectsOverlap(r, o.r, CARD_CLEAR)) &&
      !lines.some((o) => o.e !== e && o.segs.some((sg) => segmentHitsRect(sg.a, sg.b, r)));
    const cost = (r: Rect) =>
      obstacles.filter((o) => rectsOverlap(r, o.r, CARD_CLEAR)).length * 4 +
      placedRects.filter((q) => rectsOverlap(r, q, LABEL_CLEAR)).length * 3 +
      crossing(e, r);
    let pick = options.find(clear);

    if (!pick) {
      let best: number | undefined;

      for (const r of options.slice(0, LABEL_FALLBACKS)) {
        const k = cost(r);

        if (best === undefined || k < best) {
          pick = r;
          best = k;
        }
      }
    }
    if (pick) {
      placed.set(e, pick);
      placedRects.push(pick);
    }
  }

  return placed;
};
