/**
 * ALPHA ONLY (see ALPHA-ONLY.md): the camera route of the measuring page `#/perf`, as data. Pure: the same input gives
 * the same route, so two runs on one project (or on a synthetic copy of its shape) can be compared.
 *
 * The route is played through the board's real input path, one wheel event per animation frame on the board
 * (`drive.ts`): Ctrl + wheel with small fractional steps is what a trackpad pinch sends (zoom), plain wheel deltas are a
 * two-finger swipe (pan). The first phase fits the page; the rest is planned from where the fit left the camera.
 */
import { wheelZoomFactor } from '../canvas/camera';

export type Point = { x: number; y: number };

/** One step of a phase. Every frame of a measured phase is recorded, waits included. */
export type Move =
  /** The board's own Fit (Shift+1): the whole page in view in one step. */
  | { kind: 'fit' }
  /** Pinch: one Ctrl + wheel event per frame at `at` (board pixels), with these `deltaY`s. */
  | { kind: 'zoom'; at: Point; deltas: number[] }
  /** Two-finger swipe: `frames` wheel events of (dx, dy). */
  | { kind: 'pan'; dx: number; dy: number; frames: number }
  /** Frames with no input (fingers lifted, the tail of a gesture). */
  | { kind: 'pause'; ms: number }
  /** Frames until the number of live screens stops changing. */
  | { kind: 'settle' }
  /** Frames until every card in view shows its live screen; the time it took is recorded. */
  | { kind: 'live' };

export type PhasePlan = {
  key: string;
  label: string;
  /** Brings the camera where the phase starts; not measured. */
  setup: Move[];
  moves: Move[];
};

export type RouteInput = {
  /** The zoom of the fitted page. */
  fitK: number;
  /** The board's size in its own pixels. */
  size: { w: number; h: number };
  /** Points to zoom in at (centres of cards at fit), at least four: the first, then three jumps. */
  points: Point[];
};

/** How far the camera zooms per unit of a pinch delta (the controller's own factor, so the plan lands where it says). */
const PINCH_RATE = -Math.log(wheelZoomFactor(1, true));
/** `deltaY` per frame of a fast pinch and of a slow one (a trackpad sends a few units per event). */
export const FAST_PINCH = 8.5;
export const SLOW_PINCH = 2.2;
/** The zoom a jump goes to: a screen at its real size. */
const CLOSE_K = 1;
/** The zoom of the middle pan sweep. */
const HALF_K = 0.5;
/** Frames with no input after a gesture, measured: what the board does once the hand stops. */
const TAIL_MS = 500;
/** Fingers lifted between two gestures of the jumps. */
const LIFT_MS = 150;

/**
 * The pinch steps that take the zoom from `from` to `to`, `perFrame` units at most per frame: equal steps, never whole
 * numbers (a whole `deltaY` with Ctrl reads as a notched mouse wheel, which zooms by another factor).
 */
export const zoomDeltas = (from: number, to: number, perFrame: number): number[] => {
  const total = -Math.log(to / from) / PINCH_RATE;

  if (!Number.isFinite(total) || Math.abs(total) < 1e-9) return [];
  const n = Math.max(1, Math.ceil(Math.abs(total) / perFrame));
  let d = total / n;

  if (Number.isInteger(d)) d += Math.sign(d) * 1e-3;

  return Array.from({ length: n }, () => d);
};

/** The same pinch played backwards: back exactly where it started. */
const reverse = (deltas: number[]) => deltas.map((d) => -d);

/** A swipe out and back the same way: right, down, left, up. Ends where it started. Fractional steps, as a trackpad sends
 * (a whole vertical step of 50 or more reads as a mouse notch, which zooms for people who chose that). */
const sweep = (step: number, across: number, down: number): Move[] => [
  { kind: 'pan', dx: step, dy: 0, frames: across },
  { kind: 'pan', dx: 0, dy: step * 0.75, frames: down },
  { kind: 'pan', dx: -step, dy: 0, frames: across },
  { kind: 'pan', dx: 0, dy: -step * 0.75, frames: down },
];

