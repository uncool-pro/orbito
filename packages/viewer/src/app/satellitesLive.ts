import { useSyncExternalStore } from 'react';
import type { SatelliteView, Team } from '@uncool-pro/orbito-core';

/**
 * The satellites as the dev server last pushed them: a satellite switched on or off (on the Satellites page, by hand or
 * by an update) reaches the open board in place, with the team it brings, so nothing reloads and the person stays where
 * they were (the address, the camera, the panels). Before any push, the board keeps what it was loaded with.
 */
export type PushedSatellites = { satellites: SatelliteView[]; team: Team | null };

let pushed: PushedSatellites | null = null;
const listeners = new Set<() => void>();

const hot = (import.meta as unknown as { hot?: { on: (event: string, cb: (data: PushedSatellites) => void) => void } })
  .hot;

hot?.on('orbito:satellites', (data) => {
  pushed = data;
  for (const l of listeners) l();
});

const subscribe = (l: () => void) => {
  listeners.add(l);

  return () => {
    listeners.delete(l);
  };
};

/** What the dev server pushed last, or `null` while it has pushed nothing since the board loaded. */
export const usePushedSatellites = () => useSyncExternalStore(subscribe, () => pushed);
