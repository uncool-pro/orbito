import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { flowStatusId, layoutBoard, linkSources, statusOf, STATUSES, targetsOf } from '@uncool-pro/orbito-core';
import type { BoardLayout, Card, Change, Page, Status } from '@uncool-pro/orbito-core';

import { setInspectorExtra, setZoom, useShell } from '../app/shell/state';

import { useViewer } from '../app/context';
import { useT } from '../i18n';
import { isTextField } from '../dom';
import { useStatuses } from '../status';
import { centerOn, fitRect, visibleWorld, zoomAt, zoomTo } from '../canvas/camera';
import type { Camera } from '../canvas/camera';
import { CanvasController } from '../canvas/controller';
import { placeWorld } from '../canvas/place';
import type { Scroller } from '../canvas/controller';
import { Measure, useMeasureOn } from '../app/Measure';
import { FeaturePills } from '../app/StatusChip';
import { Icon } from '../app/icons';
import { useSettings } from '../settings';
import { canvasHash, openScreen } from '../app/routes';
import { Arrow, EdgeLabel, edgeClass, hueClass, RefCard } from '../notation/Notation';
import { makeMeasure } from '../flows/measure';
import { BoardCard } from './BoardCard';
import { ChangesBar } from './ChangesBar';
import { farTagScale, isFar } from './detail';
import { dotStep } from './dots';
import { liveCards, sameKeys } from './live';

const TOOLBAR_INSET = 16;

/** Room the camera leaves at the top: the Approved / Latest bar and its list of changes float there, over the board. */
const topInset = (el: HTMLElement | null) => {
  const bar = el?.querySelector<HTMLElement>('.pd-changes');

  return bar ? bar.offsetTop + bar.offsetHeight + 12 : TOOLBAR_INSET;
};
const MOUNT_MARGIN = 400; // screen px around the view in which cards get their live screen
const KEEP_VIEWS = 1; // …and keep it until they are this many views away

const readView = (key: string): Camera | null => {
  try {
    const v = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Camera | null;

    return v && Number.isFinite(v.k) ? v : null;
  } catch {
    return null;
  }
};
/** The size of the board on screen (the window's, before the board is in the page). */
const sizeOf = (el: HTMLElement | null) => ({
  w: el?.clientWidth ?? window.innerWidth,
  h: el?.clientHeight ?? window.innerHeight,
});
type Area = { x: number; y: number; w: number; h: number };
/**
 * The part of the board nothing floats over, in the board's own pixels: under the Approved / Latest bar, above the
 * island, and clear of a side panel that lies over the board (on a narrow window the panels float over it). Fit, the
 * first view and the jumps to a screen put what they show here.
 */
const freeArea = (el: HTMLElement | null): Area => {
  const { w, h } = sizeOf(el);

  if (!el) return { x: 0, y: TOOLBAR_INSET, w, h: h - TOOLBAR_INSET };
  const box = el.getBoundingClientRect();
  let left = 0;
  let right = w;

  for (const p of document.querySelectorAll<HTMLElement>('.pd-drawer, .pd-inspector')) {
    const r = p.getBoundingClientRect();

    if (!r.width || r.bottom <= box.top || r.top >= box.bottom) continue;
    if (r.left <= box.left + 1 && r.right > box.left) left = Math.max(left, r.right - box.left);
    else if (r.right >= box.right - 1 && r.left < box.right) right = Math.min(right, r.left - box.left);
  }
  const top = topInset(el);
  const island = document.querySelector('.pd-island')?.getBoundingClientRect();
  const bottom = island && island.top > box.top + h / 2 && island.top < box.bottom ? island.top - box.top - 8 : h;

  return { x: left, y: top, w: Math.max(1, right - left), h: Math.max(1, bottom - top) };
};
/** The rect fitted into the area, at most `maxK`. */
const fitIn = (r: Area, a: Area, maxK: number): Camera => {
  const c = fitRect(r, { w: a.w, h: a.h }, { pad: 24, maxK });

  return { k: c.k, x: c.x + a.x, y: c.y + a.y };
};
/** The camera with the rect in the middle of the area (at least `minK`). */
const centerIn = (c: Camera, r: Area, a: Area, minK: number): Camera => {
  const to = centerOn(c, r, { w: a.w, h: a.h }, minK);

  return { k: to.k, x: to.x + a.x, y: to.y + a.y };
};

