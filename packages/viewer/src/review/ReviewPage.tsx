import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ComponentType } from 'react';

import { REVIEW_STAGES, screenName } from '@uncool-pro/orbito-core';
import type { ChangeScreen, ReviewStage, Screen, Viewport } from '@uncool-pro/orbito-core';

import { LiveScreen } from '../board/BoardCard';
import { useFindingTitles } from '../board/findings';
import { wheelPixels } from '../canvas/camera';
import { isTextField } from '../dom';
import { useT } from '../i18n';
import { useSettings } from '../settings';
import { canEditStatuses, setFeature, useStatuses } from '../status';
import { useViewer } from '../app/context';
import { Icon } from '../app/icons';
import { go, goInPlace, lastCanvasHash, reviewHash } from '../app/routes';
import { markReview } from '../app/shell/reviewSession';
import { StageActions } from './StageActions';

type Mode = 'side' | 'swap';
type Zoom = 'fit' | number;

const PAD = 16; // around the screens in the stage
const GAP = 24; // between the sides
const CAPTION = 48; // a side's caption above its screen
const FRAME_PAD = 3; // a screen's frame is outlined in the accent colour, and the outline needs room inside its box
const MIN_K = 0.1;
const MAX_K = 4;
/**
 * Screens narrower than this are phones: their versions fit side by side. Wider ones (a tablet, the web) are looked at
 * one at a time, flipped with the buttons, the arrows or Space: side by side they would be too small to read. One way per
 * kind of screen, never a choice (Jakub, 15.12.2026).
 */
const NARROW = 600;

const fitK = (vp: Viewport, w: number, h: number) => Math.min(1, w / vp.width, h / vp.height);

/**
 * The innermost scroll area of a screen under the pointer (`data-pd-scroll`, what the screen frames mark), or the first
 * one that can scroll: the wheel over a screen on the review page scrolls it, as over the active screen of the board.
 */
const scrollAreaAt = (frame: HTMLElement, x: number, y: number) => {
  const areas = [...frame.querySelectorAll<HTMLElement>('[data-pd-scroll]')].filter(
    (e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1,
  );
  const under = areas.filter((e) => {
    const r = e.getBoundingClientRect();

    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  });

  return under[under.length - 1] ?? areas[0];
};

/**
 * A screen as it is, untouched, at the scale asked: the same renderer as the board and the details, scaled only from
 * outside (the container's transform). It sits in a box that scrolls when the screen is bigger than the room it has, and
 * the wheel over it scrolls the screen's own scroll area, each side on its own: a change is often halfway down a screen.
 */
const Side = ({
  screen,
  viewport,
  k,
  fit,
  width,
  height,
  missing,
  isNew,
}: {
  screen?: Screen<ComponentType>;
  viewport: Viewport;
  k: number;
  /** At Fit the screen is sized to its room: nothing to scroll, not even the pixel a border adds. */
  fit: boolean;
  width: number;
  height: number;
  /** The id of a screen the change names whose file is not in the project: said in its place, nothing is drawn. */
  missing?: string;
  /** No screen on this side because the screen is new. */
  isNew?: boolean;
}) => {
  const frame = { x: 0, y: 0, w: Math.round(viewport.width * k), h: Math.round(viewport.height * k), scale: k };
  const t = useT();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;

    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      const area = scrollAreaAt(el, e.clientX, e.clientY);

      if (!area) return;
      const { dx, dy } = wheelPixels(e, el.clientHeight);
      const top = area.scrollTop;
      const left = area.scrollLeft;

      area.scrollTop += dy / k;
      area.scrollLeft += dx / k;
      // the screen took the wheel: the page does not scroll as well (at its end, the box around it may)
      if (area.scrollTop !== top || area.scrollLeft !== left) e.preventDefault();
    };

    el.addEventListener('wheel', onWheel, { passive: false });

    return () => el.removeEventListener('wheel', onWheel);
  }, [k]);

  return (
    <div className={fit ? 'pd-review__scroll is-fit' : 'pd-review__scroll'} ref={box} style={{ width, height }}>
      {missing ? (
        <div
          className="pd-review__frame pd-review__frame--new"
          data-missing={missing}
          style={{ width: frame.w, height: frame.h }}
        >
          <b>{t.reviewMissing}</b>
          <small>{t.reviewMissingSub(missing)}</small>
        </div>
      ) : screen ? (
        <div className="pd-review__frame" style={{ width: frame.w, height: frame.h }}>
          <LiveScreen screen={screen} viewport={viewport} card={{ frame }} />
        </div>
      ) : (
        <div className="pd-review__frame pd-review__frame--new" style={{ width: frame.w, height: frame.h }}>
          <b>{isNew ? t.reviewNewScreen : t.reviewMissing}</b>
          <small>{t.reviewNewScreenSub}</small>
        </div>
      )}
    </div>
  );
};

