/** A rectangle on the screen, in the window's own pixels (what `getBoundingClientRect` gives). */
export type Box = { left: number; top: number; width: number; height: number };
export type Size = { width: number; height: number };

/** Space between the button and its tooltip. */
const GAP = 8;
/** The tooltip never comes closer than this to the window's edge. */
const EDGE = 8;

/**
 * Where the tooltip of an icon button stands: under the button, centred on it; above it when there is no room below;
 * and always inside the window. Pure, so the rules can be tested without a browser.
 */
export const placeTip = (target: Box, tip: Size, win: Size): { left: number; top: number; side: 'bottom' | 'top' } => {
  const below = target.top + target.height + GAP;
  const above = target.top - GAP - tip.height;
  const side = below + tip.height <= win.height - EDGE || above < EDGE ? 'bottom' : 'top';
  const wanted = side === 'bottom' ? below : above;
  const centred = target.left + target.width / 2 - tip.width / 2;

  return {
    side,
    // a tooltip taller or wider than the window keeps its top left corner in sight
    top: Math.max(EDGE, Math.min(wanted, win.height - tip.height - EDGE)),
    left: Math.max(EDGE, Math.min(centred, win.width - tip.width - EDGE)),
  };
};
