import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';

import type { BoardLayout, LinkMap } from '@uncool-pro/orbito-core';

import { setZoom, useShell } from '../app/shell/state';
import { visibleWorld, zoomAt, zoomTo } from '../canvas/camera';
import type { Camera } from '../canvas/camera';
import { CanvasController } from '../canvas/controller';
import type { Scroller } from '../canvas/controller';
import { canvasSize, centerIn, fitIn, freeArea } from '../canvas/fit';
import type { Area } from '../canvas/fit';
import { placeWorld } from '../canvas/place';
import { isTextField } from '../dom';
import { outsideScreens } from '../notation/light';
import { farTagScale, isFar } from './detail';
import { placeDots } from './dots';
import { liveCards, sameKeys, startNow } from './live';

const MOUNT_MARGIN = 400; // screen px around the view in which cards get their live screen
const KEEP_VIEWS = 1; // …and keep it until they are this many views away
/**
 * New live screens start a step at a time (see `startNow` in live.ts): this many in the first step, then twice as many
 * while a step's frame stays short, half as many when it runs long, between the two bounds.
 */
const START_FIRST = 8;
const START_MIN = 2;
const START_MAX = 64;
/** A step's frame under this is short, over the other long (ms). */
const STEP_SHORT_MS = 40;
const STEP_LONG_MS = 80;
/** The first view: never closer than this, never further, and this much room at its sides and under it. */
const FIRST_MAX_K = 0.9;
const FIRST_MIN_K = 0.05;
const FIRST_SIDES = 48;
const FIRST_FOOT = 32;
const FIRST_TOP = 8;
/** The camera is remembered in this tab once it has stood still this long. */
const SAVE_AFTER_MS = 250;
/** One press of + or - zooms by this much at the middle of the board. */
const ZOOM_STEP = 1.25;

const readView = (key: string): Camera | null => {
  try {
    const v = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Camera | null;

    return v && Number.isFinite(v.k) ? v : null;
  } catch {
    return null;
  }
};

/** What the rest of the board asks of the camera; the controller itself never leaves the camera hook. */
export type BoardCamera = {
  /** Whether the camera is in place (the board is mounted). */
  ready: () => boolean;
  /** Whether the press that ends now dragged the board (then it is not a click). */
  consumeDrag: () => boolean;
  /** A rect (a card) in the middle of the free area, at least at `minK`. */
  bringIntoView: (r: Area, minK: number) => void;
  /** The camera on a screen's card, staying there until the person moves the board. */
  follow: (screen: string, minK: number) => void;
};

/** The first view: the board as wide as the free area, from the top (fitting a tall board whole makes every screen tiny). */
export const firstView = (L: Pick<BoardLayout, 'w' | 'h'>, a: Area): Camera => {
  // never wider than the area: a first view cut on both sides hides where the page starts
  const k = Math.min(FIRST_MAX_K, Math.max(FIRST_MIN_K, (a.w - FIRST_SIDES) / Math.max(1, L.w)));

  return L.h * k <= a.h - FIRST_FOOT
    ? fitIn({ x: 0, y: 0, w: L.w, h: L.h }, a, FIRST_MAX_K)
    : { k, x: a.x + (a.w - L.w * k) / 2, y: a.y + FIRST_TOP };
};

/**
 * The board's camera. It lives outside React: one transform write per animation frame, no re-render while it moves. It
 * opens on the view the person left in this tab, else on the first view, which follows the board (the links come in, a
 * panel opens) until the person's hand is on it. Cards near the view get their live screen (`mounted`). Fit, the first
 * view and a jump to a card use the part of the board nothing floats over (`freeArea`).
 */
