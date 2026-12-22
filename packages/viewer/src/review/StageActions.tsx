import { REVIEW_STAGES, screenStatusId } from '@uncool-pro/orbito-core';
import type { Change, ChangeScreen } from '@uncool-pro/orbito-core';

import { useT } from '../i18n';
import { canEditStatuses, setFeature, useStatuses } from '../status';
import { useViewer } from '../app/context';
import { Icon } from '../app/icons';

/**
 * Where one screen of a change is in a review in stages, and the one step a person takes on it: the button says where
 * the screen goes ("Finish UX → UI"), and on the last stage it approves the screen. The step is saved in
 * `.orbito/status.json` (`change:<key>@<screen>`); the versions of the stages stay side by side in the project.
 */
export const StageActions = ({ change, screen, small }: { change: Change; screen: ChangeScreen; small?: boolean }) => {
  const { changes } = useViewer();
  const statuses = useStatuses();
  const t = useT();
  const progress = changes.progressOf(statuses, change, screen);
  const at = REVIEW_STAGES.indexOf(progress.stage);
  const next = REVIEW_STAGES[at + 1];
  const id = screenStatusId(change, screen);
  const editable = canEditStatuses() && !screen.missing;
  const size = small ? ' pd-btn--sm' : '';

  return (
    <span className="pd-stagestep">
      <StagePill change={change} screen={screen} />
      {progress.approved ? null : next ? (
        <button
          type="button"
          className={`pd-btn pd-btn--primary${size}`}
          disabled={!editable}
          onClick={() => void setFeature(id, { stage: next })}
        >
          {t.reviewFinishStage(t.stageLabels[progress.stage], t.stageLabels[next])}
        </button>
      ) : (
        <button
          type="button"
          className={`pd-btn pd-btn--primary${size}`}
          disabled={!editable}
          onClick={() => void setFeature(id, { status: 'approved' })}
        >
          <Icon name="check" size={14} />
          {t.reviewApproveScreen}
        </button>
      )}
    </span>
  );
};

/** The stage of one screen of a change as a small pill: UX, UI, or approved. */
export const StagePill = ({ change, screen }: { change: Change; screen: ChangeScreen }) => {
  const { changes } = useViewer();
  const statuses = useStatuses();
  const t = useT();
  const p = changes.progressOf(statuses, change, screen);
  const state = p.approved ? 'approved' : p.changes ? 'changes' : p.stage;

  return (
    <span className={`pd-stagepill is-${state}`} data-stage={state}>
      {p.approved ? t.reviewScreenApproved : t.stageLabels[p.stage]}
    </span>
  );
};
