/**
 * ALPHA ONLY (see ALPHA-ONLY.md): plays the camera route of `route.ts` on the board and measures each phase. Runs only
 * on `#/perf`, after a click on Start; nothing here is loaded into the normal board's work.
 *
 * Input goes through the board's real path: wheel events dispatched on the board element, one per animation frame,
 * handled by `canvas/controller.ts` as a trackpad's. Timing comes from `requestAnimationFrame` (every browser) and Long
 * Animation Frames (Chrome) or long tasks (older Chrome) where the browser has them; elsewhere those stay `null`.
 */
import { FIT_PHASE, pickPoints, planRoute, wheelFrames } from './route';
import type { Move, PhasePlan } from './route';
import { frameStats, longStats } from './stats';
import type { FrameStats, LongFrame, LongStats } from './stats';

export type PhaseResult = FrameStats & {
  key: string;
  label: string;
  ms: number;
  /** Long Animation Frames (Chrome 123+): count, blocking time, the worst frame; `null` where the browser has none. */
  loaf: LongStats | null;
  /** Long tasks, when the browser has those but not Long Animation Frames. */
  longTasks: LongStats | null;
  /** Live screens on the board when the phase ended. */
  live: number;
  /** After the zoom-ins of the phase: the longest wait until every card in view had its live screen (ms). */
  liveAfterMs: number | null;
  /** A wait for live screens that gave up (5 s). */
  liveTimedOut: boolean;
};

export type Board = { root: HTMLElement; world: HTMLElement; fit: () => void };

const SETTLE_STILL_MS = 500;
const SETTLE_MIN_MS = 600;
const SETTLE_MAX_MS = 10_000;
const LIVE_MAX_MS = 5000;

const frame = () => new Promise<number>((r) => requestAnimationFrame(r));

/** The zoom the world is drawn at (the camera's `k`), read from its transform; once per phase, never while measuring. */
export const zoomOf = (world: HTMLElement) => {
  const t = getComputedStyle(world).transform;

  return !t || t === 'none' ? 1 : new DOMMatrixReadOnly(t).a;
};

const liveCount = (root: HTMLElement) => root.getElementsByClassName('pd-card__inner').length;

/** The board's cards (their frames) in the board's own pixels, in the board's order. */
const cardRects = (root: HTMLElement) => {
  const box = root.getBoundingClientRect();

  return [...root.querySelectorAll<HTMLElement>('[data-pd-card]')].map((card) => {
    const r = (card.querySelector('.pd-card__frame') ?? card).getBoundingClientRect();

    return { card, x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
  });
};

/** Listens for long frames (or long tasks) for the whole run; `null` where the browser has neither. */
const watchLong = () => {
  const types = (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes) || [];
  const loaf = types.includes('long-animation-frame');
  const type = loaf ? 'long-animation-frame' : types.includes('longtask') ? 'longtask' : null;
  const entries: LongFrame[] = [];

  if (!type) return { loaf, type, entries, stop: () => {} };
  const obs = new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      const blocking = (e as PerformanceEntry & { blockingDuration?: number }).blockingDuration;

      entries.push({ start: e.startTime, duration: e.duration, blocking: blocking ?? Math.max(0, e.duration - 50) });
    }
  });

  obs.observe({ type, buffered: false });

  return { loaf, type, entries, stop: () => obs.disconnect() };
};

type Recorder = { stamps: number[]; liveAfter: number[]; liveTimedOut: boolean };

