import { STAGE_ROLE, STAGES, STATUSES } from '@uncool-pro/orbito-core';
import type { Stage, Status, StatusEntry } from '@uncool-pro/orbito-core';
import type { ReactNode } from 'react';

import { useT } from '../i18n';
import { useSettings } from '../settings';
import { canEditStatuses, setFeature } from '../status';
import { Icon } from './icons';
import { useSeat } from './shell/state';

/** Whether pills can be changed here: in dev (a build is read-only) and in a mode that changes them (Product; Dev only reads). */
const useEditable = () => {
  const seat = useSeat();

  return canEditStatuses() && seat.pills === 'edit';
};

/**
 * One pill: its dot and its text, and where it can be changed a chevron and a native dropdown laid over the whole pill
 * (invisible, so the pill looks the same on every surface and browser, yet opens in place, also on the zoomed board,
 * and works with the keyboard). Read-only it is the dot and the text, nothing that looks like it opens.
 */
const Pill = ({
  className,
  title,
  text,
  select,
}: {
  className: string;
  title: string;
  text: string;
  select: ReactNode | null;
}) =>
  select ? (
    // the dropdown covers the whole pill and carries its own name, so the pill needs no <label>
    <span className={className} data-pd-ui title={title}>
      <i />
      <span className="pd-status__text" aria-hidden="true">
        {text}
      </span>
      <Icon name="chevron-down" size={14} className="pd-status__caret" />
      {select}
    </span>
  ) : (
    <span className={`${className} pd-status--read`} data-pd-ui title={title}>
      <i />
      <span className="pd-status__text">{text}</span>
    </span>
  );

/**
 * What a feature carries, as coloured pills right where they are shown, writing `.orbito/status.json` in dev (read-only
 * in a build and in Dev mode). Each pill is there only when the team switched it on in Settings (work status, handover
 * stages). A feature with nothing set shows a quiet "No status" / "No stage", never a default.
 */
export const StatusChip = ({ id, entry }: { id: string; entry: StatusEntry }) => {
  const t = useT();
  const editable = useEditable();
  const label = entry.status ? t.statusLabels[entry.status] : t.noStatus;

  return (
    <Pill
      className={`pd-status pd-status--${entry.status ?? 'none'}`}
      title={entry.note ? `${label} — ${entry.note}` : label}
      text={label}
      select={
        editable ? (
          <select
            aria-label={t.status}
            value={entry.status ?? ''}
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
        ) : null
      }
    />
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
  const editable = useEditable();
  const label = useStageLabel();
  const yours = !!entry.stage && !!local.role && STAGE_ROLE[entry.stage] === local.role;
  const text = entry.stage ? label(entry.stage) : t.noStage;

  return (
    <Pill
      className={`pd-status pd-handover pd-handover--${entry.stage ? (yours ? 'yours' : 'set') : 'none'}`}
      title={entry.stage ? `${t.stage}: ${text}. ${t.stageHint}` : t.noStage}
      text={text}
      select={
        editable ? (
          <select
            aria-label={t.stage}
            value={entry.stage ?? ''}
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
        ) : null
      }
    />
  );
};

/** The pills the team turned on for a feature: its work status and its handover stage, in every mode. Nothing when both are off. */
export const FeaturePills = ({ id, entry }: { id: string; entry: StatusEntry }) => {
  const { team } = useSettings();

  return (
    <>
      {team.workStatus && <StatusChip id={id} entry={entry} />}
      {team.handoverStages && <StagePill id={id} entry={entry} />}
    </>
  );
};

/** Whether the pills of this mode can be changed (the hint under them says how stages work only where they can). */
export const usePillsEditable = useEditable;
