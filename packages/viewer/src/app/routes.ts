/**
 * The one place that knows the viewer's addresses and where to go back to.
 * Routes: `#/board[/<page>[/<flow>]]`, `#/flows[/<page>[/<flow>]]`, `#/s/<screen id or code>`, `#/review/<change>[/<screen>]`, `#/ds[/<section>]`, `#/satellites[/<id>]` (`#/skills` leads there), `#/settings`.
 * Anything else is the start, which leads to the board.
 */
import type { Page } from '@uncool-pro/orbito-core';
import { screenHash } from '@uncool-pro/orbito-runtime';

export { screenHash };

/** What the shell calls its view: a canvas, a page. (People read "mode" as the seat, Product or Dev, `shell/seats.ts`.) */
export type Mode = 'board' | 'flows' | 'prototype' | 'ds' | 'satellites' | 'settings';
export type Canvas = 'board' | 'flows';

export type Route =
  | { view: Canvas; page?: string; flow?: string }
  | { view: 'screen'; screen: string }
  | { view: 'ds'; section?: string }
  | { view: 'satellites'; id?: string }
  | { view: 'review'; change: string; screen?: string }
  | { view: 'skills' }
  | { view: 'settings' }
  // ALPHA ONLY (ALPHA-ONLY.md): the measuring page, `#/perf[/<page>]`
  | { view: 'perf'; pageKey?: string }
  | { view: 'start' };

const LAST_CANVAS = 'pd.lastBoard';
const FROM_SETTINGS = 'pd.fromSettings';
const BOARD = '#/board';

/** A malformed address must not break the page: the part stays as it was typed. */
const decode = (part: string) => {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
};

export const parseRoute = (hash: string): Route => {
  const [view, ...rest] = hash.replace(/^#\/?/, '').split('/').map(decode);

  if (view === 'board' || view === 'flows') return { view, page: rest[0] || undefined, flow: rest[1] || undefined };
  if (view === 'ds') return { view, section: rest.join('/') || undefined };
  if (view === 'satellites') return { view, id: rest[0] || undefined };
  if (view === 'settings') return { view };
  // the old address of the skills map: App leads it to the satellites
  if (view === 'skills') return { view };
  // a change waiting for approval; its key is the one in the status file (`change:<key>`), written as one part
  if (view === 'review' && rest[0]) return { view, change: rest[0], screen: rest[1] || undefined };
  if (view === 's' && rest[0]) return { view: 'screen', screen: rest[0].replace(/\?.*$/, '') };
  // ALPHA ONLY (ALPHA-ONLY.md)
  if (view === 'perf') return { view, pageKey: rest[0] || undefined };

  return { view: 'start' };
};

export const canvasHash = (canvas: Canvas, page?: string, flow?: string) => {
  const parts = page ? [page, ...(flow ? [flow] : [])] : [];

  return [`#/${canvas}`, ...parts.map(encodeURIComponent)].join('/');
};

export const dsHash = (section?: string) =>
  ['#/ds', ...(section ? section.split('/').map(encodeURIComponent) : [])].join('/');

/** The review of a change: `change` is its key in the status file (`change:<key>`); `screen` opens it on that screen of the change. */
export const reviewHash = (change: string, screen?: string) =>
  `#/review/${encodeURIComponent(change)}${screen ? `/${encodeURIComponent(screen)}` : ''}`;

export const SATELLITES_HASH = '#/satellites';
export const SETTINGS_HASH = '#/settings';

export const satelliteHash = (id: string) => `${SATELLITES_HASH}/${encodeURIComponent(id)}`;

/** The canvas that stays in view for this mode: everything but the flows diagram leads to the board. */
export const canvasOf = (mode: Mode): Canvas => (mode === 'flows' ? 'flows' : 'board');

/**
 * Whether a board or diagram address names a page (`page`), or a feature of a page (`flow`), that the project does not have
 * at this moment. Most often its flows file is being written or has an error: the view then keeps the address and waits
 * for the file, never moving the person to another page.
 */
export const awayFrom = (pages: readonly Page[], route: Route): 'page' | 'flow' | null => {
  if (route.view !== 'board' && route.view !== 'flows') return null;
  if (!route.page) return null;
  const page = pages.find((p) => p.key === route.page);

  if (!page) return 'page';

  return route.flow && !page.flows.some((f) => f.key === route.flow) ? 'flow' : null;
};

export const go = (hash: string) => {
  window.location.hash = hash;
};

/** The same, without a step in the history: Back still leaves the page, not each tab of it. */
export const goInPlace = (hash: string) => {
  window.location.replace(hash);
};

export const openScreen = (id: string) => go(screenHash(id));

/** One click, two meanings: in the prototype it opens the screen, on a canvas it selects the screen and brings it into view. */
export const pickScreen = (mode: Mode, id: string, select: (id: string, opts: { focus: boolean }) => void) => {
  if (mode === 'prototype') openScreen(id);
  else select(id, { focus: true });
};

/** Whether a flow holds a screen: as a step, a state or a screen of one of its changes. */
const holds = (flow: Page['flows'][number], screen: string) =>
  flow.screens.includes(screen) ||
  (flow.states ?? []).some((st) => st.screen === screen) ||
  (flow.versions ?? []).some((v) => v.screens.some((s) => s.id === screen));

/**
 * Where Board or Flows leads from a screen in the prototype: the whole page the prototype's breadcrumb shows, so the
 * screen is there whichever feature draws it. The board of one feature only when the person came from that feature's
 * board or diagram (`last`, the canvas they last stood on) and its flow holds the screen. The canvas then selects the
 * screen and brings it into view, as search does (`focusOnArrival`).
 */
export const canvasFromScreen = (canvas: Canvas, page: Page | undefined, screen: string, last: Route): string => {
  if (!page) return canvasHash(canvas);
  const flow =
    'page' in last && last.page === page.key && last.flow
      ? page.flows.find((f) => f.key === last.flow && holds(f, screen))
      : undefined;

  return canvasHash(canvas, page.key, flow?.key);
};

/**
 * A screen to show on the canvas the person is about to open: selected, with the camera asked to bring it into view on
 * arrival. The same request as a pick in the search or the left panel (`pickScreen`), so there is one way to it.
 */
export const focusOnArrival = (screen: string, select: (id: string, opts: { focus: boolean }) => void) =>
  select(screen, { focus: true });

export const rememberCanvas = (hash: string) => {
  try {
    sessionStorage.setItem(LAST_CANVAS, hash);
    sessionStorage.removeItem(FROM_SETTINGS);
  } catch {
    /* storage unavailable */
  }
};

/** Where "back" leads from the catalog, the satellites, the settings or a missing screen: the board or diagram the person came from. */
export const lastCanvasHash = () => {
  try {
    return sessionStorage.getItem(LAST_CANVAS) ?? BOARD;
  } catch {
    return BOARD;
  }
};

/** Settings was the last place the person stood: the satellites screen, opened from it, leads back there. */
export const rememberSettings = () => {
  try {
    sessionStorage.setItem(FROM_SETTINGS, '1');
  } catch {
    /* storage unavailable */
  }
};

export const cameFromSettings = () => {
  try {
    return sessionStorage.getItem(FROM_SETTINGS) === '1';
  } catch {
    return false;
  }
};
