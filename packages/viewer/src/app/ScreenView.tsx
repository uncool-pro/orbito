import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ComponentType, PointerEvent as ReactPointerEvent, RefObject } from 'react';

import type { Screen, Viewport } from '@uncool-pro/orbito-core';
import { FrameContext } from '@uncool-pro/orbito-runtime';

import { wheelPixels, wheelZoomFactor } from '../canvas/camera';
import { isControl, isTextField } from '../dom';
import { pathOnComputer, useDevEnv, vscodeLink } from '../dev';
import { useT } from '../i18n';
import { recall, remember } from '../remembered';
import { useOpenCount } from '../comments';
import { Icon } from './icons';
import { ErrorBoundary } from './ErrorBoundary';
import { Hints } from './Hints';
import { ScreenNote, ScreenNoteToggle, useScreenNoteOpen } from './ScreenNote';
import { Measure, useMeasureOn } from './Measure';
import { useCopy } from './useCopy';
import { useViewer } from './context';
import { fitZoom, setProtoZoom, STEP_IN, STEP_OUT, stepZoom, useProtoZoom } from './protoZoom';
import { setZoom, useSeat, useShell } from './shell/state';

// room the stage padding (24 + 24) and a scroll bar take from the width of the area
const STAGE_PAD = 48 + 16;
const SIZE_KEY = 'pd.viewport';
const PHONE_KEY = 'pd.phone';
// a phone screen is also shown on the smallest and the largest phone, around the size it was designed for
const PHONES = { small: 'mobile-small', large: 'mobile-large' } as const;

const Frame = ({ screen, vp, zoom }: { screen: Screen<ComponentType>; vp: Viewport; zoom: number }) => {
  const S = screen.component;

  return (
    // the frame has the size's width, as a card on the board does: a screen whose root has no width of its own
    // (an iframe at `width: 100%`) is as wide as the size says, not as wide as its content happens to be
    <div className="pd-stage__frame" data-pd-content data-comment-anchor={screen.id} style={{ zoom, width: vp.width }}>
      <FrameContext.Provider value={{ mode: 'screen', viewport: vp }}>
        <ErrorBoundary name={screen.code ?? screen.id}>
          <S />
        </ErrorBoundary>
      </FrameContext.Provider>
    </div>
  );
};

// a monitor, a tablet or a phone, by the size's width
const SizeIcon = ({ width }: { width: number }) => (
  <Icon name={width >= 1024 ? 'monitor' : width >= 600 ? 'tablet' : 'smartphone'} size={14} />
);

type Size = { vp: Viewport; label: string; key: string };

/**
 * The sizes the prototype offers for a screen: the sizes of a responsive page, or a phone screen on a small, its own and a
 * large phone. Anything else has one size and no switch.
 */
const sizesOf = (
  screen: Screen<ComponentType>,
  viewports: Record<string, Viewport>,
  phoneLabel: Record<string, string>,
): { sizes: Size[]; store: string } => {
  if (screen.viewports?.length)
    return {
      sizes: screen.viewports
        .map((k) => viewports[k]!)
        .filter(Boolean)
        .map((vp) => ({ vp, key: vp.key, label: vp.label.replace(/ web$/i, '') })),
      store: SIZE_KEY,
    };
  const own = viewports[screen.viewport!]!;
  const small = viewports[PHONES.small];
  const large = viewports[PHONES.large];

  if (own.kind !== 'device' || own.width >= 600 || !small || !large)
    return { sizes: [{ vp: own, key: own.key, label: own.label }], store: SIZE_KEY };

  return {
    sizes: [
      { vp: small, key: 'small', label: phoneLabel.small! },
      { vp: own, key: 'standard', label: phoneLabel.standard! },
      { vp: large, key: 'large', label: phoneLabel.large! },
    ],
    store: PHONE_KEY,
  };
};

// the room the last screen had (the area's width less the stage's padding): the next screen starts from it, so it does not flash at another size
let lastRoom: number | null = null;

const FRAME = '.pd-stage__frame';

