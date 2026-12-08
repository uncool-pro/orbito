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
