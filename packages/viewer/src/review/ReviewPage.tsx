import { useEffect, useMemo, useState } from 'react';
import type { ComponentType } from 'react';

import { approvalTag, findChange, screenName, screenHistory } from '@uncool-pro/orbito-core';
import type { ChangeScreen, Screen, Viewport } from '@uncool-pro/orbito-core';

import { decisionOf } from '../board/ChangesBar';
import { LiveScreen } from '../board/BoardCard';
import { parseFindings } from '../board/findings';
import { isTextField } from '../dom';
import { useT } from '../i18n';
import { canEditStatuses, setFeature, useStatuses } from '../status';
import { useViewer } from '../app/context';
import { Icon } from '../app/icons';
import { go, lastCanvasHash } from '../app/routes';

const FRAME_W = 300;
const FRAME_H = 460;

/** The finding titles of the change's report, read in dev (a build has no report to read); empty without one. */
const useFindingTitles = (report?: string) => {
  const [titles, setTitles] = useState<Record<number, string>>({});

  useEffect(() => {
    if (!report || !import.meta.env.DEV) return;
    let live = true;

    fetch(`/__orbito/file?path=${encodeURIComponent(report)}`)
      .then((r) => (r.ok ? r.text() : ''))
      .then((md) => live && setTitles(parseFindings(md)))
      .catch(() => undefined);

    return () => {
      live = false;
    };
  }, [report]);

  return titles;
};

/** A screen as it is, untouched, at a size that fits the side: the same renderer as the details panel. */
const Side = ({ screen, viewport }: { screen: Screen<ComponentType>; viewport: Viewport }) => {
  const scale = Math.min(FRAME_W / viewport.width, FRAME_H / viewport.height);
  const frame = { x: 0, y: 0, w: Math.round(viewport.width * scale), h: Math.round(viewport.height * scale), scale };

  return (
    <div className="pd-review__frame" style={{ width: frame.w, height: frame.h }}>
      <LiveScreen screen={screen} viewport={viewport} card={{ frame }} />
    </div>
  );
};

/**
 * The review of one change: its screens one tab each, the approved screen (what developers see) next to the latest one
 * (after the change), what changed, and the decision. Side by side only, there is nothing to flip. The screens are
 * rendered untouched; the decision goes to `.orbito/status.json` like every status of the board.
 */
export const ReviewPage = ({ changeId }: { changeId: string }) => {
  const { project, screens } = useViewer();
  const t = useT();
  const statuses = useStatuses();
  const change = useMemo(() => findChange(project.pages, changeId), [project.pages, changeId]);
  const [tab, setTab] = useState(0);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const titles = useFindingTitles(change?.report);
  const back = lastCanvasHash();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isTextField(e.target)) go(back);
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [back]);

  if (!change)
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

  const current: ChangeScreen = change.screens[Math.min(tab, change.screens.length - 1)]!;
  const decision = decisionOf(statuses, change);
  const editable = canEditStatuses();
  const vp = (s: Screen<ComponentType>) => project.viewports[s.viewport ?? project.config.defaultViewport]!;
  const latest = screens.get(current.id);
  const approved = current.replaces ? screens.get(current.replaces) : undefined;
  const plan = screenHistory.onApproval(change);
  const lines = [
    ...(current.note ? [current.note] : []),
    ...current.findings.map((n) => titles[n]).filter((x): x is string => !!x),
  ];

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
        <nav className="pd-review__tabs" aria-label={t.changeScreens(change.screens.length)}>
          {change.screens.map((s, i) => (
            <button
              key={`${s.id}`}
              type="button"
              className={i === Math.min(tab, change.screens.length - 1) ? 'is-on' : ''}
              onClick={() => setTab(i)}
            >
              <b>{tabName(s, screens)}</b>
              <small>{codeOf(s, screens)}</small>
            </button>
          ))}
        </nav>
        <div className="pd-review__stage">
          <figure className="pd-review__side">
            <figcaption className="pd-review__cap">
              <b>{t.reviewApprovedSide}</b>
              <small>{t.reviewApprovedSub}</small>
            </figcaption>
            {approved ? (
              <Side screen={approved} viewport={vp(approved)} />
            ) : (
              <div
                className="pd-review__frame pd-review__frame--new"
                style={{ width: FRAME_W * 0.6, height: FRAME_H * 0.6 }}
              >
                <b>{t.reviewNewScreen}</b>
                <small>{t.reviewNewScreenSub}</small>
              </div>
            )}
          </figure>
          <Icon name="arrow-right" size={20} className="pd-review__arrow" />
          <figure className="pd-review__side is-latest">
            <figcaption className="pd-review__cap">
              <b>{t.reviewLatestSide}</b>
              <small>{t.reviewLatestSub}</small>
            </figcaption>
            {latest && <Side screen={latest} viewport={vp(latest)} />}
          </figure>
          {lines.length > 0 && (
            <section className="pd-review__what">
              <h4>{t.reviewWhatChanged}</h4>
              <ul>
                {lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <footer className="pd-review__foot">
          <p className="pd-muted">{decision === 'review' ? '' : t.reviewDecided}</p>
          <div className="pd-review__decide">
            <div className="pd-review__buttons">
              <button
                type="button"
                className="pd-btn pd-btn--primary"
                disabled={!editable || decision === 'approved'}
                onClick={() => {
                  setAsking(false);
                  void setFeature(change.id, { status: 'approved' });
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
              <Icon name="git-commit" size={13} />
              {t.reviewSaves(plan.moves.length + plan.added.length, approvalTag(change))}
            </p>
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
