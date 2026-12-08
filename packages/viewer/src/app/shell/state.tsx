import { createContext, useCallback, useContext, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';

import type { ChangeView, Status, VersionChoices } from '@uncool-pro/orbito-core';

import { recall, remember } from '../../remembered';
import { useViewer } from '../context';
import { changeViewKey, recallChangeView } from './changeView';
import { toggleBoth, togglePanelState } from './panels';
import type { PanelState } from './panels';
import { availableSeats, recallSeat, SEAT_KEY, SEATS, seatFor } from './seats';
import type { Seat, SeatId } from './seats';

/**
 * State shared by the whole app shell, so it survives switching between board, flows and prototype:
 * the selected screen, view options, the active canvas (zoom controls of the island) and panel visibility.
 */
export type ViewOptions = { statusFilter: Status | ''; wheelZooms: boolean };

/** What the island's zoom controls drive: registered by the board or the flows diagram while it is shown. */
export type CanvasApi = { zoomBy: (factor: number) => void; fit: () => void };

type Shell = {
  selected: string | null;
  /** Select a screen; `focus` also asks the canvas to bring it into view. */
  select: (id: string | null, opts?: { focus?: boolean }) => void;
  /** Increments on every focus request; canvases react to it. */
  focusTick: number;
  options: ViewOptions;
  setOptions: (patch: Partial<ViewOptions>) => void;
  canvas: { current: CanvasApi | null };
  drawerOpen: boolean;
  inspectorOpen: boolean;
  togglePanel: (which: 'drawer' | 'inspector') => void;
  /** Hide both panels (the ones that are open are remembered), or bring back the ones that were open: Ctrl+\ (Cmd+\), like Figma's Show/Hide UI. */
  toggleBothPanels: () => void;
  /** The point of view: what fills the drawer, the right panel and the overlays. Remembered on this computer. */
  seat: Seat;
  /** The seats this project offers (the first is always `product`). */
  seats: Seat[];
  setSeat: (id: SeatId) => void;
  /** Which screens the board and the prototype show: only the approved ones, or those and the changes waiting. Remembered per seat. */
  changeView: ChangeView;
  setChangeView: (view: ChangeView) => void;
  /** In Latest, the version a person chose on a screen's card, by the approved screen it stands in the place of. Kept for the session; the global switch clears it. */
  versionChoices: VersionChoices;
  chooseVersion: (place: string, screen: string) => void;
  /** Width of the right panel while it shows code (the dev seat), dragged at its edge. */
  codeWidth: number;
  setCodeWidth: (w: number) => void;
  /** The screen whose comments show in the bubble next to it (board or prototype), or null. */
  commentsOn: string | null;
  openComments: (id: string | null) => void;
};

const ShellContext = createContext<Shell | null>(null);

export const useShell = (): Shell => {
  const s = useContext(ShellContext);

  if (!s) throw new Error('orbito: shell context missing');

  return s;
};

/** The seat in use: components ask what it puts in their slot (`useSeat().inspector`), never which seat it is. */
export const useSeat = (): Seat => useShell().seat;

const narrow = () => typeof window !== 'undefined' && window.innerWidth < 900;

export const ShellProvider = ({ children }: { children: ReactNode }) => {
  const [selected, setSelected] = useState<string | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const [options, setOpts] = useState<ViewOptions>(() => ({
    statusFilter: '',
    wheelZooms: recall('pd.wheelZooms') === '1',
  }));
  // which panels are open, and which were open the last time one was (what the key brings back)
  const [{ now: panels }, setPanels] = useState<PanelState>(() => {
    const open = { drawer: !narrow(), inspector: !narrow() };

    return { now: open, before: open.drawer ? open : { drawer: true, inspector: true } };
  });
  const { drawer: drawerOpen, inspector: inspectorOpen } = panels;
  const { satellites } = useViewer();
  const [chosen, setChosen] = useState<SeatId>(() => recallSeat(recall, remember));
  const seats = useMemo(() => availableSeats(satellites), [satellites]);
  const seat = seatFor(chosen, seats);
  const [views, setViews] = useState<Record<string, ChangeView>>(() =>
    Object.fromEntries(SEATS.map((s) => [s.id, recallChangeView(recall, s)])),
  );
  const changeView = views[seat.id] ?? seat.changes;
  const [versionChoices, setChoices] = useState<VersionChoices>({});
  const [codeWidth, setWidth] = useState(() => Number(recall('pd.codeWidth')) || 420);
  const [commentsOn, openComments] = useState<string | null>(null);
  const canvas = useRef<CanvasApi | null>(null);

  const select = useCallback((id: string | null, opts?: { focus?: boolean }) => {
    setSelected(id);
    if (opts?.focus) setFocusTick((n) => n + 1);
  }, []);
  const setOptions = useCallback((patch: Partial<ViewOptions>) => {
    setOpts((o) => {
      const next = { ...o, ...patch };

      remember('pd.wheelZooms', next.wheelZooms ? '1' : '0');

      return next;
    });
  }, []);
  const setSeat = useCallback((id: SeatId) => {
    setChosen(id);
    remember(SEAT_KEY, id);
  }, []);
  const setChangeView = useCallback(
    (view: ChangeView) => {
      setViews((v) => ({ ...v, [seat.id]: view }));
      // the switch for the whole project starts every card from its default again
      setChoices({});
      remember(changeViewKey(seat), view);
    },
    [seat],
  );
  const chooseVersion = useCallback(
    (place: string, screen: string) => setChoices((c) => ({ ...c, [place]: screen })),
    [],
  );
  const setCodeWidth = useCallback((w: number) => {
    setWidth(w);
    remember('pd.codeWidth', String(w));
  }, []);
  const togglePanel = useCallback((which: 'drawer' | 'inspector') => setPanels((p) => togglePanelState(p, which)), []);
  const toggleBothPanels = useCallback(() => setPanels(toggleBoth), []);

  const value = useMemo(
    () => ({
      selected,
      select,
      focusTick,
      options,
      setOptions,
      canvas,
      drawerOpen,
      inspectorOpen,
      togglePanel,
      toggleBothPanels,
      seat,
      seats,
      setSeat,
      changeView,
      setChangeView,
      versionChoices,
      chooseVersion,
      codeWidth,
      setCodeWidth,
      commentsOn,
      openComments,
    }),
    [
      selected,
      select,
      focusTick,
      options,
      setOptions,
      drawerOpen,
      inspectorOpen,
      togglePanel,
      toggleBothPanels,
      seat,
      seats,
      setSeat,
      changeView,
      setChangeView,
      versionChoices,
      chooseVersion,
      codeWidth,
      setCodeWidth,
      commentsOn,
    ],
  );

  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
};

// ---- zoom level: written by canvases every frame, read by the island; kept outside React state so panning never re-renders the app
let zoom = 1;
const zoomSubs = new Set<() => void>();

export const setZoom = (k: number) => {
  if (Math.abs(k - zoom) < 0.001) return;
  zoom = k;
  zoomSubs.forEach((f) => f());
};

export const useZoom = () =>
  useSyncExternalStore(
    (f) => {
      zoomSubs.add(f);

      return () => zoomSubs.delete(f);
    },
    () => zoom,
  );

// ---- extra inspector content a view provides when nothing is selected (legend, findings)
let extra: ReactNode = null;
const extraSubs = new Set<() => void>();

export const setInspectorExtra = (node: ReactNode) => {
  extra = node;
  extraSubs.forEach((f) => f());
};

export const useInspectorExtra = () =>
  useSyncExternalStore(
    (f) => {
      extraSubs.add(f);

      return () => extraSubs.delete(f);
    },
    () => extra,
  );
