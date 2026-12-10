// ALPHA ONLY (experiment, ALPHA-ONLY.md): how the board draws its screens while it moves. Off by default.

import { FAR_BELOW } from './detail';

/**
 * An experiment on the board's smoothness with integrated graphics (Jakub, 10.12.2026: try it, he judges how it feels).
 * At rest the screens are exactly as without it; it changes only what is drawn while the camera moves, until it has
 * stood still for `STOP_MS`:
 * - `glass`: close up, the blur behind frosted glass is left out while the board moves (as it is far away). Each blur is
 *   a pass of its own for the graphics card on every frame (Chromium gives each backdrop-filter a render surface). The
 *   switch itself costs: turning the class on and off makes the browser restyle every element of every screen, once at
 *   the start and once at the end of a move; judge the mode with that in.
 * - `stretch`: while zooming step by step, the browser keeps the screens as it drew them and stretches them
 *   (`will-change: transform`) instead of drawing every screen again at each step (Chrome re-rasters a layer whenever
 *   its scale changes, since Chrome 53); once the camera stops they are drawn sharp again. Only from `STRETCH_FROM` up:
 *   Chrome never keeps such a picture below a quarter of its size, so far out it would draw the whole page large.
 * - `both`.
 */
export type Motion = 'off' | 'glass' | 'stretch' | 'both';

export const MOTIONS: readonly Motion[] = ['off', 'glass', 'stretch', 'both'];
const KEY = 'pd.alpha.motion';
/** The camera has stopped once it has not moved for this long (ms). */
export const STOP_MS = 150;
/** A zoom step bigger than this ratio is a jump (Fit, a key, a jump to a screen), not a step of a gesture. */
const MAX_STEP = 1.5;
/** Stretch only from this zoom up (see above). */
const STRETCH_FROM = 0.3;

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

/** What a camera step from zoom `from` to `to` does in mode `m`. Pure, for the tests. */
export const motionStep = (m: Motion, from: number, to: number) => {
  const step = Number.isFinite(from) && from > 0 ? to / from : Number.POSITIVE_INFINITY;
  const gesture = step !== 1 && step < MAX_STEP && step > 1 / MAX_STEP;

  return {
    stretch: (m === 'stretch' || m === 'both') && gesture && Math.min(from, to) >= STRETCH_FROM,
    // far away the glass is left out anyway (board/detail.ts)
    glass: (m === 'glass' || m === 'both') && to >= FAR_BELOW,
  };
};

/**
 * The rule that leaves out the glass while moving. Put on the page only by this experiment, only when its mode is on:
 * a stylesheet of the viewer never reaches into a screen but far away (e2e/untouched-screens).
 */
const GLASS_RULE =
  '.pd-world.is-moving [data-pd-content] * { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }';

const glassRule = () => {
  if (document.getElementById('pd-alpha-motion')) return;
  const style = document.createElement('style');

  style.id = 'pd-alpha-motion';
  style.textContent = GLASS_RULE;
  document.head.append(style);
};

/** Follows the camera on `world`: `moved` on every camera change, `release` when the view goes away. */
export const motionOf = (world: HTMLElement, mode: () => Motion = motionMode) => {
  let stretched = false;
  let glassOff = false;
  let k = Number.NaN;
  let timer = 0;

  const stop = () => {
    // the sharp picture: dropping the hint makes the browser draw the screens again at the zoom they are at
    if (stretched) world.style.willChange = '';
    if (glassOff) world.classList.remove('is-moving');
    stretched = false;
    glassOff = false;
  };

  return {
    moved: (zoom: number) => {
      const m = mode();
      const from = k;
      const step = motionStep(m, from, zoom);

      k = zoom;
      if (m === 'off') return;
      // a jump or far out: draw sharp at once (a pan keeps the zoom and goes on stretching)
      if (stretched && zoom !== from && !step.stretch) stop();
      if (step.stretch && !stretched) {
        stretched = true;
        world.style.willChange = 'transform';
      }
      if (step.glass && !glassOff) {
        glassOff = true;
        glassRule();
        world.classList.add('is-moving');
      }
      if (!stretched && !glassOff) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(stop, STOP_MS);
    },
    release: () => {
      window.clearTimeout(timer);
      stop();
    },
  };
};
