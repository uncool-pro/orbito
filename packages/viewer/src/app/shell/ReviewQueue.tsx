import { useId, useState } from 'react';

import { REVIEW_STAGES, screenName, screenStatusId } from '@uncool-pro/orbito-core';
import type { Change, ChangeScreen, Page } from '@uncool-pro/orbito-core';

import { useT } from '../../i18n';
import { StagePill } from '../../review/StageActions';
import { useSettings } from '../../settings';
import { canEditStatuses, setFeature, useStatuses } from '../../status';
import { useViewer } from '../context';
import { Icon } from '../icons';
import { dsHash, reviewHash } from '../routes';
import { AiNotes } from './AiNotes';
import { notesText } from './notesText';
import { ReviewNav } from './ReviewBar';
import { getReview, goToReview, useReviewSession } from './reviewSession';

/** The change opened in the panel, per page, for this visit of the viewer. */
const opened = new Map<string, string | null>();

/**
 * The right panel when no screen is selected: what on this page (or in this feature) waits for a person's eye. It keeps
 * nothing of its own: every line has a cause in the project (a change waiting for a decision, a problem of the project,
 * issues of the design system) and goes away with it. Which changes a page shows and where a screen of a change is seen
 * are answers of the changes module (`changes.on`, `changes.pageOf`). A change opens into its screens; a click starts
 * a review session there (`reviewSession.ts`): the board goes to the screen, to Latest if it showed Approved.
 */
export const ReviewQueue = ({ page, flowKey }: { page: Page; flowKey?: string }) => {
  const { changes, problems, ds, project } = useViewer();
  const t = useT();
  const headingId = useId();
  // the change opened stays open while a screen of it is looked at (the panel shows the screen, then comes back)
  // with a review session going on, its change (unless the person went back to the list on this page)
  const [open, setOpenState] = useState<string | null>(() =>
    opened.has(page.key) ? (opened.get(page.key) ?? null) : (getReview()?.change ?? null),
  );
  const setOpen = (id: string | null) => {
    opened.set(page.key, id);
    setOpenState(id);
  };
  const here = changes.on(page.key, flowKey);
  const onPage = flowKey ? changes.on(page.key) : here;
  const otherFeatures = onPage.filter((c) => !here.includes(c));
  const otherPages = changes.list.filter((c) => !onPage.includes(c));
  const change = open ? changes.find(open) : undefined;
  const dsIssues = ds.report.counts.error + ds.report.counts.warning;
  // errors first, in the panel and in the copy alike: they break something on the board
  const sorted = [...problems].sort((a, b) => (a.level === 'error' ? 0 : 1) - (b.level === 'error' ? 0 : 1));
  const problemLines = sorted.map(
    (p) => `${p.level === 'error' ? 'Error: ' : ''}${p.file ? `${p.file}: ` : ''}${p.message}`,
  );

  if (change) return <ChangeDetail change={change} page={page} onBack={() => setOpen(null)} />;

  return (
    <section className="pd-insp pd-queue" aria-labelledby={headingId}>
      <h4 id={headingId}>
        {flowKey ? t.queueHeadingFeature : t.queueHeading}
        {here.length > 0 && <b className="pd-changes__n">{here.length}</b>}
      </h4>
      {here.length > 0 ? <ChangeList list={here} onOpen={setOpen} /> : <p className="pd-muted">{t.queueEmpty}</p>}
      {otherFeatures.length > 0 && (
        <>
          <h5 className="pd-queue__sub">{t.queueOtherFeatures}</h5>
          <ChangeList list={otherFeatures} onOpen={setOpen} />
        </>
      )}
      {otherPages.length > 0 && (
        <>
          <h5 className="pd-queue__sub">{t.queueElsewhere}</h5>
          <ChangeList list={otherPages} onOpen={setOpen} />
        </>
      )}
      {dsIssues > 0 && (
        <a className="pd-queue__ds" href={dsHash('health')}>
          {t.queueDs(dsIssues)}
        </a>
      )}
      {/* the project's problems are the AI's work (a flow naming a screen that is gone, a file that does not load): one
          folded line at the bottom, never a list over the changes a person reviews */}
      <AiNotes
        key={page.key}
        count={problems.length}
        broken={problems.some((p) => p.level === 'error')}
        text={() =>
          notesText(t.aiNotesTitle(project.config.title), [{ heading: t.queueProblems, lines: problemLines }])
        }
      >
        <ul className="pd-queue__list">
          {sorted.map((p, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: problems have no key of their own and keep their order
            <li key={i} className={`pd-queue__problem is-${p.level}`}>
              <i className="pd-dot" />
              <span>
                {p.file && <b>{p.file} </b>}
                {p.message}
              </span>
            </li>
          ))}
        </ul>
      </AiNotes>
    </section>
  );
};