/** The first phase: the page fitted, and the board left to settle. Measured from the view the board opened on. */
export const FIT_PHASE: PhasePlan = {
  key: 'fit',
  label: 'Fit page',
  setup: [],
  moves: [{ kind: 'fit' }, { kind: 'settle' }],
};

/** The rest of the route, from the fitted page. */
export const planRoute = ({ fitK, size, points }: RouteInput): PhasePlan[] => {
  const centre = { x: size.w / 2, y: size.h / 2 };
  const closeK = Math.max(CLOSE_K, fitK * 2);
  const zoomIn = zoomDeltas(fitK, closeK, FAST_PINCH);
  const [first = centre, ...others] = points;
  const jumps = others.slice(0, 3);

  return [
    {
      key: 'zoomIn',
      label: 'Fast zoom in',
      setup: [],
      moves: [{ kind: 'zoom', at: first, deltas: zoomIn }, { kind: 'live' }, { kind: 'pause', ms: TAIL_MS }],
    },
    {
      key: 'zoomOut',
      label: 'Fast zoom out',
      setup: [],
      moves: [
        { kind: 'zoom', at: first, deltas: reverse(zoomIn) },
        { kind: 'pause', ms: TAIL_MS },
      ],
    },
    {
      key: 'jumps',
      label: 'Jumps (3 points)',
      setup: [],
      moves: [
        ...jumps.flatMap((at): Move[] => [
          { kind: 'zoom', at, deltas: zoomIn },
          { kind: 'live' },
          { kind: 'pause', ms: LIFT_MS },
          { kind: 'zoom', at, deltas: reverse(zoomIn) },
          { kind: 'pause', ms: LIFT_MS },
        ]),
        { kind: 'pause', ms: TAIL_MS },
      ],
    },
    {
      key: 'panHalf',
      label: 'Pan at 50%',
      setup: [{ kind: 'zoom', at: centre, deltas: zoomDeltas(fitK, HALF_K, FAST_PINCH) }, { kind: 'settle' }],
      moves: [...sweep(36.4, 80, 40), { kind: 'pause', ms: TAIL_MS }],
    },
    {
      key: 'panFit',
      label: 'Pan at fit',
      setup: [{ kind: 'fit' }, { kind: 'settle' }],
      moves: [...sweep(24.2, 60, 30), { kind: 'pause', ms: TAIL_MS }],
    },
    {
      key: 'slow',
      label: 'Slow zoom in + pan at 100%',
      setup: [],
      moves: [
        { kind: 'zoom', at: centre, deltas: zoomDeltas(fitK, closeK, SLOW_PINCH) },
        { kind: 'live' },
        ...sweep(16.3, 90, 45),
        { kind: 'pause', ms: TAIL_MS },
      ],
    },
  ];
};

/** Where in a list of cards (in the board's order) the zooms go: the middle, then three jumps across the page. */
const PICKS = [0.5, 0.15, 0.85, 0.35];
/** Points this close to the board's edge are moved in. */
const EDGE = 8;

/** The points to zoom in at: centres of cards spread over the page, kept inside the board. */
export const pickPoints = (
  cards: readonly { x: number; y: number; w: number; h: number }[],
  size: { w: number; h: number },
): Point[] => {
  const clamp = (v: number, max: number) => Math.min(max - EDGE, Math.max(EDGE, v));

  if (cards.length === 0) return PICKS.map(() => ({ x: size.w / 2, y: size.h / 2 }));

  return PICKS.map((q) => {
    const c = cards[Math.floor(q * (cards.length - 1))]!;

    return { x: clamp(c.x + c.w / 2, size.w), y: clamp(c.y + c.h / 2, size.h) };
  });
};

/** The wheel events a move sends, one per frame; nothing for the moves that only wait. */
export const wheelFrames = (m: Move): { deltaX: number; deltaY: number; ctrlKey: boolean; at?: Point }[] => {
  if (m.kind === 'zoom') return m.deltas.map((d) => ({ deltaX: 0, deltaY: d, ctrlKey: true, at: m.at }));
  if (m.kind === 'pan') return Array.from({ length: m.frames }, () => ({ deltaX: m.dx, deltaY: m.dy, ctrlKey: false }));

  return [];
};
