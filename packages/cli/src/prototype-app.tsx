/**
 * The exported prototype's app (`orbito export --prototype`): one screen at a time, the links of the screens followed,
 * nothing of Orbito around it. Built by `prototype.ts` with the plan in `virtual:orbito/prototype`.
 *
 * Addresses are `#/<n>` (a screen's number, never its id), so the folder works from any static host, from a subfolder
 * and from the disk. A web page fills the window; a phone or tablet screen stands in the middle at its own size (smaller
 * when the window is too low), and fills the window on a narrow one, as on the device itself. The screen is only framed
 * and scaled, never restyled.
 */
import { Component, StrictMode, useEffect, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

import { FrameContext, registerParents, registerRoutes } from '@uncool-pro/orbito-runtime';
import { components, from, screens, to } from 'virtual:orbito/prototype';

/** Room around a framed device screen, and the width under which a device screen fills the window. */
const ROOM = 24;
const NARROW = 600;

const numberOf = (hash: string): number | undefined => {
  const m = /^#\/(\d+)$/.exec(hash);
  const n = m ? Number(m[1]) - 1 : -1;

  return n >= 0 && n < screens.length ? n : undefined;
};
const hashOf = (n: number) => `#/${n + 1}`;

registerParents(screens);
registerRoutes({
  // a link leads to a number; from some screens a link leads elsewhere (a new screen a change puts between two)
  hashOf: (id) => {
    const here = numberOf(window.location.hash) ?? 0;
    const n = from[here]?.[id] ?? to[id];

    return n === undefined ? undefined : hashOf(n);
  },
  idOf: (hash) => {
    const n = numberOf(hash);

    return n === undefined ? undefined : screens[n]?.id;
  },
});

const useHere = (): number => {
  const [hash, setHash] = useState(window.location.hash);

  useEffect(() => {
    const on = () => setHash(window.location.hash);

    window.addEventListener('hashchange', on);

    return () => window.removeEventListener('hashchange', on);
  }, []);

  return numberOf(hash) ?? 0;
};

const useWindow = () => {
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight });

  useEffect(() => {
    const on = () => setSize({ width: window.innerWidth, height: window.innerHeight });

    window.addEventListener('resize', on);

    return () => window.removeEventListener('resize', on);
  }, []);

  return size;
};

/** A screen that throws shows a line instead of an empty page; the next screen starts clean. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <p className="app__error">This screen could not be shown.</p> : this.props.children;
  }
}

const App = () => {
  const here = useHere();
  const win = useWindow();
  const screen = screens[here]!;
  const Screen = components[here] as ComponentType;
  const { frame } = screen;
  // a page, and a device screen on a narrow window, take the window's size; a device screen elsewhere keeps its own
  const fills = frame.kind === 'page' || win.width < NARROW || win.width < frame.width;
  const viewport = fills ? { ...frame, width: win.width, height: win.height } : frame;
  const zoom = fills ? 1 : Math.min(1, (win.width - 2 * ROOM) / frame.width, (win.height - 2 * ROOM) / frame.height);

  return (
    <div className="app">
      <div className={`app__screen${fills ? '' : ' app__screen--framed'}`} style={zoom === 1 ? undefined : { zoom }}>
        <FrameContext.Provider value={{ mode: 'screen', viewport }}>
          <Guard key={here}>
            <Screen key={here} />
          </Guard>
        </FrameContext.Provider>
      </div>
    </div>
  );
};

// an address that names no screen of this prototype opens the first one
if (numberOf(window.location.hash) === undefined) window.history.replaceState(null, '', hashOf(0));
createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