/**
 * One change, opened: its state, Review, and its screens as a numbered list. A click on one starts the review session
 * there (or moves it): the board goes to the screen, on this page or another one, the item stays lit, and the top of the
 * panel steps on (Next, Previous) until the session is closed. In a review in stages each screen says its stage, and the
 * whole change can be moved on at once, after a question.
 */
const ChangeDetail = ({ change, page, onBack }: { change: Change; page: Page; onBack: () => void }) => {
  const { changes, project, screens } = useViewer();
  const statuses = useStatuses();
  const { team } = useSettings();
  const session = useReviewSession();
  const t = useT();
  const headingId = useId();
  const decision = changes.decisionOf(statuses, change);
  const nameOf = (s: ChangeScreen) => {
    const screen = screens.get(s.replaces ?? s.id) ?? screens.get(s.id);

    return screen ? screenName(screen) : s.id;
  };
  const stagesOn = team.reviewStages;
  // what "move all" moves: the screens at the first stage nobody approved yet
  const first = REVIEW_STAGES[0];
  const second = REVIEW_STAGES[1];
  const movable = stagesOn
    ? change.screens.filter((s) => {
        const p = changes.progressOf(statuses, change, s);

        return !s.missing && !p.approved && p.stage === first;
      })
    : [];
  const inSession = session?.change === change.id;
  const shown = change.screens.filter((s) => !s.missing);
  const approvedCount = stagesOn ? shown.filter((s) => changes.progressOf(statuses, change, s).approved).length : 0;
  const moveAll = () => {
    if (!second || !window.confirm(t.reviewMoveAllConfirm(movable.length, t.stageLabels[first], t.stageLabels[second])))
      return;
    movable.forEach((s) => void setFeature(screenStatusId(change, s), { stage: second }));
  };

  return (
    <section className="pd-insp pd-queue" aria-labelledby={headingId}>
      <button type="button" className="pd-queue__back" onClick={onBack}>
        <Icon name="arrow-left" size={14} />
        {t.queueAll}
      </button>
      {inSession ? (
        <div className="pd-queue__nav">
          <ReviewNav change={change} heading={headingId} />
        </div>
      ) : (
        <h4 id={headingId} className="pd-queue__title">
          {change.name}
        </h4>
      )}
      <p className="pd-queue__meta">
        <span className={`pd-changes__state is-${decision}`}>{t.changeStates[decision]}</span>
        <span className="pd-muted">
          {stagesOn ? t.reviewScreensApproved(approvedCount, shown.length) : t.changeScreens(change.screens.length)}
        </span>
      </p>
      <div className="pd-queue__actions">
        <a
          className="pd-btn pd-btn--primary pd-btn--sm"
          href={reviewHash(change.id, inSession ? session.screen : undefined)}
        >
          {t.compare}
        </a>
        {movable.length > 0 && second && canEditStatuses() && (
          <button type="button" className="pd-btn pd-btn--sm" onClick={moveAll}>
            {t.reviewMoveAll(t.stageLabels[second])}
          </button>
        )}
      </div>
      <ol className="pd-queue__screens">
        {change.screens.map((s, i) => {
          const key = changes.pageOf(change, s.id, page.key);
          const other = key !== undefined && key !== page.key ? project.pages.find((p) => p.key === key) : undefined;
          const current =
            session?.change === change.id &&
            (session.screen === s.id || !!s.earlier?.some((e) => e.id === session.screen));

          return (
            <li key={s.id} className={current ? 'is-current' : undefined}>
              {s.missing ? (
                <span className="pd-queue__screen is-missing">
                  <i className="pd-queue__n">{i + 1}</i>
                  <span className="pd-queue__label">
                    {nameOf(s)} <small>{t.queueMissing}</small>
                  </span>
                </span>
              ) : (
                <button
                  type="button"
                  className="pd-queue__screen"
                  aria-current={current ? 'step' : undefined}
                  onClick={() => goToReview(change.id, s.id)}
                >
                  <i className="pd-queue__n">{i + 1}</i>
                  <span className="pd-queue__label">
                    {nameOf(s)} <small>{other ? other.name : s.replaces ? t.queueChanged : t.queueNew}</small>
                  </span>
                  {stagesOn && <StagePill change={change} screen={s} />}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
};

/** Changes, one line each: a click opens one into its screens. */
const ChangeList = ({ list, onOpen }: { list: Change[]; onOpen: (id: string) => void }) => {
  const { changes } = useViewer();
  const statuses = useStatuses();
  const t = useT();

  return (
    <ul className="pd-queue__list">
      {list.map((c) => {
        const decision = changes.decisionOf(statuses, c);

        return (
          <li key={c.id} data-change={c.id}>
            <button type="button" className="pd-queue__change" onClick={() => onOpen(c.id)}>
              <Icon name="git-branch" size={14} />
              <span className="pd-queue__name">
                <b>{c.name}</b>
                <small>{t.changeScreens(c.screens.length)}</small>
              </span>
              <span className={`pd-changes__state is-${decision}`}>{t.changeStates[decision]}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
};