/**
 * The zoom of the prototype, and everything that changes it: the island's buttons (through the shell's canvas api), Ctrl/Cmd
 * with + - 0, and Ctrl/Cmd with the wheel or a pinch. The level lives in `protoZoom.ts` (it stays while you click from screen
 * to screen); here is what needs this screen's elements: the room Fit works from, keeping the point under the cursor where
 * it is, and keeping the browser's own page zoom away while the prototype is shown.
 */
const usePrototypeZoom = (
  page: RefObject<HTMLDivElement | null>,
  stage: RefObject<HTMLDivElement | null>,
  vp: Viewport,
) => {
  const { canvas } = useShell();
  const level = useProtoZoom();
  const [room, setRoom] = useState(() => lastRoom ?? window.innerWidth - 640);
  const fit = fitZoom(room, vp.width, vp.kind);
  const zoom = level ?? fit;
  const now = useRef(zoom);
  const fitNow = useRef(fit);
  // the point of the screen that stays under the cursor (as a part of the frame), or the top for Fit
  const anchor = useRef<{ x: number; y: number; fx: number; fy: number } | 'top' | null>(null);

  now.current = zoom;
  fitNow.current = fit;

  // the room the area gives the screen, as it is now (the panels open or closed, the window)
  useLayoutEffect(() => {
    const el = page.current;

    if (!el) return;
    const measure = () => {
      lastRoom = el.offsetWidth - STAGE_PAD;
      setRoom(lastRoom);
    };

    measure();
    const ro = new ResizeObserver(measure);

    ro.observe(el);

    return () => ro.disconnect();
  }, [page]);

  const to = useCallback(
    (k: number | null, at?: { x: number; y: number }) => {
      const el = page.current;
      const frame = stage.current?.querySelector<HTMLElement>(FRAME);

      // nothing changes size: nothing to keep in place
      if (Math.abs((k ?? fitNow.current) - now.current) < 0.0005) {
        setProtoZoom(k);

        return;
      }
      if (k === null) anchor.current = 'top';
      else if (el && frame) {
        const box = el.getBoundingClientRect();
        const r = frame.getBoundingClientRect();
        // at the cursor (wheel, pinch); from a button or a key: the middle across, and the top of the screen as far
        // as it is in sight, so the person goes on reading from where they were and the screen's top never slides away
        const x = at?.x ?? box.left + box.width / 2;
        const y = at?.y ?? Math.max(box.top, r.top);

        anchor.current = { x, y, fx: (x - r.left) / Math.max(1, r.width), fy: (y - r.top) / Math.max(1, r.height) };
      }
      now.current = k ?? fitNow.current;
      setProtoZoom(k);
    },
    [page, stage],
  );

  // after the screen has its new size: the point the person was looking at is back under the cursor
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the zoom changes; the anchor is a ref
  useLayoutEffect(() => {
    const a = anchor.current;
    const el = page.current;
    const frame = stage.current?.querySelector<HTMLElement>(FRAME);

    anchor.current = null;
    if (!a || !el || !frame) return;
    if (a === 'top') {
      el.scrollTop = 0;

      return;
    }
    const r = frame.getBoundingClientRect();

    el.scrollLeft += r.left + a.fx * r.width - a.x;
    el.scrollTop += r.top + a.fy * r.height - a.y;
  }, [zoom]);

  // a screen wider than the area opens in the middle of it, as a narrower one is centred
  // biome-ignore lint/correctness/useExhaustiveDependencies: again when the size of the screen changes
  useLayoutEffect(() => {
    const el = page.current;

    if (el) el.scrollLeft = Math.max(0, (el.scrollWidth - el.clientWidth) / 2);
  }, [vp.key]);

  // the island shows the zoom and drives it, as it does for the board
  useEffect(() => setZoom(zoom), [zoom]);
  useEffect(() => {
    const api = {
      zoomBy: (f: number) => to(stepZoom(now.current, f)),
      fit: () => to(null),
    };

    canvas.current = api;

    // the board may have taken the island over by the time this runs: only give up what is still ours
    return () => {
      if (canvas.current === api) canvas.current = null;
    };
  }, [canvas, to]);

  // the keys and the wheel; the browser's own page zoom never happens while the prototype is shown
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const code = e.code;
      const act =
        e.key === '+' || e.key === '=' || code === 'NumpadAdd' || code === 'Equal'
          ? 'in'
          : e.key === '-' || e.key === '_' || code === 'NumpadSubtract' || code === 'Minus'
            ? 'out'
            : e.key === '0' || code === 'Numpad0'
              ? 'fit'
              : null;

      if (!act) return;
      e.preventDefault();
      if (act === 'fit') to(null);
      else to(stepZoom(now.current, act === 'in' ? STEP_IN : STEP_OUT));
    };
    const wheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const el = page.current;

      // over a panel the page must not zoom either, but nothing is zoomed by it
      if (!el || !(e.target instanceof Node) || !el.contains(e.target)) return;
      const { dx, dy } = wheelPixels(e, el.clientHeight);
      const factor = wheelZoomFactor(dy || dx, e.ctrlKey && e.deltaMode === 0 && !Number.isInteger(e.deltaY));

      to(stepZoom(now.current, factor), { x: e.clientX, y: e.clientY });
    };
    // Safari sends gesture events for a trackpad pinch: keep its page zoom away
    const gesture = (e: Event) => e.preventDefault();

    window.addEventListener('keydown', key, true);
    window.addEventListener('wheel', wheel, { passive: false, capture: true });
    window.addEventListener('gesturestart', gesture);
    window.addEventListener('gesturechange', gesture);

    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('wheel', wheel, { capture: true });
      window.removeEventListener('gesturestart', gesture);
      window.removeEventListener('gesturechange', gesture);
    };
  }, [page, to]);

  return zoom;
};

