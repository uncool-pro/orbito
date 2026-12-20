import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ComponentType } from 'react';

import { screenName } from '@uncool-pro/orbito-core';
import type { ChangeScreen, Screen, Viewport } from '@uncool-pro/orbito-core';

import { LiveScreen } from '../board/BoardCard';
import { useFindingTitles } from '../board/findings';
import { isTextField } from '../dom';
import { useT } from '../i18n';
import { canEditStatuses, setFeature, useStatuses } from '../status';
import { useViewer } from '../app/context';
import { Icon } from '../app/icons';
import { go, goInPlace, lastCanvasHash, reviewHash } from '../app/routes';

type Mode = 'side' | 'swap';
type Zoom = 'fit' | number;

const PAD = 16; // around the screens in the stage
const GAP = 24; // between the two sides
const CAPTION = 48; // a side's caption above its screen
const FRAME_PAD = 3; // a screen's frame is outlined in the accent colour, and the outline needs room inside its box
const MIN_K = 0.1;
const MAX_K = 4;
/**
 * Screens narrower than this are phones: before and after fit side by side. Wider ones (a tablet, the web) are
 * looked at one at a time, flipped with Before / After, the arrows or Space: side by side they would be too small
 * to read. One way per kind of screen, never a choice (Jakub, 15.12.2026).
 */
const NARROW = 600;

const fitK = (vp: Viewport, w: number, h: number) => Math.min(1, w / vp.width, h / vp.height);

/**
 * A screen as it is, untouched, at the scale asked: the same renderer as the board and the details, scaled only from
 * outside (the container's transform). It sits in a box that scrolls when the screen is bigger than the room it has.
 */
const Side = ({
  screen,
  viewport,
  k,
  fit,
  width,
  height,
  scroller,
  onScroll,
  missing,
}: {
  screen?: Screen<ComponentType>;
  viewport: Viewport;
  k: number;
  /** At Fit the screen is sized to its room: nothing to scroll, not even the pixel a border adds. */
  fit: boolean;
  width: number;
  height: number;
  scroller: (el: HTMLDivElement | null) => void;
  onScroll: (el: HTMLDivElement) => void;
  /** The id of a screen the change names whose file is not in the project: said in its place, nothing is drawn. */
  missing?: string;
}) => {
  const frame = { x: 0, y: 0, w: Math.round(viewport.width * k), h: Math.round(viewport.height * k), scale: k };
  const t = useT();

  return (
    <div
      className={fit ? 'pd-review__scroll is-fit' : 'pd-review__scroll'}
      ref={scroller}
      style={{ width, height }}
      onScroll={(e) => onScroll(e.currentTarget)}
    >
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
          <b>{t.reviewNewScreen}</b>
          <small>{t.reviewNewScreenSub}</small>
        </div>
      )}
    </div>
  );
};

/**
 * The review of one change: its screens one at a time (‹ › or a list, the screen in the address), the approved screen (what developers see) against the latest one
 * (after the change), what changed, and the decision. The screens get the whole room of the page. A phone's
 * before and after stand side by side, each fitted to half the width; a wider screen (a tablet, the web) is shown
 * one at a time, fitted to the full area, and flips with Before / After or with ← → and Space. The kind of screen
 * decides, there is no switch. Fit, 100% and
 * the plus and minus zoom; a screen bigger than its room scrolls (the two sides together). The screens are rendered
 * untouched and only scaled from outside; the decision goes to `.orbito/status.json` like every status of the board.
 */
