/**
 * Prototype navigation. Screens live at `#/s/<id>`; the viewer owns the routes, screens only call `goTo` / `goBack`
 * (usually through `<Link>`), so a screen never needs to know where it is shown.
 */
export const screenHash = (id: string) => `#/s/${encodeURIComponent(id)}`;

/**
 * How a screen becomes an address and an address a screen, when it is not the viewer's `#/s/<id>`: an exported prototype
 * numbers its screens instead, so their ids stay out of its addresses. `hashOf` may answer `undefined` for a screen the
 * host does not show: the link then does nothing.
 */
export type ScreenRoutes = {
  hashOf: (id: string) => string | undefined;
  idOf: (hash: string) => string | undefined;
};

let parents: Record<string, string | undefined> = {};
let routes: ScreenRoutes | undefined;

/** Registers each screen's logical parent (`meta.back`). Called by the viewer. */
export const registerParents = (screens: { id: string; back?: string }[]) => {
  parents = Object.fromEntries(screens.map((s) => [s.id, s.back]));
};

/** Replaces `#/s/<id>` with other addresses (`undefined` goes back to them). Called by an exported prototype, never by the viewer. */
export const registerRoutes = (next: ScreenRoutes | undefined) => {
  routes = next;
};

export const currentScreenId = (): string | undefined => {
  if (routes) return routes.idOf(window.location.hash);
  const m = /^#\/s\/([^?]+)/.exec(window.location.hash);

  return m ? decodeURIComponent(m[1]!) : undefined;
};

export const goTo = (id: string) => {
  const hash = routes ? routes.hashOf(id) : screenHash(id);

  if (hash) window.location.hash = hash;
};

/** Logical back: the screen's parent if it has one, otherwise browser history. */
export const goBack = () => {
  const id = currentScreenId();
  const parent = id ? parents[id] : undefined;

  if (parent) goTo(parent);
  else window.history.back();
};