/**
 * Space held: drag to move a screen that is larger than the area, as on the board (a plain drag on the screen is a click on
 * the screen). While it is held a plate lies over the stage, so the screen under it gets neither the press nor the cursor.
 */
const usePanKey = () => {
  const [on, setOn] = useState(false);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== ' ') return;
      // a focused control (a button, a switch, a menu item, a field, a link, also of the screen) keeps its own Space
      const mine = !isTextField(e.target) && !isControl(e.target);

      if (mine) e.preventDefault();
      // letting go always ends the pan, wherever the focus went meanwhile
      if (e.type === 'keyup') setOn(false);
      else if (mine) setOn(true);
    };
    const off = () => setOn(false);

    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    window.addEventListener('blur', off);

    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
      window.removeEventListener('blur', off);
    };
  }, []);

  return on;
};

const PanPlate = ({ page }: { page: RefObject<HTMLDivElement | null> }) => {
  const last = useRef<{ id: number; x: number; y: number } | null>(null);

  return (
    <div
      className="pd-pan"
      onPointerDown={(e: ReactPointerEvent<HTMLDivElement>) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.dataset.drag = '1';
        last.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        const l = last.current;
        const el = page.current;

        if (!l || l.id !== e.pointerId || !el) return;
        el.scrollLeft -= e.clientX - l.x;
        el.scrollTop -= e.clientY - l.y;
        last.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        if (last.current?.id === e.pointerId) last.current = null;
        delete e.currentTarget.dataset.drag;
      }}
      onPointerCancel={(e) => {
        last.current = null;
        delete e.currentTarget.dataset.drag;
      }}
    />
  );
};

/**
 * Prototype mode: one screen, clickable like the real product; its links navigate, the inspector follows.
 * A responsive page (`viewports` in its meta) is shown at one size at a time, as big as the stage allows; a phone screen can
 * be seen on a small and a large phone too. The switch in the top right corner changes the size, and the choice stays while
 * you click through the prototype. The dev seat adds the file's path above the screen and keeps measuring on (in every seat it is on while Alt is held); the code is in the right panel.
 * The island zooms it (`usePrototypeZoom`): Fit is the default, a larger screen scrolls.
 */
