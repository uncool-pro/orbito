import { STAGE_ROLE, STAGES, STATUSES } from '@uncool-pro/orbito-core';
import type { Stage, Status, StatusEntry } from '@uncool-pro/orbito-core';

import { useT } from '../i18n';
import { useSettings } from '../settings';
import { canEditStatuses, setFeature } from '../status';
import { useSeat } from './shell/state';

/**
 * What a feature carries, as coloured pills that are native dropdowns, right where they are shown: they open in place on
 * every surface (also on the zoomed board), work with the keyboard, and write `.orbito/status.json` in dev (read-only in
 * a build). Each pill is there only when the team switched it on in Settings (work status, handover stages); the stage
 * is a Product mode thing. A feature with nothing set shows a quiet "No status" / "No stage", never a default.
 */
export const StatusChip = ({ id, entry }: { id: string; entry: StatusEntry }) => {
  const t = useT();
  const editable = canEditStatuses();
  const label = entry.status ? t.statusLabels[entry.status] : t.noStatus;

  return (
    <label
      className={`pd-status pd-status--${entry.status ?? 'none'}`}
      data-pd-ui
      title={entry.note ? `${label} — ${entry.note}` : label}
    >
      <i />
      <select
        aria-label={t.status}
        value={entry.status ?? ''}
        disabled={!editable}
        onChange={(e) => e.target.value && void setFeature(id, { status: e.target.value as Status })}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {!entry.status && (
          <option value="" disabled>
            {t.noStatus}
          </option>
        )}
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {t.statusLabels[s]}
          </option>
        ))}
      </select>
    </label>
  );
};

/** A stage with the role it belongs to ("Requirements · PM"), or "UX · yours" when it is the stage of this person's role. */
export const useStageLabel = () => {
  const t = useT();
  const { local } = useSettings();

  return (stage: Stage) =>
    `${t.stageLabels[stage]} · ${local.role && STAGE_ROLE[stage] === local.role ? t.yours : t.roleLabels[STAGE_ROLE[stage]]}`;
};

export const StagePill = ({ id, entry }: { id: string; entry: StatusEntry }) => {
  const t = useT();
  const { local } = useSettings();
  const editable = canEditStatuses();
  const label = useStageLabel();
  const yours = !!entry.stage && !!local.role && STAGE_ROLE[entry.stage] === local.role;

  return (
    <label
      className={`pd-status pd-handover pd-handover--${entry.stage ? (yours ? 'yours' : 'set') : 'none'}`}
      data-pd-ui
      title={entry.stage ? `${t.stage}: ${label(entry.stage)}. ${t.stageHint}` : t.noStage}
    >
      <i />
      <select
        aria-label={t.stage}
        value={entry.stage ?? ''}
        disabled={!editable}
        onChange={(e) => void setFeature(id, { stage: (e.target.value || null) as Stage | null })}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <option value="">{t.noStage}</option>
        {STAGES.map((s) => (
          <option key={s} value={s}>
            {label(s)}
          </option>
        ))}
      </select>
    </label>
  );
};

/** The pills the team turned on for a feature: its work status, and (in Product mode) its handover stage. Nothing when both are off. */
export const FeaturePills = ({ id, entry }: { id: string; entry: StatusEntry }) => {
  const { team } = useSettings();
  const { stages } = useSeat();

  return (
    <>
      {team.workStatus && <StatusChip id={id} entry={entry} />}
      {team.handoverStages && stages && <StagePill id={id} entry={entry} />}
    </>
  );
};