/** Plays one move, recording every frame's timestamp. */
const play = async (m: Move, b: Board, rec: Recorder) => {
  const tick = async () => {
    rec.stamps.push(await frame());
  };

  if (m.kind === 'fit') {
    b.fit();
    await tick();

    return;
  }
  if (m.kind === 'zoom' || m.kind === 'pan') {
    const box = b.root.getBoundingClientRect();
    const mid = { x: box.width / 2, y: box.height / 2 };

    for (const w of wheelFrames(m)) {
      await tick();
      const at = w.at ?? mid;

      b.root.dispatchEvent(
        new WheelEvent('wheel', {
          deltaX: w.deltaX,
          deltaY: w.deltaY,
          deltaMode: 0,
          ctrlKey: w.ctrlKey,
          clientX: box.left + at.x,
          clientY: box.top + at.y,
          bubbles: true,
          cancelable: true,
        }),
      );
    }
    // the controller applies the last event on the next frame
    await tick();

    return;
  }
  if (m.kind === 'pause') {
    const until = performance.now() + m.ms;

    while (performance.now() < until) await tick();

    return;
  }
  if (m.kind === 'settle') {
    const start = performance.now();
    let count = liveCount(b.root);
    let since = start;

    for (;;) {
      await tick();
      const now = performance.now();
      const n = liveCount(b.root);

      if (n !== count) {
        count = n;
        since = now;
      }
      if (now - start >= SETTLE_MAX_MS) return;
      if (now - since >= SETTLE_STILL_MS && now - start >= SETTLE_MIN_MS) return;
    }
  }
  // live: the cards in view, read once now that the hand stopped, then only whether each has its screen
  const start = performance.now();
  const box = { w: b.root.clientWidth, h: b.root.clientHeight };
  const inView = cardRects(b.root)
    .filter((r) => r.x < box.w && r.x + r.w > 0 && r.y < box.h && r.y + r.h > 0)
    .map((r) => r.card);

  for (;;) {
    if (inView.every((c) => c.querySelector('.pd-card__inner'))) {
      rec.liveAfter.push(Math.round(performance.now() - start));

      return;
    }
    if (performance.now() - start >= LIVE_MAX_MS) {
      rec.liveAfter.push(LIVE_MAX_MS);
      rec.liveTimedOut = true;

      return;
    }
    await tick();
  }
};

/** Plays a phase: its setup unmeasured, then the measured moves, then a wait until the board is still again. */
const runPhase = async (p: PhasePlan, b: Board, long: ReturnType<typeof watchLong>): Promise<PhaseResult> => {
  const unmeasured: Recorder = { stamps: [], liveAfter: [], liveTimedOut: false };

  for (const m of p.setup) await play(m, b, unmeasured);
  const rec: Recorder = { stamps: [], liveAfter: [], liveTimedOut: false };
  const from = performance.now();

  rec.stamps.push(await frame());
  for (const m of p.moves) await play(m, b, rec);
  const to = performance.now();
  const live = liveCount(b.root);
  // long frames are reported a little after they end
  await frame();
  await frame();
  const result: PhaseResult = {
    key: p.key,
    label: p.label,
    ms: Math.round(to - from),
    ...frameStats(rec.stamps),
    loaf: long.loaf ? longStats(long.entries, from, to) : null,
    longTasks: !long.loaf && long.type ? longStats(long.entries, from, to) : null,
    live,
    liveAfterMs: rec.liveAfter.length ? Math.max(...rec.liveAfter) : null,
    liveTimedOut: rec.liveTimedOut,
  };

  // idle between phases, not measured
  await play({ kind: 'settle' }, b, unmeasured);

  return result;
};

export type RouteRun = { phases: PhaseResult[]; totalMs: number; fitK: number; longFrames: string | null };

/**
 * The whole route: fit, then the planned phases from where the fit left the camera. `onPhase` is told before each
 * phase starts (for the progress in the panel).
 */
export const runRoute = async (
  b: Board,
  onPhase: (index: number, total: number, label: string) => void,
): Promise<RouteRun> => {
  const long = watchLong();
  const t0 = performance.now();
  const phases: PhaseResult[] = [];

  try {
    const total = 1 + planRoute({ fitK: 1, size: { w: 1, h: 1 }, points: [] }).length;

    onPhase(0, total, FIT_PHASE.label);
    phases.push(await runPhase(FIT_PHASE, b, long));
    const fitK = zoomOf(b.world);
    const size = { w: b.root.clientWidth, h: b.root.clientHeight };
    const plan = planRoute({ fitK, size, points: pickPoints(cardRects(b.root), size) });

    for (const [i, p] of plan.entries()) {
      onPhase(i + 1, total, p.label);
      phases.push(await runPhase(p, b, long));
    }

    return { phases, totalMs: Math.round(performance.now() - t0), fitK, longFrames: long.type };
  } finally {
    long.stop();
  }
};
