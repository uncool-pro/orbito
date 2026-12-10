// ALPHA ONLY (experiment, ALPHA-ONLY.md): how the board draws its screens while it moves. Off by default.

import { FAR_BELOW } from './detail';

/**
 * An experiment on the board's smoothness with integrated graphics (Jakub, 10.12.2026: try it, he judges how it feels).
 * At rest the screens are exactly as without it; it changes only what is drawn while the camera moves, until it has
 * stood still for `STOP_MS`. Results on his MacBook: `notatki/perf-mac-2026-12-10.md` (outside the repository).
 * - `glass`: close up, the blur behind frosted glass is left out while the board moves (as it is far away). Each blur is
 *   a pass of its own for the graphics card on every frame (Chromium gives each backdrop-filter a render surface): on
 *   his MacBook a pan at 50% went from 19 to 57 frames a second. Only the elements that have glass are touched, through
 *   a held animation that is cancelled at the stop (their own styles are never changed): a class on the world made the
 *   browser restyle every element of every screen at each start and stop (frames of up to 5 s).
 * - `stretch`: while zooming, the browser keeps the screens as it drew them and stretches them (`will-change:
 *   transform`) instead of drawing every screen again at each step (Chrome re-rasters a layer whenever its scale
 *   changes). The kept picture is drawn again once the zoom is `RASTER_RATIO` away from the zoom it was drawn at (the
 *   way Chrome's own pinch zoom and map tiles work), and sharp once the camera stops. A pan draws nothing again anyway,
 *   so a pan of a few steps ends the stretch.
 * - `both`.
 */
export type Motion = 'off' | 'glass' | 'stretch' | 'both';

export const MOTIONS: readonly Motion[] = ['off', 'glass', 'stretch', 'both'];
const KEY = 'pd.alpha.motion';
/** The camera has stopped once it has not moved for this long (ms). */
export const STOP_MS = 150;
/** A zoom step bigger than this ratio is a jump (Fit, a key, a jump to a screen), not a step of a gesture. */
const MAX_STEP = 1.5;
/** A kept picture is stretched at most this much either way before it is drawn again at the zoom of the moment. */
export const RASTER_RATIO = 2;
/** This many pan steps in a row, with no zoom, end the stretch. */
export const PAN_STEPS = 3;

export const motionMode = (): Motion => {
  try {
    const v = localStorage.getItem(KEY) as Motion | null;

    return v && MOTIONS.includes(v) ? v : 'off';
  } catch {
    return 'off';
  }
};

export const setMotionMode = (m: Motion) => {
  try {
    if (m === 'off') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, m);
  } catch {
    /* storage unavailable */
  }
};

/** What a camera step from zoom `from` to `to` is in mode `m`. Pure, for the tests. */
export const motionStep = (m: Motion, from: number, to: number) => {
  const step = Number.isFinite(from) && from > 0 ? to / from : Number.POSITIVE_INFINITY;
  const jump = !(step < MAX_STEP && step > 1 / MAX_STEP);

  return {
    jump,
    stretch: (m === 'stretch' || m === 'both') && !jump && step !== 1,
    // far away the glass is left out anyway (board/detail.ts)
    glass: (m === 'glass' || m === 'both') && to >= FAR_BELOW,
  };
};

/** Whether a picture drawn at zoom `drawn` may still be stretched to `zoom`. */
export const keepsPicture = (drawn: number, zoom: number) =>
  zoom <= drawn * RASTER_RATIO && zoom >= drawn / RASTER_RATIO;

/** The browser's idle callback where it has one (Safari only lately), else a short wait. */
const idle = (f: () => void): number =>
  typeof window.requestIdleCallback === 'function'
    ? window.requestIdleCallback(f, { timeout: 1000 })
    : window.setTimeout(f, 200);
const cancelIdle = (id: number) => {
  if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(id);
  else window.clearTimeout(id);
};

