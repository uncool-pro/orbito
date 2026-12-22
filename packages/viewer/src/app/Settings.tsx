import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import { PERSONAL_FOLDER, ROLES, TEAM_SETTINGS_PATH } from '@uncool-pro/orbito-core';
import type { Role } from '@uncool-pro/orbito-core';

import { isTextField } from '../dom';
import { useT } from '../i18n';
import { ORBIT_ID, isTopLevel } from '../satellites/model';
import { canEditSettings, saveLocal, saveTeam, useSettings } from '../settings';
import { useViewer } from './context';
import { hintsOn } from './hintGeometry';
import { Icon } from './icons';
import { ModelsRow } from './ModelPower';
import { go, lastCanvasHash, rememberSettings, SATELLITES_HASH } from './routes';

/**
 * Settings (`#/settings`, the last entry of the left panel): what is about the person and the project, not about a screen.
 * Three cards. "Only me" stays on this computer (`.orbito/local/`, never in git): the name and the role that sign
 * comments, and the model mode. "This project" is shared (`.orbito/settings.json`, in the repository): the switches that say what features
 * carry. "Satellites" says what is on the person's orbit and leads to them. Every change saves at once, and says so when
 * it cannot.
 */
const Card = ({
  title,
  note,
  icon,
  children,
}: {
  title: string;
  note: string;
  icon: 'monitor' | 'git-branch' | 'users';
  children: ReactNode;
}) => (
  <section className="pd-set__card">
    <h2>{title}</h2>
    <p className="pd-set__scope">
      <Icon name={icon} size={14} />
      {note}
    </p>
    {children}
  </section>
);

const Switch = ({
  id,
  label,
  note,
  on,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  note: string;
  on: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
}) => (
  <div className="pd-set__row">
    <div>
      <label htmlFor={id}>{label}</label>
      <p id={`${id}-note`}>{note}</p>
    </div>
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={on}
      aria-describedby={`${id}-note`}
      className={`pd-switch${on ? ' is-on' : ''}`}
      disabled={disabled}
      onClick={() => onChange(!on)}
    >
      <span className="pd-switch__knob" />
    </button>
  </div>
);

export const Settings = () => {
  const t = useT();
  const { local, team, gitName, ready } = useSettings();
  const { satellites } = useViewer();
  const editable = canEditSettings();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // the name saved in the person's file, or git's as the suggestion until they confirm or change it
  const shown = draft ?? local.name ?? gitName ?? '';
  const suggested = !local.name && !!gitName && draft === null;
  const run = (job: Promise<void>) => {
    setError(null);
    job.catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };

  // the last place: the satellites screen, opened from here, leads back; Esc leaves to the board
  useEffect(() => {
    rememberSettings();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isTextField(e.target)) go(lastCanvasHash());
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const saveName = () => {
    const name = shown.trim();

    if (draft === null || name === (local.name ?? '')) return setDraft(null);
    run(saveLocal({ name }).then(() => setDraft(null)));
  };
  const onOrbit = (satellites ?? []).filter((s) => isTopLevel(s) && s.on && s.id !== ORBIT_ID);
  const you = local.name || (gitName ?? '') || t.anonymous;
  const roleLabel = local.role ? t.roleLabels[local.role] : undefined;

  return (
    <div className="pd-set" data-pd-ui>
      <h1>{t.settings}</h1>
      {!editable && <p className="pd-set__readonly">{t.settingsReadOnly}</p>}
      <div className="pd-set__cols">
        <div className="pd-set__main">
          <Card title={t.settingsOnlyMe} note={t.settingsOnlyMeNote} icon="monitor">
            <div className="pd-set__field">
              <label htmlFor="pd-set-name">{t.settingsName}</label>
              <input
                id="pd-set-name"
                className="pd-input"
                value={shown}
                maxLength={80}
                disabled={!editable || !ready}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={saveName}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
              />
              <p>{suggested ? t.settingsNameNote : t.settingsNameSaved}</p>
            </div>
            <div className="pd-set__field">
              <span id="pd-set-role">{t.settingsRole}</span>
              <div className="pd-seg" role="radiogroup" aria-labelledby="pd-set-role">
                {ROLES.map((r: Role) => (
                  // biome-ignore lint/a11y/useSemanticElements: a segmented control; the buttons follow the ARIA radio group pattern
                  <button
                    key={r}
                    type="button"
                    role="radio"
                    aria-checked={local.role === r}
                    className={local.role === r ? 'is-on' : ''}
                    disabled={!editable || !ready}
                    onClick={() => run(saveLocal({ role: r }))}
                  >
                    {t.roleLabels[r]}
                  </button>
                ))}
              </div>
              <p>{t.settingsRoleNote}</p>
            </div>
            <Switch
              id="pd-set-hints"
              label={t.settingsHints}
              note={t.settingsHintsNote}
              on={hintsOn(local)}
              disabled={!editable || !ready}
              onChange={(on) => run(saveLocal({ prototypeHints: on }))}
            />
            <ModelsRow />
            <p className="pd-set__file">
              {t.settingsFile} <code>{PERSONAL_FOLDER}/</code>
            </p>
          </Card>

          <Card title={t.settingsProject} note={t.settingsProjectNote} icon="git-branch">
            <Switch
              id="pd-set-workstatus"
              label={t.settingsWorkStatus}
              note={t.settingsWorkStatusNote}
              on={team.workStatus}
              disabled={!editable}
              onChange={(on) => run(saveTeam({ workStatus: on }))}
            />
            <Switch
              id="pd-set-stages"
              label={t.settingsStages}
              note={t.settingsStagesNote}
              on={team.handoverStages}
              disabled={!editable}
              onChange={(on) => run(saveTeam({ handoverStages: on }))}
            />
            <Switch
              id="pd-set-review-stages"
              label={t.settingsReviewStages}
              note={t.settingsReviewStagesNote}
              on={team.reviewStages}
              disabled={!editable}
              onChange={(on) => run(saveTeam({ reviewStages: on }))}
            />
            <p className="pd-set__file">{t.settingsMore}</p>
            <p className="pd-set__file">
              {t.settingsFile} <code>{TEAM_SETTINGS_PATH}</code>
            </p>
          </Card>

          <Card title={t.settingsSatellites} note={t.settingsSatellitesNote} icon="users">
            <div className="pd-set__row">
              <p className="pd-set__orbit">
                {onOrbit.length
                  ? t.settingsOrbitLine(onOrbit.length, onOrbit.map((s) => s.title).join(', '))
                  : t.noSatellites}
              </p>
              <a className="pd-set__link" href={SATELLITES_HASH}>
                {t.openSatellites}
                <Icon name="arrow-right" size={14} />
              </a>
            </div>
          </Card>
          {error && (
            <p className="pd-set__error" role="alert">
              {t.settingsSaveFailed}: {error}
            </p>
          )}
        </div>

        <aside className="pd-set__side" aria-label={t.settingsPreview}>
          <h3>{t.settingsPreview}</h3>
          <div className="pd-comment pd-comment--open pd-set__sample">
            <div className="pd-comment__top">
              <span className="pd-avatar" aria-hidden="true">
                {you.trim().charAt(0).toUpperCase() || '?'}
              </span>
              <b className="pd-comment__author">{t.signedWithRole(you, roleLabel)}</b>
            </div>
            <p className="pd-comment__text">{t.settingsSampleComment}</p>
          </div>
        </aside>
      </div>
    </div>
  );
};