/** What the pointer lights: arrows by id, and screens (a live card by its screen, a small card by its own id). */
type Lit = { edges: Set<string>; screens: Set<string> };
/** Orbito's own elements on the board, by what lights them. */
type WorldIndex = { edges: Map<string, Element[]>; screens: Map<string, Element[]> };

/**
 * The board's own elements, read from the world's direct children and its arrow layer only: never from inside a screen
 * (`[data-pd-content]`), where a project's own `data-*` attributes and classes are the project's. Built once per render.
 */
const indexWorld = (world: HTMLElement): WorldIndex => {
  const index: WorldIndex = { edges: new Map(), screens: new Map() };
  const add = (map: Map<string, Element[]>, key: string | undefined, el: Element) => {
    if (key) map.set(key, [...(map.get(key) ?? []), el]);
  };

  for (const el of world.children) {
    const data = (el as HTMLElement).dataset;

    if (el.classList.contains('pd-svg'))
      for (const g of el.children) add(index.edges, (g as SVGElement).dataset.pdEdge, g);
    else if (data.pdEdge) add(index.edges, data.pdEdge, el);
    else if (data.pdCard) add(index.screens, data.screen, el);
    // the small card of a screen another feature draws is lit by its own id, like the ends of its arrows
    else if (data.pdRef) add(index.screens, data.pdNode, el);
  }

  return index;
};

/**
 * What the pointer lights up, as classes on the elements themselves (no render, so it answers at once): the arrows and
 * cards it names get `is-on`, and the world `has-focus`, which fades the rest. Only what changes between the two lights
 * is touched.
 */
const light = (world: HTMLElement | null, index: WorldIndex, was: Lit | null, next: Lit | null) => {
  if (!world) return;
  const of = (l: Lit | null) =>
    l
      ? [
          ...[...l.edges].flatMap((id) => index.edges.get(id) ?? []),
          ...[...l.screens].flatMap((id) => index.screens.get(id) ?? []),
        ]
      : [];
  const on = new Set(of(next));

  world.classList.toggle('has-focus', !!next);
  for (const el of of(was)) if (!on.has(el)) el.classList.remove('is-on');
  for (const el of on) el.classList.add('is-on');
};

/**
 * Where to look for the board's own element under the pointer: from the edge of a screen outwards, never inside it, so a
 * project's own element with the same attribute is never taken for Orbito's.
 */
const outsideScreens = (target: Element) => target.closest('[data-pd-content]') ?? target;