const hasGlass = (el: Element) => {
  const s = getComputedStyle(el) as CSSStyleDeclaration & { webkitBackdropFilter?: string };
  const f = s.backdropFilter || s.webkitBackdropFilter || 'none';

  return f !== 'none';
};

/**
 * The elements with glass in the screens on the board, found once per screen while the browser is idle (a few
 * milliseconds at a time), never far away (there the far rule hides the glass from the computed style).
 */
const glassFinder = (world: HTMLElement) => {
  const found = new WeakMap<Element, Element[]>();
  let pending = 0;

  const scan = () => {
    pending = 0;
    if (world.classList.contains('is-far')) return;
    const start = performance.now();

    for (const root of world.querySelectorAll('[data-pd-content]')) {
      if (found.has(root)) continue;
      found.set(root, [...root.querySelectorAll('*')].filter(hasGlass));
      if (performance.now() - start > 8) {
        later();
        return;
      }
    }
  };
  const later = () => {
    if (!pending) pending = idle(scan);
  };

  return {
    later,
    now: () =>
      [...world.querySelectorAll('[data-pd-content]')].flatMap((root) =>
        (found.get(root) ?? []).filter((el) => el.isConnected),
      ),
    release: () => {
      if (pending) cancelIdle(pending);
      pending = 0;
    },
  };
};

/** Follows the camera on `world`: `moved` on every camera change, `release` when the view goes away. */
export const motionOf = (world: HTMLElement, mode: () => Motion = motionMode) => {
  const glass = glassFinder(world);
  let held: Animation[] = [];
  let glassOff = false;
  let stretched = false;
  /** The zoom the kept picture was drawn at. */
  let drawn = Number.NaN;
  let panSteps = 0;
  let redraw = 0;
  let k = Number.NaN;
  let timer = 0;

  const stopStretch = () => {
    if (!stretched) return;
    stretched = false;
    window.cancelAnimationFrame(redraw);
    // dropping the hint makes the browser draw the screens sharp at the zoom they are at
    world.style.willChange = '';
  };
  const glassBack = () => {
    for (const a of held) a.cancel();
    held = [];
    glassOff = false;
  };
  const stop = () => {
    stopStretch();
    glassBack();
    // screens that came on the board during the move: find their glass before the next one
    if (mode() !== 'off') glass.later();
  };

  if (mode() !== 'off') glass.later();

  return {
    moved: (zoom: number) => {
      const m = mode();
      const from = k;
      const step = motionStep(m, from, zoom);

      k = zoom;
      if (m === 'off') {
        if (stretched || glassOff) stop();
        return;
      }
      if (stretched) {
        if (step.jump) stopStretch();
        else if (zoom === from) {
          panSteps += 1;
          if (panSteps >= PAN_STEPS) stopStretch();
        } else {
          panSteps = 0;
          if (!keepsPicture(drawn, zoom)) {
            // one frame without the hint draws the screens at this zoom; the hint then keeps that picture
            drawn = zoom;
            world.style.willChange = '';
            window.cancelAnimationFrame(redraw);
            redraw = window.requestAnimationFrame(() => {
              if (stretched) world.style.willChange = 'transform';
            });
          }
        }
      } else if (step.stretch) {
        stretched = true;
        drawn = from;
        panSteps = 0;
        world.style.willChange = 'transform';
      }
      if (step.glass && !glassOff) {
        glassOff = true;
        held = glass.now().map((el) => {
          const a = el.animate(
            [
              { backdropFilter: 'none', webkitBackdropFilter: 'none' },
              { backdropFilter: 'none', webkitBackdropFilter: 'none' },
            ],
            { duration: 1e9, fill: 'both' },
          );

          a.pause();
          return a;
        });
      }
      if (!stretched && !glassOff) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(stop, STOP_MS);
    },
    release: () => {
      window.clearTimeout(timer);
      stop();
      glass.release();
    },
  };
};