export const ReviewPage = ({ changeId, screenId }: { changeId: string; screenId?: string }) => {
  const { project, screens, changes } = useViewer();
  const t = useT();
  const statuses = useStatuses();
  const change = changes.find(changeId);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [swapSide, setSwapSide] = useState<'before' | 'after'>('after');
  const [zoom, setZoom] = useState<Zoom>('fit');
  const titles = useFindingTitles(change?.report);
  const back = lastCanvasHash();
  const stage = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: 0, h: 0 });
  const scrollers = useRef<(HTMLDivElement | null)[]>([null, null]);
  const syncing = useRef(false);

  // the tab is in the address (`#/review/<change>/<screen>`): the first screen when it names none of the change
  const index = Math.max(0, change?.screens.findIndex((s) => s.id === screenId) ?? 0);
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

  const flip = useCallback(
    (to?: 'before' | 'after') => setSwapSide((s) => to ?? (s === 'after' ? 'before' : 'after')),
    [],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTextField(e.target)) return;
      if (e.key === 'Escape') go(back);
      else if (mode === 'swap' && e.key === 'ArrowLeft') flip('before');
      else if (mode === 'swap' && e.key === 'ArrowRight') flip('after');
      else if (mode === 'swap' && e.key === ' ' && !(e.target as Element | null)?.closest?.('button, a, input, select'))
        flip();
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
  const missingBefore = current.replaces !== undefined && !approved ? current.replaces : undefined;
  const missingAfter = latest ? undefined : current.id;
  const lines = [
    ...(current.note ? [current.note] : []),
    ...current.findings.map((n) => titles[n]).filter((x): x is string => !!x),
  ];
  const vpBefore = approved ? vp(approved) : viewport;
  const vpAfter = latest ? vp(latest) : viewport;
  // the room of one screen: half the width side by side, all of it in Swap (less the caption above)
  const paneW = mode === 'side' ? Math.floor((room.w - GAP) / 2) : room.w;
  const paneH = Math.max(0, room.h - CAPTION);
  const fits = (v?: Viewport) => (v ? fitK(v, paneW - FRAME_PAD * 2, paneH - FRAME_PAD * 2) : 1);
  const fit = Math.max(
    MIN_K,
    mode === 'side' ? Math.min(fits(vpBefore), fits(vpAfter)) : fits(swapSide === 'before' ? vpBefore : vpAfter),
  );
  const k = zoom === 'fit' ? fit : zoom;
  const zoomBy = (f: number) => setZoom(Math.min(MAX_K, Math.max(MIN_K, k * f)));
  const sides = [
    ['before', approved, vpBefore, t.reviewApprovedSide, t.reviewApprovedSub, missingBefore],
    ['after', latest, vpAfter, t.reviewLatestSide, t.reviewLatestSub, missingAfter],
  ] as const;
  // the two sides scroll together, so the same part of both is in view (in Swap too: the one not shown keeps its place)
  const onScroll = (from: number) => (el: HTMLDivElement) => {
    if (syncing.current) return;
    const other = scrollers.current[1 - from];

    if (!other) return;
    syncing.current = true;
    other.scrollTop = el.scrollTop;
    other.scrollLeft = el.scrollLeft;
    requestAnimationFrame(() => {
      syncing.current = false;
    });
  };

  return (
    <div className="pd-review" data-change={change.id}>
      <div className="pd-review__card">
        <header className="pd-review__head">
          <a className="pd-review__back" href={back}>
            <Icon name="arrow-left" size={14} />
            {t.reviewBoard}
          </a>
          <h1>{change.name}</h1>
          <span className={`pd-changes__state is-${decision}`}>{t.changeStates[decision]}</span>
        </header>
        {change.screens.length > 1 && (
          <nav className="pd-review__step" aria-label={t.changeScreens(change.screens.length)}>
            <button
              type="button"
              className="pd-btn pd-btn--sm"
              disabled={index === 0}
              data-tip={t.reviewPrev}
              aria-label={t.reviewPrev}
              onClick={() => goInPlace(reviewHash(change.id, change.screens[index - 1]!.id))}
            >
              <Icon name="chevron-left" size={14} />
            </button>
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
            <button
              type="button"
              className="pd-btn pd-btn--sm"
              disabled={index === change.screens.length - 1}
              data-tip={t.reviewNext}
              aria-label={t.reviewNext}
              onClick={() => goInPlace(reviewHash(change.id, change.screens[index + 1]!.id))}
            >
              <Icon name="chevron-right" size={14} />
            </button>
            <span className="pd-review__of">{t.reviewOf(index + 1, change.screens.length)}</span>
          </nav>
        )}
        <div className="pd-review__bar">
          {mode === 'swap' && (
            <>
              {/* biome-ignore lint/a11y/useSemanticElements: a row of buttons; <fieldset> belongs to forms */}
              <div className="pd-vseg pd-vseg--lg" role="group" aria-label={t.reviewMode}>
                {(['before', 'after'] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    aria-pressed={swapSide === w}
                    className={swapSide === w ? 'is-on' : ''}
                    onClick={() => flip(w)}
                  >
                    {w === 'before' ? t.reviewBefore : t.reviewAfter}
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
        <div className="pd-review__stage" ref={stage} data-mode={mode} style={{ padding: PAD, gap: GAP }}>
          {room.w > 0 &&
            sides.map(([which, screen, v, name, sub, missing], i) => (
              <figure
                key={which}
                className={`pd-review__side${which === 'after' ? ' is-latest' : ''}${mode === 'swap' && which !== swapSide ? ' is-off' : ''}`}
                style={{ width: paneW }}
              >
                <figcaption className="pd-review__cap">
                  <b>{name}</b>
                  <small>{sub}</small>
                </figcaption>
                <Side
                  screen={screen}
                  missing={missing}
                  viewport={v ?? viewport}
                  k={k}
                  fit={zoom === 'fit'}
                  width={paneW}
                  height={paneH}
                  scroller={(el) => {
                    scrollers.current[i] = el;
                  }}
                  onScroll={onScroll(i)}
                />
              </figure>
            ))}
        </div>
        <footer className="pd-review__foot">
          {lines.length > 0 ? (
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
              <button
                type="button"
                className="pd-btn pd-btn--primary"
                disabled={!editable || decision === 'approved'}
                onClick={() => {
                  setAsking(false);
                  // an approval answers an earlier request for changes: its note goes
                  void setFeature(change.id, { status: 'approved', note: '' });
                }}
              >
                <Icon name="check" size={14} />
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
            <p className="pd-review__saves">
              <Icon name="git-commit" size={14} />
              {t.reviewSaves(plan.moves.length + plan.added.length, plan.tag)}
            </p>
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
