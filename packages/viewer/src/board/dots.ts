import type { Camera } from '../canvas/camera';
import { holdTransform } from '../canvas/place';
import type { Placer } from '../canvas/place';

/**
 * The dotted background of the board. The dots stay the same size on screen at every zoom; only their spacing follows
 * the camera. Zoomed far out the spacing of the grid (24 board pixels) would shrink to a couple of screen pixels, the
 * dots would touch and the board would turn into a dark grey fill. Below a minimum gap every second dot is left out
 * (the grid doubles), as in Figma, so the background looks the same at any distance.
 */
export const DOT_GRID = 24;
/** The smallest gap between dots on screen, in pixels; the grid doubles until it is at least this. */
export const MIN_DOT_GAP = 12;

/** The spacing of the dots on screen at zoom `k`: the grid times `k`, doubled as often as needed. */
export const dotStep = (k: number) => {
  let step = DOT_GRID * k;

  if (!(step > 0)) return DOT_GRID;
  while (step < MIN_DOT_GAP) step *= 2;

  return step;
};

/** `a` modulo `n`, always from 0 up to `n`. */
const mod = (a: number, n: number) => ((a % n) + n) % n;

/**
 * Where the layer of dots stands for camera `c`: the spacing, and an offset between one step to the left (or up) and
 * none, so that the dots fall where the board's grid is. The layer is one step bigger than the board each way.
 */
export const dotsAt = (c: Camera) => {
  const step = dotStep(c.k);

  return { step, x: mod(c.x, step) - step, y: mod(c.y, step) - step };
};

/**
 * Moves the dots with the camera. They are a layer of their own (`.pd-dots`), moved by a held transform: the dots
 * used to be the board's own background, moved by `background-position`, and that made the browser paint the board
 * and arrange every layer of every screen again on each frame of a pan (measured on 120 screens at Retina density: a
 * pan painted for 99 ms and the graphics card worked twice as long; with the layer, nothing is painted). Their
 * spacing changes only with the zoom, and only then is the layer drawn again.
 */
export const placeDots = (layer: HTMLElement): Placer => {
  const held = holdTransform(layer);
  let step = 0;

  return {
    place: (c) => {
      const at = dotsAt(c);

      if (at.step !== step) {
        step = at.step;
        layer.style.backgroundSize = `${step}px ${step}px`;
        layer.style.width = `calc(100% + ${step}px)`;
        layer.style.height = `calc(100% + ${step}px)`;
      }
      held.set(`translate(${at.x}px, ${at.y}px)`);
    },
    release: held.release,
  };
};