export const Board = ({ page, flowKey }: { page: Page; flowKey?: string }) => {
  const { project, links, shared, sources, screens: byId, changes } = useViewer();
  const t = useT();
  const statuses = useStatuses();
  const { team } = useSettings();
  const {
    options,
    selected,
    select,
    focusTick,
    canvas,
    inspectorOpen,
    togglePanel,
    commentsOn,
    openComments,
    changeView,
    versionChoices,
    chooseVersion,
  } = useShell();
  // No lanes of versions in either view. Approved: the approved screens. Latest: a changed screen is drawn in the place
  // of the screen it replaces (the version chosen on its card, else the first change's), a new one where its flow says
  const inView = useMemo(() => changes.view(changeView, versionChoices), [changes, changeView, versionChoices]);
  const viewPage = useMemo(() => ({ ...page, flows: inView.flows(page.flows) }), [page, inView]);
  // arrows lead to the card that shows the screen they lead to
  const viewLinks = useMemo(() => (links ? inView.links(links) : null), [links, inView]);
  const viewSources = useMemo(() => (viewLinks ? linkSources(viewLinks) : sources), [viewLinks, sources]);
  const measuring = useMeasureOn();
  const measure = useMemo(() => makeMeasure(), []);
  // the interface a card carries around its screen in this view (see BoardCard): an arrow ends on a card without it
  const ui = useCallback(
    (id: string) => {
      const latest = changeView === 'latest';
      const entry = latest ? changes.of(id) : undefined;

      return {
        above: (latest && inView.placeOf(id) !== undefined) || (!!entry && !entry.screen.replaces),
        below: !!entry,
      };
    },
    [changes, changeView, inView],
  );
  // a feature a change touches keeps the room for its interface in Approved too: the switch never moves a field
  const room = useCallback((id: string) => changes.touching(id).length > 0, [changes]);
  // the board is the flows diagram drawn with live screens: one field per feature, the same engine as the Flows view.
  // Until the probe has found the links the cards stand in their places without arrows
  const layout: BoardLayout = useMemo(
    () =>
      layoutBoard({
        pages: project.pages,
        page: viewPage,
        flowKey,
        screens: byId,
        viewports: project.viewports,
        defaultViewport: project.config.defaultViewport,
        links: viewLinks,
        shared,
        measure,
        ui,
        room,
      }),
    [project, viewPage, flowKey, byId, viewLinks, shared, measure, ui, room],
  );

  const root = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const ctrl = useRef<CanvasController | null>(null);
  const prefsRef = useRef({ wheelZooms: options.wheelZooms });
  const [active, setActive] = useState<string | null>(null);
  const activeRef = useRef(active);
  const [mounted, setMounted] = useState<Set<string>>(() => new Set());
  const mountedRef = useRef(mounted);
  const layoutRef = useRef(layout);
  const inViewRef = useRef(inView);
  const viewKey = `pd.view.${page.key}.${flowKey ?? '*'}`;
  /** The camera the board set by itself (the first view), while the person has not moved it: fitted again when the
   * links come in or the board changes size (a side panel opened or closed). */
  const autoView = useRef<Camera | null>(null);

  prefsRef.current = { wheelZooms: options.wheelZooms };
  activeRef.current = active;
  layoutRef.current = layout;
  inViewRef.current = inView;

  /** First view: the board as wide as the free area, from the top (fitting a tall board whole makes every screen tiny). */
  const fitWidth = useCallback(() => {
    const a = freeArea(root.current);
    const L = layoutRef.current;
    // never wider than the area: a first view cut on both sides hides where the page starts
    const k = Math.min(0.9, Math.max(0.05, (a.w - 48) / Math.max(1, L.w)));

    return L.h * k <= a.h - 32
      ? fitIn({ x: 0, y: 0, w: L.w, h: L.h }, a, 0.9)
      : { k, x: a.x + (a.w - L.w * k) / 2, y: a.y + 8 };
  }, []);
  const fitAll = useCallback(
    () => fitIn({ x: 0, y: 0, w: layoutRef.current.w, h: layoutRef.current.h }, freeArea(root.current), 1),
    [],
  );
  /** Fits the first view again, unless the person moved the camera since the board last placed it. */
  const refit = useCallback(() => {
    const c = ctrl.current;
    const was = autoView.current;

    if (!c || !was) return;
    if (c.camera.k !== was.k || c.camera.x !== was.x || c.camera.y !== was.y) {
      autoView.current = null;

      return;
    }
    c.set(fitWidth());
    autoView.current = c.camera;
  }, [fitWidth]);

  /** Cards near the view get their live screen and keep it until they are a whole view away (see `liveCards`). */
  const mountVisible = useCallback((c: Camera) => {
    const size = sizeOf(root.current);
    const near = visibleWorld(c, size, MOUNT_MARGIN);
    const far = visibleWorld(c, size, MOUNT_MARGIN + KEEP_VIEWS * Math.max(size.w, size.h));
    const live = liveCards(layoutRef.current.cards, mountedRef.current, near, far, activeRef.current);

    if (sameKeys(live, mountedRef.current)) return;
    mountedRef.current = live;
    setMounted(live);
  }, []);

  // the camera lives outside React: one transform write per animation frame, no re-render while moving
  useLayoutEffect(() => {
    const el = root.current!;
    let saveTimer = 0;
    const { place, release } = placeWorld(world.current!);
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
        // far away, the tag on a changed card keeps about one size on screen: a step at a time, so it costs a style
        // pass only now and then (like `is-far`), never one per frame
        const tag = farTagScale(c.k);

        if (tag !== tagScale) {
          tagScale = tag;
          world.current?.style.setProperty('--pd-far-k', String(tag));
        }
        const step = dotStep(c.k);
        el.style.backgroundSize = `${step}px ${step}px`;
        el.style.backgroundPosition = `${c.x}px ${c.y}px`;
        setZoom(c.k);
        mountVisible(c);
        window.clearTimeout(saveTimer);
        saveTimer = window.setTimeout(() => {
          try {
            sessionStorage.setItem(viewKey, JSON.stringify(c));
          } catch {
            /* storage unavailable */
          }
        }, 250);
      },
      scrollerAt: (target): Scroller | null => {
        const key = activeRef.current;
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
    autoView.current = readView(viewKey) ? null : controller.camera;
    canvas.current = {
      zoomBy: (f) => {
        const { w, h } = sizeOf(root.current);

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
      ctrl.current = null;
      canvas.current = null;
    };
  }, [viewKey, fitAll, fitWidth, refit, mountVisible, canvas]);

  // new cards (a version chosen on a card, a new screen) may appear in view: before the next paint, so no card shows its placeholder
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

  // a change picked in the bar over the board: the camera goes to its first changed screen, showing that change's
  // version there (whatever the card showed before), and the card flashes once
  const [flash, setFlash] = useState<string | null>(null);
  const flashTimer = useRef(0);
  /** The screen of a change the camera goes to once the layout shows it (after a version was chosen on its card). */
  const [landing, setLanding] = useState<string | null>(null);
  const land = useCallback(
    (card: Card) => {
      if (!ctrl.current) return;
      ctrl.current.set(centerIn(ctrl.current.camera, card, freeArea(root.current), 0.7));
      select(card.screenId);
      if (!inspectorOpen) togglePanel('inspector');
      setFlash(null);
      window.clearTimeout(flashTimer.current);
      // a frame later, so that a second click on the same change flashes again
      requestAnimationFrame(() => setFlash(card.key));
      flashTimer.current = window.setTimeout(() => setFlash(null), 1800);
    },
    [select, inspectorOpen, togglePanel],
  );
  const jumpToChange = useCallback(
    (change: Change) => {
      const cards = layoutRef.current.cards;

      for (const s of change.screens) {
        if (s.missing) continue;
        const own = cards.find((c) => c.screenId === s.id);

        if (own) return land(own);
        // its place shows another version (the approved one, or another change's): show this change's there first
        const place = s.replaces;

        if (place !== undefined && cards.some((c) => inViewRef.current.placeOf(c.screenId) === place)) {
          chooseVersion(place, s.id);
          setLanding(s.id);

          return;
        }
      }
    },
    [land, chooseVersion],
  );
  // the version chosen for the jump is laid out: before the paint, so the camera and the card arrive together
  useLayoutEffect(() => {
    if (!landing) return;
    const card = layout.cards.find((c) => c.screenId === landing);

    if (!card) return;
    setLanding(null);
    land(card);
  }, [landing, layout, land]);
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  // ---- keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTextField(e.target)) return;
      const c = ctrl.current;

      if (!c) return;
      const { w, h } = sizeOf(root.current);

      if (e.key === 'Escape') {
        setActive(null);
        select(null);
      } else if (e.shiftKey && e.code === 'Digit1') c.set(fitAll());
      else if (e.shiftKey && e.code === 'Digit0') c.set(zoomTo(c.camera, 1, w / 2, h / 2));
      else if (e.key === '+' || e.key === '=') c.set(zoomAt(c.camera, 1.25, w / 2, h / 2));
      else if (e.key === '-') c.set(zoomAt(c.camera, 0.8, w / 2, h / 2));
      else return;
      e.preventDefault();
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [fitAll, select]);

  // the active (scrollable) card is the clicked one while its screen stays selected; another selection ends it
  useEffect(() => {
    setActive((a) =>
      a && selected && layoutRef.current.cards.find((c) => c.key === a)?.screenId === selected ? a : null,
    );
  }, [selected]);

  // a screen picked in the left panel or the search: bring its first card into view
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a focus request moves the camera, a plain selection does not
  useEffect(() => {
    const c = selected ? layoutRef.current.cards.find((x) => x.screenId === selected) : undefined;

    if (c && ctrl.current && focusTick) ctrl.current.set(centerIn(ctrl.current.camera, c, freeArea(root.current), 0.7));
  }, [focusTick]);

  // ---- clicks: a click on a screen selects it and shows its details on the right (in the dev seat, its code), the same in
  // every mode; the prototype starts from ▶ above the screen or a double click; a click on the empty board clears the
  // selection; never after a drag
  /** What is under the pointer, not the event target: whatever the browser picks as a click's target (a captured
   * pointer, an overlay), the thing the person clicked is the one under the pointer. */
  const under = (e: React.MouseEvent) => (document.elementFromPoint(e.clientX, e.clientY) ?? e.target) as Element;
  const cardAt = (e: React.MouseEvent) => {
    const target = under(e);

    return target.closest('[data-pd-ui]')
      ? undefined
      : (outsideScreens(target).closest<HTMLElement>('[data-pd-card]') ?? null);
  };
  const screenAt = (e: React.MouseEvent) => {
    const card = cardAt(e);

    return card === undefined ? undefined : (card?.dataset.screen ?? null);
  };
  const showDetails = (screen: string) => {
    select(screen);
    if (!inspectorOpen) togglePanel('inspector');
  };
  const onClick = (e: React.MouseEvent) => {
    // the comment button above a card: the bubble with the screen's comments, next to it (a second click closes it)
    const comment = (e.target as Element).closest<HTMLElement>('[data-pd-comment]')?.dataset.pdComment;

    if (comment) {
      select(comment);
      openComments(commentsOn === comment ? null : comment);

      return;
    }
    // a feature's name, or a card leading to another feature: they open it, unless the pointer dragged the board.
    // They are part of the board (a drag that starts on them moves it), so the address is followed here
    const go = outsideScreens(under(e)).closest<HTMLAnchorElement>('a[data-pd-feature], a[data-pd-exit]');
    // the small card of a screen another feature draws: to the live card, selected
    const ref = outsideScreens(under(e)).closest<HTMLElement>('[data-pd-ref]')?.dataset.pdRef;

    if (go) e.preventDefault();
    if (ctrl.current?.consumeDrag()) return;
    if (go) {
      window.location.hash = go.getAttribute('href') ?? '';

      return;
    }
    if (ref) {
      const live = layoutRef.current.cards.find((c) => c.screenId === ref);

      if (live) {
        setActive(null);
        land(live);
      }

      return;
    }
    const card = cardAt(e);

    if (card === undefined) return;
    if (card?.dataset.screen) {
      // the clicked screen becomes the active one: the wheel scrolls it until Esc or a click on the empty board
      setActive(card.dataset.pdCard ?? null);
      showDetails(card.dataset.screen);

      return;
    }
    setActive(null);
    select(null);
  };
  const onDoubleClick = (e: React.MouseEvent) => {
    const screen = screenAt(e);

    if (screen) openScreen(screen);
  };

  // ---- highlight: the screen under the pointer, the screens it leads to and comes from, and the arrows of the feature
  // that touch it; or the arrow under the pointer and its two ends. Classes on the elements, never a render
  const lit = useRef<Lit | null>(null);
  const worldIndex = useRef<WorldIndex>({ edges: new Map(), screens: new Map() });
  // what the pointer is over, so a render (the links of the screens come in a moment after the cards) can work the light out again
  const pointed = useRef<Element | null>(null);
  const hoverAt = (target: Element) => {
    pointed.current = target;
    const L = layoutRef.current;
    const mine = outsideScreens(target);
    const edgeId = mine.closest<HTMLElement | SVGElement>('[data-pd-edge]')?.dataset.pdEdge;
    const edge = edgeId ? L.edges.find((x) => x.id === edgeId) : undefined;
    let next: typeof lit.current = null;

    // the name card of a field: its ways into other features and in from them (quiet until then, see board.css)
    const field = edge ? undefined : mine.closest<HTMLElement>('a[data-pd-feature]')?.dataset.pdFeature;

    if (edge) next = { edges: new Set([edge.id]), screens: new Set([edge.from, edge.to]) };
    else if (field) {
      const fieldOf = new Map<string, string>([
        ...L.cards.map((c) => [c.screenId, c.field] as const),
        ...L.refs.map((n) => [n.id, n.field] as const),
      ]);
      const ways = L.edges.filter(
        (x) => x.kind === 'cross' && (fieldOf.get(x.from) === field || fieldOf.get(x.to) === field),
      );

      // the whole field, and where its ways lead
      const own = [
        ...L.cards.filter((c) => c.field === field).map((c) => c.screenId),
        ...L.refs.filter((n) => n.field === field).map((n) => n.id),
      ];

      next = {
        edges: new Set(ways.map((x) => x.id)),
        screens: new Set([...own, ...ways.flatMap((x) => [x.from, x.to])]),
      };
    } else {
      const screen =
        mine.closest<HTMLElement>('[data-pd-card]')?.dataset.screen ??
        mine.closest<HTMLElement>('[data-pd-ref]')?.dataset.pdNode;

      if (screen && viewLinks) {
        // one screen, wherever it stands: its live card and the small cards that stand for it in other features
        const of = L.refs.find((n) => n.id === screen)?.screen ?? screen;
        const ids = new Set([of, ...L.refs.filter((n) => n.screen === of).map((n) => n.id)]);
        const touching = L.edges.filter((x) => ids.has(x.from) || ids.has(x.to));

        // the screens it links to and from, and the ends of its arrows (a state hangs under its step without a link)
        next = {
          edges: new Set(touching.map((x) => x.id)),
          screens: new Set([
            ...ids,
            ...targetsOf(viewLinks, of),
            ...(viewSources.get(of) ?? []),
            ...touching.flatMap((x) => [x.from, x.to]),
          ]),
        };
      }
    }
    const was = lit.current;

    if (
      was === next ||
      (was &&
        next &&
        was.edges.size === next.edges.size &&
        [...next.edges].every((x) => was.edges.has(x)) &&
        was.screens.size === next.screens.size &&
        [...next.screens].every((x) => was.screens.has(x)))
    )
      return;
    lit.current = next;
    light(world.current, worldIndex.current, was, next);
  };
  const unlight = () => {
    pointed.current = null;
    light(world.current, worldIndex.current, lit.current, null);
    lit.current = null;
  };
  // after a render: the index of the board's own elements again (a card may be a new element), and the light under the
  // pointer back on (a render may rewrite a card's classes)
  useLayoutEffect(() => {
    if (!world.current) return;
    worldIndex.current = indexWorld(world.current);
    if (lit.current) light(world.current, worldIndex.current, null, lit.current);
    // the layout or the links may have changed under a still pointer: what it is over may now touch other arrows
    if (pointed.current?.isConnected) hoverAt(pointed.current);
  });

  const statusFilter = options.statusFilter;
  const flowStatus = useCallback(
    (key: string) => statusOf(statuses, flowStatusId(page.key, key)),
    [statuses, page.key],
  );
  // statuses belong to features (flows): a card shows when one of the flows it is in has the status asked for
  const cardState = (c: Card): 'idle' | 'hl' | 'dim' => {
    if (team.workStatus && statusFilter && !c.flows.some((f) => flowStatus(f).status === statusFilter)) return 'dim';
    if (selected) return selected === c.screenId ? 'hl' : 'idle';

    return 'idle';
  };

  const counts = useMemo(() => {
    const n = new Map<Status, number>();

    page.flows.forEach((f) => {
      const st = statusOf(statuses, flowStatusId(page.key, f.key)).status;

      if (st) n.set(st, (n.get(st) ?? 0) + 1);
    });

    return n;
  }, [page, statuses]);

  // the inspector shows the page summary when nothing is selected
  const screensCount = new Set(layout.cards.map((c) => c.screenId)).size;

  useEffect(() => {
    setInspectorExtra(
      <section className="pd-insp">
        <h4>{t.summary}</h4>
        <p className="pd-muted">{links ? t.featuresSummary(layout.fields.length, screensCount) : t.detecting}</p>
        <ul className="pd-insp__features">
          {/* the features as the board draws them (as declared): each with the flows that branch off it */}
          {layout.fields.flatMap((field) =>
            field.flows.map((key, i) => {
              const f = page.flows.find((q) => q.key === key);

              return f ? (
                <li key={f.key} className={i ? 'is-branch' : undefined}>
                  <a href={canvasHash('board', page.key, f.key)}>
                    {f.name} <small className="pd-insp__key">{f.key}</small>
                  </a>
                  <span className="pd-insp__pills">
                    <FeaturePills id={flowStatusId(page.key, f.key)} entry={flowStatus(f.key)} />
                  </span>
                </li>
              ) : null;
            }),
          )}
        </ul>
        {team.workStatus && (
          <ul className="pd-insp__counts">
            {STATUSES.filter((st) => counts.get(st)).map((st: Status) => (
              <li key={st}>
                <i className={`pd-dot pd-status--${st}`} /> {t.statusLabels[st]} <b>{counts.get(st)}</b>
              </li>
            ))}
          </ul>
        )}
      </section>,
    );

    return () => setInspectorExtra(null);
  }, [counts, screensCount, layout.fields, links, t, page, flowStatus, team.workStatus]);

  const hueOf = new Map(layout.fields.map((f) => [f.key, f.hue]));
  const hue = (field: string) => hueOf.get(field) ?? 'teal';

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the board is a canvas the pointer works on; its keys are listened to on the window
    // biome-ignore lint/a11y/useKeyWithClickEvents: the left panel and the search select screens from the keyboard
    <div
      ref={root}
      className="pd-board pd-board--live"
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onPointerOver={(e) => hoverAt(e.target as Element)}
      onPointerLeave={unlight}
    >
      {page.flows.length === 0 && <div className="pd-empty">{t.noFlows}</div>}
      {measuring && <Measure host={root} on="board" />}
      <ChangesBar page={page} onJump={jumpToChange} />

      <div ref={world} className="pd-world" style={{ width: layout.w, height: layout.h }}>
        {layout.fields.map((f) => (
          <div key={f.key} className="pd-field" style={{ left: f.x, top: f.y, width: f.w, height: f.h }} />
        ))}
        <svg aria-hidden="true" className="pd-svg" width={layout.w} height={layout.h}>
          {layout.edges.map((e) => (
            <Arrow
              key={e.id}
              id={e.id}
              pts={e.pts}
              dashed={e.dashed}
              className={`pd-edge ${edgeClass(e, hue(e.field), false)}`}
            />
          ))}
        </svg>
        {layout.cards.map((c) => {
          const s = byId.get(c.screenId)!;
          const place = inView.placeOf(c.screenId);

          return (
            <BoardCard
              key={c.key}
              card={c}
              screen={s}
              viewport={project.viewports[s.viewport ?? project.config.defaultViewport]!}
              live={mounted.has(c.key)}
              state={cardState(c)}
              active={active === c.key}
              place={place}
              versions={place ? changes.versionsOf(place) : undefined}
              entry={changes.of(c.screenId)}
              view={changeView}
              flash={flash === c.key}
            />
          );
        })}
        {layout.edges
          .filter((e) => e.label && e.labelRect)
          .map((e) => (
            <EdgeLabel key={`l${e.id}`} edge={e} className={`pd-dg-label ${edgeClass(e, hue(e.field), false)}`} />
          ))}
        {layout.fields.map((f) => (
          <div
            key={`h${f.key}`}
            className="pd-field__head"
            // within its field, the same distance from the right edge as from the left: the pills shrink, never spill
            style={{
              left: f.head.x,
              top: f.head.y,
              height: f.head.h,
              maxWidth: f.x + f.w - f.head.x - (f.head.x - f.x),
            }}
          >
            <a
              className="pd-dg-head"
              style={{ width: f.head.w, height: f.head.h }}
              href={canvasHash('board', page.key, f.key)}
              data-pd-feature={f.key}
              title={t.openFeature}
            >
              <i className={hueClass(f.hue)} />
              <b>{f.name}</b>
              <span>{f.meta}</span>
            </a>
            {/* the feature's own (its main flow's); the flows that branch off it carry theirs in the left panel */}
            <FeaturePills id={flowStatusId(page.key, f.flows[0]!)} entry={flowStatus(f.flows[0]!)} />
          </div>
        ))}
        {layout.refs.map((n) => (
          <RefCard key={n.id} node={n} hue={hue(n.ref?.field ?? n.field)} />
        ))}
        {layout.exits.map((n) =>
          n.exit ? (
            <a
              key={n.id}
              className="pd-dg-exit"
              style={{ left: n.x, top: n.y, width: n.w, height: n.h }}
              href={canvasHash('board', page.key, n.exit.flowKey)}
              data-pd-node={n.id}
              data-pd-exit={n.exit.flowKey}
            >
              <span>
                <small>{t.anotherFeature}</small>
                <b>{n.label}</b>
              </span>
              <Icon name="arrow-up-right" size={16} />
            </a>
          ) : null,
        )}
      </div>
    </div>
  );
};