export const useBoardCamera = ({
  root,
  world,
  dots,
  layout,
  links,
  viewKey,
  active,
  wheelZooms,
  moved,
}: {
  root: RefObject<HTMLDivElement | null>;
  world: RefObject<HTMLDivElement | null>;
  /** The layer of dots behind the world (board/dots.ts). */
  dots: RefObject<HTMLDivElement | null>;
  layout: BoardLayout;
  links: LinkMap | null;
  /** Where the view is remembered in this tab. */
  viewKey: string;
  /** The key of the card whose screen the wheel scrolls, if any. */
  active: RefObject<string | null>;
  wheelZooms: boolean;
  /** What follows the camera besides the world and the dots (the measuring layer): told after every move. */
  moved?: RefObject<Set<() => void>>;
}) => {
  const { canvas } = useShell();
  const ctrl = useRef<CanvasController | null>(null);
  const prefsRef = useRef({ wheelZooms });
  const [mounted, setMounted] = useState<Set<string>>(() => new Set());
  const mountedRef = useRef(mounted);
  /** How many screens the next step starts, learnt from how long the steps' frames take on this computer. */
  const stepSize = useRef(START_FIRST);
  /** The next step of starting screens, when some still wait, and when the last one was asked for. */
  const nextStep = useRef(0);
  const lastStep = useRef(0);
  const layoutRef = useRef(layout);
  /** The camera the board set by itself, while the person has not moved it: the first view, or a jump to a screen (`to`).
   * Set again when the links come in (they place the features, so a card may move) or the board changes size (a side
   * panel opened or closed): the first view is fitted again, a jump stays on its card. */
  const autoView = useRef<{ camera: Camera; to?: { screen: string; minK: number } } | null>(null);

  prefsRef.current = { wheelZooms };
  layoutRef.current = layout;

  const fitWidth = useCallback(() => firstView(layoutRef.current, freeArea(root.current)), [root]);
  const fitAll = useCallback(
    () => fitIn({ x: 0, y: 0, w: layoutRef.current.w, h: layoutRef.current.h }, freeArea(root.current), 1),
    [root],
  );
  /** The camera on a screen's card, in the middle of the free area, at least at `minK`; none when no card shows it. */
  const onCard = useCallback(
    (c: Camera, to: { screen: string; minK: number }) => {
      const card = layoutRef.current.cards.find((x) => x.screenId === to.screen);

      return card ? centerIn(c, card, freeArea(root.current), to.minK) : undefined;
    },
    [root],
  );
  /** Places the camera the board chose again (the first view, or the card it jumped to), unless the person moved it since. */
  const refit = useCallback(() => {
    const c = ctrl.current;
    const was = autoView.current;

    if (!c || !was) return;
    const at = was.camera;

    if (c.camera.k !== at.k || c.camera.x !== at.x || c.camera.y !== at.y) {
      autoView.current = null;

      return;
    }
    const next = was.to ? onCard(c.camera, was.to) : fitWidth();

    if (!next) return;
    c.set(next);
    autoView.current = { camera: c.camera, to: was.to };
  }, [fitWidth, onCard]);

  /** Cards near the view get their live screen and keep it until they are a whole view away (see `liveCards`). */
  const mountVisible = useCallback(
    (c: Camera) => {
      const size = canvasSize(root.current);
      const near = visibleWorld(c, size, MOUNT_MARGIN);
      const far = visibleWorld(c, size, MOUNT_MARGIN + KEEP_VIEWS * Math.max(size.w, size.h));
      const wanted = liveCards(layoutRef.current.cards, mountedRef.current, near, far, active.current);
      const centre = { x: near.x + near.w / 2, y: near.y + near.h / 2 };
      const live = startNow(
        layoutRef.current.cards,
        mountedRef.current,
        wanted,
        centre,
        stepSize.current,
        active.current,
      );

      window.cancelAnimationFrame(nextStep.current);
      // the rest in the next frames, from wherever the camera is then
      // (a step's screens are drawn in the frame after it: the time between two steps' frames is what one step cost)
      if (sameKeys(live, wanted)) lastStep.current = 0;
      else
        nextStep.current = window.requestAnimationFrame((now) => {
          const took = lastStep.current ? now - lastStep.current : STEP_SHORT_MS;

          lastStep.current = now;
          if (took < STEP_SHORT_MS) stepSize.current = Math.min(START_MAX, stepSize.current * 2);
          else if (took > STEP_LONG_MS) stepSize.current = Math.max(START_MIN, Math.floor(stepSize.current / 2));
          if (ctrl.current) mountVisible(ctrl.current.camera);
        });
      if (sameKeys(live, mountedRef.current)) return;
      mountedRef.current = live;
      setMounted(live);
    },
    [root, active],
  );

  useEffect(() => () => window.cancelAnimationFrame(nextStep.current), []);

  useLayoutEffect(() => {
    const el = root.current!;
    let saveTimer = 0;
    const { place, release } = placeWorld(world.current!);
    const grid = placeDots(dots.current!);
    // one set for the board's life (Board.tsx keeps it in a ref): read once
    const followers = moved?.current;
    let far = false;
    let tagScale = 0;
    const controller: CanvasController = new CanvasController(el, {
      initial: readView(viewKey) ?? fitWidth(),
      onChange: (c) => {
        place(c);
        // far away the screens are drawn without the blur behind glass (see detail.ts); a class, not React state
        if (isFar(c.k, far) !== far) {
          far = !far;
          world.current?.classList.toggle('is-far', far);
        }
        // far away, the tag on a changed card keeps about one size on screen: a step at a time, never one per frame.
        // The step is an attribute that only the tags' rules name (changes.css), never a custom property on the world:
        // one of those is inherited, so each step restyled every element of every screen (on a page of 138 screens,
        // about 28 000 elements, a stop of a tenth of a second or more at each step of a zoom)
        const tag = farTagScale(c.k);

        if (tag !== tagScale) {
          tagScale = tag;
          world.current?.setAttribute('data-far-k', String(tag));
        }
        grid.place(c);
        for (const f of followers ?? []) f();
        setZoom(c.k);
        mountVisible(c);
        window.clearTimeout(saveTimer);
        saveTimer = window.setTimeout(() => {
          try {
            sessionStorage.setItem(viewKey, JSON.stringify(c));
          } catch {
            /* storage unavailable */
          }
        }, SAVE_AFTER_MS);
      },
      scrollerAt: (target): Scroller | null => {
        const key = active.current;
        const cardEl = outsideScreens(target).closest<HTMLElement>('[data-pd-card]');

        if (!key || cardEl?.dataset.pdCard !== key) return null;
        const card = layoutRef.current.cards.find((c) => c.key === key);
        const candidates = [...cardEl.querySelectorAll<HTMLElement>('[data-pd-scroll]')];
        const sc = candidates.find((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1);

        return sc && card ? { el: sc, scale: controller.camera.k * card.frame.scale } : null;
      },
      isUi: (target) => !!target.closest('[data-pd-ui]'),
      prefs: () => prefsRef.current,
    });

    ctrl.current = controller;
    controller.set(controller.camera);
    autoView.current = readView(viewKey) ? null : { camera: controller.camera };
    canvas.current = {
      zoomBy: (f) => {
        const { w, h } = canvasSize(root.current);

        controller.set(zoomAt(controller.camera, f, w / 2, h / 2));
      },
      fit: () => controller.set(fitAll()),
    };
    // the board changes size (a side panel opens or closes; a board opened in a hidden tab gets its size): the first view
    // follows, unless the person moved
    const ro = new ResizeObserver(() => {
      if (el.clientWidth && el.clientHeight) refit();
    });
    // the person's hand on the board (a press, a drag, a wheel) ends it: from then on the view is theirs, even before it
    // moves. A key does not: the board's own keys move the camera (which ends it too), and any other key (hiding the
    // panels, typing in the search) leaves the first view to follow the board's new size
    const own = () => {
      autoView.current = null;
    };

    ro.observe(el);
    el.addEventListener('pointerdown', own, true);
    el.addEventListener('wheel', own, { capture: true, passive: true });

    return () => {
      ro.disconnect();
      el.removeEventListener('pointerdown', own, true);
      el.removeEventListener('wheel', own, true);
      window.clearTimeout(saveTimer);
      controller.destroy();
      release();
      grid.release();
      ctrl.current = null;
      canvas.current = null;
    };
  }, [viewKey, fitAll, fitWidth, refit, mountVisible, canvas, root, world, dots, active, moved]);

  // new cards (a version chosen on a card, a new screen) may appear in view: the first step before the next paint
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs again when the layout changes; mountVisible reads it from a ref
  useLayoutEffect(() => {
    if (ctrl.current) mountVisible(ctrl.current.camera);
  }, [layout, mountVisible]);

  // the first view is fitted to the cards before the probe has found the links; the links place the features (ways
  // between them decide which stands where), so once they are in the first view is fitted again, unless the person moved
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the links come in; the layout is read from a ref
  useLayoutEffect(() => {
    refit();
  }, [links, refit]);

  /** Brings a rect (a card) into the middle of the free area, at least at `minK`. */
  const bringIntoView = useCallback(
    (r: Area, minK: number) => {
      if (ctrl.current) ctrl.current.set(centerIn(ctrl.current.camera, r, freeArea(root.current), minK));
    },
    [root],
  );

  /**
   * A jump to a screen (a pick in the search or the left panel, a screen opened from the prototype): the camera on its
   * card, and it stays there, like the first view, until the person moves the board, also when the links come in and
   * the features are placed again.
   */
  const follow = useCallback(
    (screen: string, minK: number) => {
      const c = ctrl.current;
      const to = { screen, minK };
      const next = c && onCard(c.camera, to);

      if (!c || !next) return;
      c.set(next);
      autoView.current = { camera: c.camera, to };
    },
    [onCard],
  );

  // the camera's keys: Shift+1 fits the board, Shift+0 is 100%, + and - zoom at the middle
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTextField(e.target)) return;
      const c = ctrl.current;

      if (!c) return;
      const { w, h } = canvasSize(root.current);

      if (e.shiftKey && e.code === 'Digit1') c.set(fitAll());
      else if (e.shiftKey && e.code === 'Digit0') c.set(zoomTo(c.camera, 1, w / 2, h / 2));
      else if (e.key === '+' || e.key === '=') c.set(zoomAt(c.camera, ZOOM_STEP, w / 2, h / 2));
      else if (e.key === '-') c.set(zoomAt(c.camera, 1 / ZOOM_STEP, w / 2, h / 2));
      else return;
      e.preventDefault();
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [root, fitAll]);

  const camera = useMemo(
    (): BoardCamera => ({
      ready: () => !!ctrl.current,
      consumeDrag: () => !!ctrl.current?.consumeDrag(),
      bringIntoView,
      follow,
    }),
    [bringIntoView, follow],
  );

  return { mounted, camera };
};