export const ScreenView = ({ screen }: { screen: Screen<ComponentType> }) => {
  const { project } = useViewer();
  const { select, commentsOn, openComments } = useShell();
  const { overlays, notes } = useSeat();
  const note = useScreenNoteOpen();
  const measuring = useMeasureOn();
  const t = useT();
  const { sizes, store } = sizesOf(screen, project.viewports, t.phoneLabel);
  const [chosen, setChosen] = useState(() => recall(store));
  const size = sizes.find((s) => s.key === chosen) ?? sizes.find((s) => s.key === 'standard') ?? sizes[0]!;
  const vp = size.vp;
  const page = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const commentsOpen = !!commentsOn;
  // a screen wider than the area is scaled down (CSS zoom keeps scrolling and hit-testing right), a larger zoom scales it up the same way
  const zoom = usePrototypeZoom(page, stage, vp);
  const panning = usePanKey();

  // the bubble stays open while you click through the prototype: it moves on to the screen you reach
  // biome-ignore lint/correctness/useExhaustiveDependencies: follows the screen only; opening or closing the bubble must not move it
  useEffect(() => {
    if (commentsOn && commentsOn !== screen.id) openComments(screen.id);
  }, [screen.id]);

  useEffect(() => select(screen.id), [screen.id, select]);
  useEffect(() => setChosen(recall(store)), [store]);

  const pick = (key: string) => {
    setChosen(key);
    remember(store, key);
  };

  return (
    <div
      ref={page}
      className={`pd-screen-page${overlays.measure || overlays.paths ? ' is-dev' : ''}${notes && note.open ? ' has-note' : ''}`}
    >
      <div className="pd-sizebar">
        {overlays.paths && <DevPath file={screen.file} />}
        <div className="pd-sizebar__end">
          {notes && <ScreenNoteToggle screen={screen.id} open={note.open} onClick={() => note.toggle()} />}
          <CommentsToggle
            open={commentsOpen}
            onClick={() => openComments(commentsOpen ? null : screen.id)}
            screen={screen.id}
          />
          {sizes.length > 1 && (
            // biome-ignore lint/a11y/useSemanticElements: a row of buttons; <fieldset> belongs to forms
            <div className="pd-sizes" role="group" aria-label={t.responsive}>
              {sizes.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  aria-pressed={s.key === size.key}
                  title={`${s.vp.label} · ${s.vp.width}×${s.vp.height}`}
                  onClick={() => pick(s.key)}
                >
                  <SizeIcon width={s.vp.width} />
                  {s.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div ref={stage} className={`pd-stage pd-stage--${vp.kind}`}>
        <Frame key={vp.key} screen={screen} vp={vp} zoom={zoom} />
        {measuring && <Measure key={`${screen.id}/${vp.key}`} host={stage} on="prototype" />}
        <Hints stage={stage} />
        {panning && <PanPlate page={page} />}
      </div>
      {notes && note.open && <ScreenNote screen={screen.id} onClose={() => note.toggle(false)} />}
      {overlays.measure && <p className="pd-measure__hint">{t.measureHint}</p>}
    </div>
  );
};

/** Next to the screen in the prototype: the comments on it, with how many still wait to be made. */
const CommentsToggle = ({ open, onClick, screen }: { open: boolean; onClick: () => void; screen: string }) => {
  const t = useT();
  const waiting = useOpenCount(screen);

  return (
    <button type="button" className="pd-commentstoggle" aria-pressed={open} onClick={onClick} data-comments-opener>
      <Icon name="message-circle" size={14} />
      {t.comments}
      {waiting > 0 && <span className="pd-count">{waiting}</span>}
    </button>
  );
};

/** The dev seat: where the screen lives, above it, also when the side panel is closed. */
const DevPath = ({ file }: { file: string }) => {
  const dev = useDevEnv();
  const t = useT();
  const { copied, copy } = useCopy();
  const full = pathOnComputer(dev, file);

  return (
    <div className="pd-devpath">
      <code title={full ?? file}>{file}</code>
      <button
        type="button"
        className="pd-iconbtn pd-iconbtn--sm"
        aria-label={t.copyPath}
        title={t.copyPath}
        onClick={() => copy('path', full ?? file)}
      >
        <Icon name={copied ? 'check' : 'copy'} size={14} />
      </button>
      {full && (
        <a className="pd-devpath__link" href={vscodeLink(full)}>
          {t.openVsCode}
        </a>
      )}
    </div>
  );
};
