import { useSyncExternalStore } from 'react';

/**
 * Zoom of the prototype: pure steps, and the one value that outlives a screen. The prototype shows one screen at a time and
 * the next screen is a new view, so the level is kept here (outside React state, like the board's zoom) and the prototype
 * gives it up when you leave it. `null` is Fit: the screen as large as the stage allows, never past its real size.
 */
export const PROTO_ZOOM = { min: 0.25, max: 4 } as const;

/** One step of the buttons and the keys: a quarter, as on the board. */
export const STEP_IN = 1.25;
export const STEP_OUT = 0.8;

const clamp = (k: number) => Math.min(PROTO_ZOOM.max, Math.max(PROTO_ZOOM.min, k));

/**
 * The zoom after one step of `factor`. A step that would pass 100% (the size the screen was designed for) lands on it
 * instead, so the real size is always one press away, on the way in and on the way out.
 */
export const stepZoom = (current: number, factor: number): number => {
  const next = clamp(current * factor);

  if ((current < 1 && next > 1) || (current > 1 && next < 1)) return 1;

  return next;
};

/** Fit: a screen wider than the room is scaled down to it (never below 40%, then the stage scrolls), never up past real size. A phone keeps room for its bezel. */
export const fitZoom = (room: number, width: number, kind: 'page' | 'device'): number =>
  Math.max(0.4, Math.min(1, room / (kind === 'page' ? width : width + 40)));

// ---- the level, shared by the screens of one visit to the prototype
let level: number | null = null;
const subs = new Set<() => void>();

export const setProtoZoom = (k: number | null) => {
  const next = k === null ? null : clamp(k);

  if (next === level) return;
  level = next;
  subs.forEach((f) => f());
};

export const getProtoZoom = () => level;

/** Fit again: leaving the prototype. */
export const resetProtoZoom = () => setProtoZoom(null);

export const useProtoZoom = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);

      return () => subs.delete(f);
    },
    () => level,
  );
