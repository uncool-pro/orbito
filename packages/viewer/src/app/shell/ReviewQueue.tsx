import { useId, useState } from 'react';

import { screenName } from '@uncool-pro/orbito-core';
import type { Change, ChangeScreen, Page } from '@uncool-pro/orbito-core';

import { useT } from '../../i18n';
import { useStatuses } from '../../status';
import { useViewer } from '../context';
import { Icon } from '../icons';
import { canvasHash, dsHash, go, reviewHash } from '../routes';
import { AiNotes } from './AiNotes';
import { notesText } from './notesText';

/** The change opened in the panel, per page, for this visit of the viewer. */
const opened = new Map<string, string | null>();

/** Takes the board to a screen of a change (its first one without `screen`); false when this board does not draw it. */
type Jump = (change: Change, screen?: string) => boolean;

/**
 * The right panel when no screen is selected: what on this page (or in this feature) waits for a person's eye. It keeps
 * nothing of its own: every line has a cause in the project (a change waiting for a decision, a problem of the project,
 * issues of the design system) and goes away with it. Which changes a page shows and where a screen of a change is seen
 * are answers of the changes module (`changes.on`, `changes.pageOf`). A change opens into its screens; a click takes
 * the board there, to Latest if it showed Approved.
 */
export const ReviewQueue = ({ page, flowKey, onJump }: { page: Page; flowKey?: string; onJump: Jump }) => {
  const { changes, problems, ds, project } = useViewer();
  const t = useT();
  const headingId = useId();
  // the change opened stays open while a screen of it is looked at (the panel shows the screen, then comes back)
  const [open, setOpenState] = useState<string | null>(() => opened.get(page.key) ?? null);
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

  if (change) return <ChangeDetail change={change} page={page} onBack={() => setOpen(null)} onJump={onJump} />;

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

/** One change, opened: its state, Review, and its screens, each taking the board there or to the page it is on. */
const ChangeDetail = ({
  change,
  page,
  onBack,
  onJump,
}: {
  change: Change;
  page: Page;
  onBack: () => void;
  onJump: Jump;
}) => {
  const { changes, project, screens } = useViewer();
  const statuses = useStatuses();
  const t = useT();
  const headingId = useId();
  const decision = changes.decisionOf(statuses, change);
  const shown = change.screens.filter((s) => !s.missing);
  const nameOf = (s: ChangeScreen) => {
    const screen = screens.get(s.replaces ?? s.id) ?? screens.get(s.id);

    return screen ? screenName(screen) : s.id;
  };
  // on this board when it draws the screen, else the board of the page that shows it
  const jump = (screen?: string) => {
    if (onJump(change, screen)) return;
    const key = changes.pageOf(change, screen ?? shown[0]?.id ?? '', page.key);

    if (key) go(canvasHash('board', key));
  };

  return (
    <section className="pd-insp pd-queue" aria-labelledby={headingId}>
      <button type="button" className="pd-queue__back" onClick={onBack}>
        <Icon name="arrow-left" size={14} />
        {t.queueAll}
      </button>
      <h4 id={headingId} className="pd-queue__title">
        {change.name}
      </h4>
      <p className="pd-queue__meta">
        <span className={`pd-changes__state is-${decision}`}>{t.changeStates[decision]}</span>
        <span className="pd-muted">{t.changeScreens(change.screens.length)}</span>
      </p>
      <div className="pd-queue__actions">
        <a className="pd-btn pd-btn--primary pd-btn--sm" href={reviewHash(change.id)}>
          {t.changeReview}
        </a>
        {shown.length > 0 && (
          <button type="button" className="pd-btn pd-btn--sm" onClick={() => jump()}>
            {t.changeShow}
          </button>
        )}
      </div>
      <ul className="pd-queue__screens">
        {change.screens.map((s) => {
          const key = changes.pageOf(change, s.id, page.key);
          const other = key !== undefined && key !== page.key ? project.pages.find((p) => p.key === key) : undefined;

          return (
            <li key={s.id}>
              {s.missing ? (
                <span className="pd-queue__screen is-missing">
                  {nameOf(s)} <small>{t.queueMissing}</small>
                </span>
              ) : other ? (
                <a className="pd-queue__screen" href={canvasHash('board', other.key)}>
                  {nameOf(s)} <small>{other.name}</small>
                </a>
              ) : (
                <button type="button" className="pd-queue__screen" onClick={() => jump(s.id)}>
                  {nameOf(s)} <small>{s.replaces ? t.queueChanged : t.queueNew}</small>
                </button>
              )}
              <a className="pd-queue__compare" href={reviewHash(change.id, s.id)} title={t.compareTip}>
                {t.compare}
              </a>
            </li>
          );
        })}
      </ul>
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