/** One version shown on the review page: the approved screen, or the screen of a stage of the change, or the latest. */
type SideSpec = {
  key: string;
  screen?: Screen<ComponentType>;
  viewport: Viewport;
  name: string;
  sub: string;
  /** Its name on the button that flips to it (a wide screen). */
  tab: string;
  missing?: string;
  latest: boolean;
};

/**
 * The review of one change: its screens one at a time (‹ › or a list, the screen in the address), the approved screen
 * (what developers see) against the change, what changed, and the decision. A screen that is new has nothing to compare
 * with and is shown alone. When the team reviews in stages, each stage's version of the screen stands beside the
 * approved one (Approved, UX, UI), never one overwritten by another, and the decision is per screen: the button says
 * where it goes next. The screens get the whole room of the page: phones side by side, close to each other, a tablet or
 * web screen one at a time, flipped with the buttons or with ← → and Space; the kind of screen decides, there is no
 * switch. Fit, 100% and the plus and minus zoom; each screen scrolls on its own. The screens are rendered untouched and
 * only scaled from outside; the decisions go to `.orbito/status.json` like every status of the board.
 */
export const ReviewPage = ({ changeId, screenId }: { changeId: string; screenId?: string }) => {
  const { project, screens, changes } = useViewer();
  const t = useT();
  const statuses = useStatuses();
  const { team } = useSettings();
  const change = changes.find(changeId);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [shownKey, setShownKey] = useState<string | null>(null);
  const [zoom, setZoom] = useState<Zoom>('fit');
  const titles = useFindingTitles(change?.report);
  const back = lastCanvasHash();
  const stage = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: 0, h: 0 });

  // the tab is in the address (`#/review/<change>/<screen>`): the first screen when it names none of the change
  // an earlier stage's screen (a card's Compare on the UX version) opens the screen of the change it is a stage of
  const asked = screenId !== undefined ? (changes.of(screenId)?.screen.id ?? screenId) : undefined;
  const index = Math.max(0, change?.screens.findIndex((s) => s.id === asked) ?? 0);
  const current: ChangeScreen | undefined = change?.screens[index];
  const vp = (s: Screen<ComponentType>) => project.viewports[s.viewport ?? project.config.defaultViewport]!;
  const latest = current ? screens.get(current.id) : undefined;
  const approved = current?.replaces ? screens.get(current.replaces) : undefined;
  // a screen whose file is missing has no viewport of its own: the project's default (always one it has) holds its place
  const viewport = latest
    ? vp(latest)
    : approved
      ? vp(approved)
      : project.viewports[project.config.defaultViewport ?? 'mobile']!;
  const mode: Mode = (viewport?.width ?? 0) < NARROW ? 'side' : 'swap';
  // the stages in their order (a later stage named but not made yet comes after the one in front, marked missing)
  const rank = (st: { stage?: ReviewStage }) => (st.stage ? REVIEW_STAGES.indexOf(st.stage) : REVIEW_STAGES.length);
  // with stages on, a version that names no stage is the UX one (where every screen starts)
  const stageOf = (st: { stage?: ReviewStage }) => st.stage ?? (team.reviewStages ? 'ux' : undefined);
  const staged = current ? [...(current.earlier ?? []), current].sort((a, b) => rank(a) - rank(b)) : [];
  const sides: SideSpec[] = current
    ? [
        ...(current.replaces !== undefined
          ? [
              {
                key: 'approved',
                screen: approved,
                viewport: approved ? vp(approved) : viewport,
                name: t.reviewApprovedSide,
                sub: t.reviewApprovedSub,
                tab: staged.some((st) => stageOf(st)) ? t.reviewApprovedSide : t.reviewBefore,
                ...(approved ? {} : { missing: current.replaces }),
                latest: false,
              },
            ]
          : []),
        ...staged.map((st) => {
          const sc = screens.get(st.id);
          const last = st.id === current.id;
          const own = stageOf(st);
          const name = own
            ? t.stageLabels[own]
            : current.replaces !== undefined
              ? t.reviewLatestSide
              : t.reviewNewScreen;

          return {
            key: st.id,
            screen: sc,
            viewport: sc ? vp(sc) : viewport,
            name,
            sub: own
              ? last
                ? t.reviewStageLatestSub
                : t.reviewStageEarlierSub
              : current.replaces !== undefined
                ? t.reviewLatestSub
                : t.reviewNewScreenSub,
            tab: own ? name : t.reviewAfter,
            ...(sc ? {} : { missing: st.id }),
            latest: last,
          };
        }),
      ]
    : [];
  const shown =
    sides.find((x) => x.key === shownKey) ??
    sides.find((x) => x.key === screenId) ??
    sides.find((x) => x.latest) ??
    sides[sides.length - 1];

  // the screen looked at is the review session's: back on the board, the panel goes on from here
  useEffect(() => {
    if (change && current) markReview(change.id, current.id);
  }, [change, current]);

  // the room the screens have: measured before the first paint, then whenever the window or the layout changes it
  // biome-ignore lint/correctness/useExhaustiveDependencies: the stage is there once the change is, so a change that shows up later (an edit of the flows) measures it again
  useLayoutEffect(() => {
    const el = stage.current;

    if (!el) return;
    const measure = () =>
      setRoom({ w: Math.max(0, el.clientWidth - PAD * 2), h: Math.max(0, el.clientHeight - PAD * 2) });

    measure();
    const ro = new ResizeObserver(measure);

    ro.observe(el);

    return () => ro.disconnect();
  }, [change]);

  // one at a time, the sides keep the same place in their box (at 100%), so a flip compares the same part; side by side
  // each one scrolls on its own
  useEffect(() => {
    const el = stage.current;

    if (!el || mode !== 'swap') return;
    // the scroll events the copying itself causes are not copied back (a shorter side stops at its end and would pull
    // the longer one back with it)
    let syncing = false;
    let frame = 0;
    const onScroll = (e: Event) => {
      const from = e.target as HTMLElement;

      if (syncing || !from.classList?.contains('pd-review__scroll')) return;
      syncing = true;
      for (const other of el.querySelectorAll<HTMLElement>('.pd-review__scroll')) {
        if (other === from) continue;
        other.scrollTop = from.scrollTop;
        other.scrollLeft = from.scrollLeft;
      }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        syncing = false;
      });
    };

    el.addEventListener('scroll', onScroll, true);

    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('scroll', onScroll, true);
    };
  }, [mode]);

  const keys = sides.map((x) => x.key).join('\u0000');
  const flip = useCallback(
    (to?: 'prev' | 'next' | 'cycle') => {
      const list = keys.split('\u0000');

      setShownKey((was) => {
        const at = Math.max(0, list.indexOf(was ?? list[list.length - 1]!));
        const i =
          to === 'prev'
            ? Math.max(0, at - 1)
            : to === 'next'
              ? Math.min(list.length - 1, at + 1)
              : (at + 1) % list.length;

        return list[i] ?? null;
      });
    },
    [keys],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTextField(e.target)) return;
      if (e.key === 'Escape') go(back);
      else if (mode === 'swap' && e.key === 'ArrowLeft') flip('prev');
      else if (mode === 'swap' && e.key === 'ArrowRight') flip('next');
      else if (mode === 'swap' && e.key === ' ' && !(e.target as Element | null)?.closest?.('button, a, input, select'))
        flip('cycle');
      else return;
      e.preventDefault();
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [back, mode, flip]);

  if (!change || !current)
    return (
      <div className="pd-review">
        <div className="pd-review__card">
          <header className="pd-review__head">
            <a className="pd-review__back" href={back}>
              <Icon name="arrow-left" size={14} />
              {t.reviewBoard}
            </a>
          </header>
          <p className="pd-review__empty">{t.reviewNoChange}</p>
        </div>
      </div>
    );

  const decision = changes.decisionOf(statuses, change);
  const editable = canEditStatuses();
  const plan = changes.onApproval(change);
  const lines = [
    ...(current.note ? [current.note] : []),
    ...current.findings.map((n) => titles[n]).filter((x): x is string => !!x),
  ];
  const stagesOn = team.reviewStages;
  const approvedScreens = stagesOn
    ? change.screens.filter((s) => changes.progressOf(statuses, change, s).approved).length
    : 0;
  const anyMissing = change.screens.some((s) => s.missing);
  // moved on to UI with no UI version made yet: the board never makes screens, the person's AI does
  const uiToMake =
    stagesOn &&
    changes.progressOf(statuses, change, current).stage === 'ui' &&
    !changes.progressOf(statuses, change, current).approved &&
    !staged.some((st) => st.stage === 'ui');
  const allApproved = !anyMissing && approvedScreens === change.screens.length;
  const n = sides.length;
  // the room of one screen: an equal share of the width side by side, all of it one at a time (less the caption above)
  const paneW = mode === 'side' ? Math.floor((room.w - GAP * (n - 1)) / n) : room.w;
  const paneH = Math.max(0, room.h - CAPTION);
  const fits = (v: Viewport) => fitK(v, paneW - FRAME_PAD * 2, paneH - FRAME_PAD * 2);
  const fit = Math.max(
    MIN_K,
    mode === 'side' ? Math.min(...sides.map((x) => fits(x.viewport))) : fits(shown!.viewport),
  );
  const k = zoom === 'fit' ? fit : zoom;
  const zoomBy = (f: number) => setZoom(Math.min(MAX_K, Math.max(MIN_K, k * f)));
  // a side is as wide as its screen (side by side the screens stand close, centred), never wider than its share
  const sideW = (v: Viewport) => (mode === 'side' ? Math.min(paneW, Math.round(v.width * k) + FRAME_PAD * 2) : paneW);

  return (
    <div className="pd-review" data-change={change.id}>
      <div className="pd-review__card">
        {/* one row: where you are, which screen, how to look at it */}
        <header className="pd-review__head">
          <a className="pd-review__back" href={back}>
            <Icon name="arrow-left" size={14} />
            {t.reviewBoard}
          </a>
          <h1>{change.name}</h1>
          <span className={`pd-changes__state is-${decision}`}>{t.changeStates[decision]}</span>
          {change.screens.length > 1 && (
            <nav className="pd-review__step" aria-label={t.changeScreens(change.screens.length)}>
              <button
                type="button"
                className="pd-btn pd-btn--sm pd-btn--soft pd-review__stepbtn"
                disabled={index === 0}
                title={t.reviewPrev}
                aria-label={t.reviewPrev}
                onClick={() => goInPlace(reviewHash(change.id, change.screens[index - 1]!.id))}
              >
                <Icon name="chevron-left" size={14} />
              </button>
              <span className="pd-review__pick">
                <select
                  value={current.id}
                  aria-label={t.reviewWhich}
                  onChange={(e) => goInPlace(reviewHash(change.id, e.target.value))}
                >
                  {change.screens.map((s, i) => (
                    <option key={s.id} value={s.id}>
                      {`${i + 1}. ${tabName(s, screens)}${codeOf(s, screens) ? ` · ${codeOf(s, screens)}` : ''}`}
                    </option>
                  ))}
                </select>
                <Icon name="chevron-down" size={14} />
              </span>
              <button
                type="button"
                className="pd-btn pd-btn--sm pd-btn--soft pd-review__stepbtn"
                disabled={index === change.screens.length - 1}
                title={t.reviewNext}
                aria-label={t.reviewNext}
                onClick={() => goInPlace(reviewHash(change.id, change.screens[index + 1]!.id))}
              >
                <Icon name="chevron-right" size={14} />
              </button>
              <span className="pd-review__of">{t.reviewOf(index + 1, change.screens.length)}</span>
            </nav>
          )}
          <div className="pd-review__tools">
            {mode === 'swap' && n > 1 && (
              <>
                {/* biome-ignore lint/a11y/useSemanticElements: a row of buttons; <fieldset> belongs to forms */}
                <div className="pd-vseg pd-vseg--lg" role="group" aria-label={t.reviewMode}>
                  {sides.map((x) => (
                    <button
                      key={x.key}
                      type="button"
                      aria-pressed={shown?.key === x.key}
                      className={shown?.key === x.key ? 'is-on' : ''}
                      onClick={() => setShownKey(x.key)}
                    >
                      {x.tab}
                    </button>
                  ))}
                </div>
                <small className="pd-muted">{t.reviewFlipHint}</small>
              </>
            )}
            {/* biome-ignore lint/a11y/useSemanticElements: a row of buttons; <fieldset> belongs to forms */}
            <div className="pd-review__zoom" role="group" aria-label={t.reviewZoom}>
              <button
                type="button"
                className="pd-btn pd-btn--sm"
                aria-pressed={zoom === 'fit'}
                onClick={() => setZoom('fit')}
              >
                {t.reviewFit}
              </button>
              <button type="button" className="pd-btn pd-btn--sm" aria-pressed={zoom === 1} onClick={() => setZoom(1)}>
                100%
              </button>
              <button
                type="button"
                className="pd-btn pd-btn--sm"
                aria-label={t.reviewZoomOut}
                onClick={() => zoomBy(1 / 1.25)}
              >
                −
              </button>
              <span className="pd-review__k" data-zoom={Math.round(k * 100)}>
                {Math.round(k * 100)}%
              </span>
              <button
                type="button"
                className="pd-btn pd-btn--sm"
                aria-label={t.reviewZoomIn}
                onClick={() => zoomBy(1.25)}
              >
                +
              </button>
            </div>
          </div>
        </header>
        <div className="pd-review__stage" ref={stage} data-mode={mode} style={{ padding: PAD, gap: GAP }}>
          {room.w > 0 &&
            sides.map((x) => (
              <figure
                key={x.key}
                data-side={x.key}
                className={`pd-review__side${x.latest ? ' is-latest' : ''}${mode === 'swap' && x.key !== shown?.key ? ' is-off' : ''}`}
                style={{ width: sideW(x.viewport) }}
              >
                <figcaption className="pd-review__cap">
                  <b>{x.name}</b>
                  <small>{x.sub}</small>
                </figcaption>
                <Side
                  screen={x.screen}
                  missing={x.missing}
                  isNew={current.replaces === undefined}
                  viewport={x.viewport}
                  k={k}
                  fit={zoom === 'fit'}
                  width={sideW(x.viewport)}
                  height={paneH}
                />
              </figure>
            ))}
        </div>
        <footer className="pd-review__foot">
          {uiToMake ? (
            <p className="pd-review__tomake">
              <Icon name="info" size={14} />
              <span>{t.reviewMakeUi(tabName(current, screens))}</span>
            </p>
          ) : lines.length > 0 ? (
            <section className="pd-review__what">
              <h4>{t.reviewWhatChanged}</h4>
              <ul>
                {lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </section>
          ) : (
            <p className="pd-muted">{decision === 'review' ? '' : t.reviewDecided}</p>
          )}
          <div className="pd-review__decide">
            <div className="pd-review__buttons">
              {stagesOn && <StageActions change={change} screen={current} />}
              <button
                type="button"
                className={stagesOn && !allApproved ? 'pd-btn' : 'pd-btn pd-btn--primary'}
                disabled={!editable || decision === 'approved' || (stagesOn && !allApproved)}
                title={
                  stagesOn && !allApproved
                    ? anyMissing
                      ? t.reviewApproveMissingFirst
                      : t.reviewApproveAllFirst
                    : undefined
                }
                onClick={() => {
                  setAsking(false);
                  // an approval answers an earlier request for changes: its note goes
                  void setFeature(change.id, { status: 'approved', note: '' });
                }}
              >
                {(!stagesOn || allApproved) && <Icon name="check" size={14} />}
                {t.reviewApprove}
              </button>
              <button type="button" className="pd-btn" disabled={!editable} onClick={() => setAsking((a) => !a)}>
                {t.reviewAsk}
              </button>
            </div>
            {asking && (
              <form
                className="pd-review__ask"
                onSubmit={(e) => {
                  e.preventDefault();
                  void setFeature(change.id, { status: 'changes', note: note.trim() || undefined });
                  setAsking(false);
                  setNote('');
                }}
              >
                <input
                  className="pd-input"
                  value={note}
                  placeholder={t.reviewNote}
                  aria-label={t.reviewNote}
                  onChange={(e) => setNote(e.target.value)}
                />
                <button type="submit" className="pd-btn pd-btn--sm">
                  {t.reviewNoteSave}
                </button>
              </form>
            )}
            {stagesOn && (
              <p className="pd-review__saves" data-approved={approvedScreens}>
                {t.reviewScreensApproved(approvedScreens, change.screens.length)}
              </p>
            )}
            {plan.missing.length > 0 && <p className="pd-review__saves">{t.reviewMissingStops(plan.missing.length)}</p>}
            {!editable && <p className="pd-review__saves">{t.reviewCannotSave}</p>}
          </div>
        </footer>
      </div>
    </div>
  );
};

/** The tab: the name of the approved screen it replaces, or of the new screen. */
const tabName = (s: ChangeScreen, screens: Map<string, Screen<ComponentType>>) => {
  const screen = screens.get(s.replaces ?? s.id) ?? screens.get(s.id);

  return screen ? screenName(screen) : s.id;
};

/** The code of the screen the tab is about, small next to its name. */
const codeOf = (s: ChangeScreen, screens: Map<string, Screen<ComponentType>>) =>
  (screens.get(s.replaces ?? s.id) ?? screens.get(s.id))?.code ?? '';
