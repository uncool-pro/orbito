import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { computeLayout, flowStatusId, linkSources, statusOf, STATUSES, targetsOf } from '@uncool-pro/orbito-core';
import type { Card, Change, Page, Status } from '@uncool-pro/orbito-core';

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
import { useSettings } from '../settings';
import { canvasHash, openScreen } from '../app/routes';
import { BoardCard } from './BoardCard';
import { ChangesBar } from './ChangesBar';
import { isFar } from './detail';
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

export const Board = ({ page, flowKey }: { page: Page; flowKey?: string }) => {
  const { project, links, sources, screens: byId, nameOf, changes } = useViewer();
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
  const flows = useMemo(
    () => inView.flows(flowKey ? page.flows.filter((f) => f.key === flowKey) : page.flows),
    [page, flowKey, inView],
  );
  // arrows lead to the card that shows the screen they lead to
  const viewLinks = useMemo(() => (links ? inView.links(links) : links), [links, inView]);
  const viewSources = useMemo(() => (viewLinks ? linkSources(viewLinks) : sources), [viewLinks, sources]);
  const measuring = useMeasureOn();
  const layout = useMemo(
    () => computeLayout({ flows, screens: byId, viewports: project.viewports, links: viewLinks ?? {} }),
    [flows, byId, project.viewports, viewLinks],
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

  prefsRef.current = { wheelZooms: options.wheelZooms };
  activeRef.current = active;
  layoutRef.current = layout;
  inViewRef.current = inView;

  /** First view: the board as wide as the canvas, from the top (fitting a tall board whole makes every screen tiny). */
  const fitWidth = useCallback(() => {
    const { w, h } = sizeOf(root.current);
    const L = layoutRef.current;
    const k = Math.min(0.9, Math.max(0.2, (w - 48) / Math.max(1, L.w)));

    return L.h * k <= h - 80
      ? fitRect({ x: 0, y: 0, w: L.w, h: L.h }, { w, h }, { inset: topInset(root.current), maxK: 0.9 })
      : { k, x: (w - L.w * k) / 2, y: Math.max(24, topInset(root.current)) };
  }, []);
  const fitAll = useCallback(
    () =>
      fitRect({ x: 0, y: 0, w: layoutRef.current.w, h: layoutRef.current.h }, sizeOf(root.current), {
        inset: topInset(root.current),
        maxK: 1,
      }),
    [],
  );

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
    const controller: CanvasController = new CanvasController(el, {
      initial: readView(viewKey) ?? fitWidth(),
      onChange: (c) => {
        place(c);
        // far away the screens are drawn without the blur behind glass (see detail.ts); a class, not React state
        if (isFar(c.k, far) !== far) {
          far = !far;
          world.current?.classList.toggle('is-far', far);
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
        const cardEl = target.closest<HTMLElement>('[data-card]');

        if (!key || cardEl?.dataset.card !== key) return null;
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
    canvas.current = {
      zoomBy: (f) => {
        const { w, h } = sizeOf(root.current);

        controller.set(zoomAt(controller.camera, f, w / 2, h / 2));
      },
      fit: () => controller.set(fitAll()),
    };
    // a board opened in a hidden tab has no size yet: fit once it gets one (unless the user already moved)
    let ro: ResizeObserver | null = null;

    if (!readView(viewKey) && (el.clientWidth === 0 || el.clientHeight === 0)) {
      ro = new ResizeObserver(() => {
        if (!el.clientWidth || !el.clientHeight) return;
        ro?.disconnect();
        ro = null;
        if (!controller.consumeDrag()) controller.set(fitWidth());
      });
      ro.observe(el);
    }

    return () => {
      ro?.disconnect();
      window.clearTimeout(saveTimer);
      controller.destroy();
      release();
      ctrl.current = null;
      canvas.current = null;
    };
  }, [viewKey, fitAll, fitWidth, mountVisible, canvas]);

  // new cards (a version chosen on a card, a new screen) may appear in view: before the next paint, so no card shows its placeholder
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs again when the layout changes; mountVisible reads it from a ref
  useLayoutEffect(() => {
    if (ctrl.current) mountVisible(ctrl.current.camera);
  }, [layout, mountVisible]);

  // a change picked in the bar over the board: the camera goes to its first changed screen, showing that change's
  // version there (whatever the card showed before), and the card flashes once
  const [flash, setFlash] = useState<string | null>(null);
  const flashTimer = useRef(0);
  /** The screen of a change the camera goes to once the layout shows it (after a version was chosen on its card). */
  const [landing, setLanding] = useState<string | null>(null);
  const land = useCallback(
    (card: Card) => {
      if (!ctrl.current) return;
      ctrl.current.set(centerOn(ctrl.current.camera, card, sizeOf(root.current), 0.7));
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

    if (c && ctrl.current && focusTick) ctrl.current.set(centerOn(ctrl.current.camera, c, sizeOf(root.current), 0.7));
  }, [focusTick]);

  // ---- clicks: a click on a screen selects it and shows its details on the right (in the dev seat, its code), the same in
  // every mode; the prototype starts from ▶ above the screen or a double click; a click on the empty board clears the
  // selection; never after a drag
  /** The screen under the pointer, not the event target: whatever the browser picks as a click's target (a captured
   * pointer, an overlay), the screen the person clicked is the one under the pointer. */
  const cardAt = (e: React.MouseEvent) => {
    const target = (document.elementFromPoint(e.clientX, e.clientY) ?? e.target) as Element;

    return target.closest('[data-pd-ui]') ? undefined : (target.closest<HTMLElement>('[data-card]') ?? null);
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
    if (ctrl.current?.consumeDrag()) return;
    const card = cardAt(e);

    if (card === undefined) return;
    if (card?.dataset.screen) {
      // the clicked screen becomes the active one: the wheel scrolls it until Esc or a click on the empty board
      setActive(card.dataset.card ?? null);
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

  // ---- highlight
  const [hover, setHover] = useState<{ card?: string; edge?: string }>({});
  const statusFilter = options.statusFilter;
  const related = useMemo(() => {
    const edge = hover.edge ? layout.edges.find((e) => e.id === hover.edge) : undefined;

    if (edge) return new Set([edge.from, edge.to]);
    const card = hover.card ? layout.cards.find((c) => c.key === hover.card) : undefined;

    if (!card || !viewLinks) return null;

    return new Set([card.screenId, ...targetsOf(viewLinks, card.screenId), ...(viewSources.get(card.screenId) ?? [])]);
  }, [hover, layout, viewLinks, viewSources]);
  // statuses belong to features (flows); a card takes the status of the flow its lane shows
  const flowOfLane = useMemo(() => new Map(layout.lanes.map((l) => [l.key, l.flowKey])), [layout.lanes]);
  const flowStatus = useCallback(
    (flowKey: string) => statusOf(statuses, flowStatusId(page.key, flowKey)),
    [statuses, page.key],
  );
  const cardState = (c: Card): 'idle' | 'hl' | 'dim' => {
    if (team.workStatus && statusFilter && flowStatus(flowOfLane.get(c.laneKey) ?? c.laneKey).status !== statusFilter)
      return 'dim';
    if (related) return related.has(c.screenId) ? 'hl' : 'dim';
    if (selected) return selected === c.screenId ? 'hl' : 'idle';

    return 'idle';
  };
  const hoveredEdge = hover.edge ? layout.edges.find((e) => e.id === hover.edge) : undefined;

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
        <p className="pd-muted">{links ? t.featuresSummary(page.flows.length, screensCount) : t.detecting}</p>
        <ul className="pd-insp__features">
          {page.flows.map((f) => (
            <li key={f.key}>
              <a href={canvasHash('board', page.key, f.key)}>
                {f.name} <small className="pd-insp__key">{f.key}</small>
              </a>
              <span className="pd-insp__pills">
                <FeaturePills id={flowStatusId(page.key, f.key)} entry={flowStatus(f.key)} />
              </span>
            </li>
          ))}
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
  }, [counts, screensCount, links, t, page, flowStatus, team.workStatus]);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the board is a canvas the pointer works on; its keys are listened to on the window
    // biome-ignore lint/a11y/useKeyWithClickEvents: the left panel and the search select screens from the keyboard
    <div
      ref={root}
      className="pd-board"
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onPointerOver={(e) => {
        const card = (e.target as Element).closest<HTMLElement>('[data-card]')?.dataset.card;

        setHover((h) => (h.edge || h.card === card ? h : { card }));
      }}
      onPointerLeave={() => setHover({})}
    >
      {flows.length === 0 && <div className="pd-empty">{t.noFlows}</div>}
      {measuring && <Measure host={root} on="board" />}
      <ChangesBar page={page} onJump={jumpToChange} />

      <div ref={world} className="pd-world" style={{ width: layout.w, height: layout.h }}>
        {layout.lanes.map((l) => (
          <div key={l.key} className="pd-lane" style={{ top: l.y, width: l.w, height: l.h }}>
            <div className="pd-lane__label">
              <b>{l.key}</b>
              <span>{l.name}</span>
              <small>{t.cards(l.cards.length)}</small>
              <FeaturePills id={flowStatusId(page.key, l.flowKey)} entry={flowStatus(l.flowKey)} />
            </div>
          </div>
        ))}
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
        <svg aria-hidden="true" className="pd-svg" width={layout.w} height={layout.h}>
          <defs>
            {/* an open chevron of two strokes, 7 long and 9 wide, the same width and colour as its line; in user units, so a thicker line never swells it */}
            {['', '-hl'].map((v) => (
              <marker
                key={v}
                id={`pd-arrow${v}`}
                viewBox="-1.5 -1.5 11 12"
                refX="7"
                refY="4.5"
                markerWidth="11"
                markerHeight="12"
                markerUnits="userSpaceOnUse"
                orient="auto-start-reverse"
              >
                <path d="M0 0 L7 4.5 L0 9" className={`pd-arrow${v}`} />
              </marker>
            ))}
          </defs>
          {layout.edges.map((e) => {
            const on = hover.edge === e.id || (!!hover.card && (e.fromCard === hover.card || e.toCard === hover.card));
            const faded = !!related && !on;

            return (
              <g key={e.id} className={`pd-edge pd-edge--${e.kind}${on ? ' is-on' : ''}${faded ? ' is-faded' : ''}`}>
                <path
                  d={e.d}
                  className="pd-edge__hit"
                  onPointerEnter={() => setHover({ edge: e.id })}
                  onPointerLeave={() => setHover({})}
                />
                <path d={e.d} className="pd-edge__line" markerEnd={`url(#pd-arrow${on ? '-hl' : ''})`} />
              </g>
            );
          })}
          {hoveredEdge && (
            <g className="pd-edge-label" transform={`translate(${hoveredEdge.mid.x} ${hoveredEdge.mid.y})`}>
              <text textAnchor="middle" y={-8}>
                {hoveredEdge.label ? `“${hoveredEdge.label}” → ` : '→ '}
                {nameOf(hoveredEdge.to)}
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
};
