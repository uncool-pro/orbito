import { CHANGE_VIEWS } from '@uncool-pro/orbito-core';
import type { ChangeView } from '@uncool-pro/orbito-core';

import { useShell } from '../app/shell/state';
import { useT } from '../i18n';
import { useViewer } from '../app/context';

/**
 * Top of the board: the switch between Approved and Latest for the whole project, Latest with how many changes wait.
 * Nothing else floats over the board: the changes and what each holds are in the right panel (`ReviewQueue`). The
 * pointer on it never moves the board.
 */
export const ChangesBar = () => {
  const { changes } = useViewer();
  const { changeView, setChangeView } = useShell();
  const t = useT();
  const waiting = changes.list.length;

  // nothing is waiting: there is nothing to choose between, and the board stays as it was
  if (waiting === 0) return null;
  const label: Record<ChangeView, string> = { approved: t.viewApproved, latest: t.viewLatest };
  const hint: Record<ChangeView, string> = { approved: t.viewApprovedHint, latest: t.viewLatestHint };

  return (
    <div className="pd-changes" data-pd-ui>
      <div className="pd-changes__switch" role="radiogroup" aria-label={t.changesView}>
        {CHANGE_VIEWS.map((v) => (
          // biome-ignore lint/a11y/useSemanticElements: see the group above
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={changeView === v}
            className={changeView === v ? 'is-on' : ''}
            title={v === 'latest' ? `${hint[v]} · ${t.changesWaiting(waiting)}` : hint[v]}
            aria-label={v === 'latest' ? `${label[v]}, ${t.changesWaiting(waiting)}` : undefined}
            onClick={() => setChangeView(v)}
          >
            {label[v]}
            {v === 'latest' && (
              <span className="pd-changes__n" aria-hidden="true">
                {waiting}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
};
