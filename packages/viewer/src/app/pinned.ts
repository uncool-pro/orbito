import { useSyncExternalStore } from 'react';

/**
 * The element of a screen on the board that measuring is pinned to: a click on the selected screen while measuring is on
 * pins it, hovering another element then shows the distance between the two, and in the Dev mode the right panel reads
 * it with its tokens. One element for the whole board, kept outside React so that the board does not render again when
 * it changes: only the measuring layer and the panel that read it do. Set by `Measure` (board) alone; it lets go of it
 * when it stops measuring.
 */
let pinned: Element | null = null;
const listeners = new Set<() => void>();

export const getPinned = (): Element | null => pinned;

export const setPinned = (el: Element | null) => {
  if (pinned === el) return;
  pinned = el;
  for (const f of listeners) f();
};

const subscribe = (f: () => void) => {
  listeners.add(f);

  return () => {
    listeners.delete(f);
  };
};

export const usePinned = (): Element | null => useSyncExternalStore(subscribe, getPinned, getPinned);
