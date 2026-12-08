import { useMemo } from 'react';

import { CHANGE_VIEWS, openChanges, statusOf } from '@uncool-pro/orbito-core';
import type { Change, ChangeView, Page, StatusFile } from '@uncool-pro/orbito-core';

import { reviewHash } from '../app/routes';
import { useShell } from '../app/shell/state';
import { Icon } from '../app/icons';
import { useT } from '../i18n';
import { useStatuses } from '../status';
import { useViewer } from '../app/context';

/** Where a change is in the people's decision: nothing yet is "in review"; the status file holds the rest. */
export const decisionOf = (statuses: StatusFile, change: Pick<Change, 'id'>): 'review' | 'approved' | 'changes' => {
  const entry = statusOf(statuses, change.id);

  return entry.status === 'approved' || entry.status === 'changes' ? entry.status : 'review';
};

/**
 * Top of the board: the switch between Approved and Latest for the whole project, how many changes wait, and (in
 * Latest) the changes of this page, each with a way into its review. Floats over the board; the pointer on it never
 * moves the board.
 */
export const ChangesBar = ({ page, onJump }: { page: Page; onJump?: (change: Change) => void }) => {
  const { project } = useViewer();
  const { changeView, setChangeView } = useShell();
  const statuses = useStatuses();
  const t = useT();
  const waiting = useMemo(() => openChanges(project.pages), [project.pages]);

  // nothing is waiting: there is nothing to choose between, and the board stays as it was
  if (waiting.length === 0) return null;
  const here = waiting.filter((c) => c.declared.some((d) => d.page === page.key));
  const label: Record<ChangeView, string> = { approved: t.viewApproved, latest: t.viewLatest };
  const hint: Record<ChangeView, string> = { approved: t.viewApprovedHint, latest: t.viewLatestHint };

  return (
    <div className="pd-changes" data-pd-ui>
      <div className="pd-changes__top">
        <div className="pd-changes__switch" role="radiogroup" aria-label={t.changesView}>
          {CHANGE_VIEWS.map((v) => (
            // biome-ignore lint/a11y/useSemanticElements: see the group above
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={changeView === v}
              className={changeView === v ? 'is-on' : ''}
              title={hint[v]}
              onClick={() => setChangeView(v)}
            >
              {label[v]}
            </button>
          ))}
        </div>
        <span className="pd-changes__count">
          <i className="pd-dot pd-status--wip" /> {t.changesWaiting(waiting.length)}
        </span>
        {changeView === 'approved' && <span className="pd-changes__note">{t.approvedNote}</span>}
      </div>
      {changeView === 'latest' && (
        <ul className="pd-changes__list">
          {here.map((c) => {
            const decision = decisionOf(statuses, c);

            return (
              <li key={c.id} data-change={c.id}>
                <button type="button" className="pd-changes__jump" title={t.changeShow} onClick={() => onJump?.(c)}>
                  <Icon name="git-branch" size={14} />
                  <b>{c.name}</b>
                  <span className="pd-muted">{t.changeScreens(c.screens.length)}</span>
                </button>
                <span className={`pd-changes__state is-${decision}`}>{t.changeStates[decision]}</span>
                <a className="pd-btn pd-btn--sm" href={reviewHash(c.id)}>
                  {t.changeReview}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
