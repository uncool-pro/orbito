import { useState } from 'react';
import type { KeyboardEvent } from 'react';

import type { ModelMode } from '@uncool-pro/orbito-core';

import { useT } from '../i18n';
import { Icon } from './icons';
import { useModelMode } from './modelMode';
import type { ModelControl } from './modelMode';
import { SATELLITES_HASH } from './routes';

/**
 * The model mode, as a choice between its two modes: Optimal and High, side by side, the one in use filled. Optimal is as
 * calm as the rest of the interface; High is warm, with a soft glow that breathes behind it. The choice is this person's,
 * on this computer (`modelMode.ts`). Three places show it, all from here: the foot of the left panel, the card on the
 * Satellites page and a row in Settings. What moves is the opacity of one small element (styles/models.css), only while
 * High is chosen, and it never reaches the board's screens.
 */

const MODES: ModelMode[] = ['optimal', 'high'];

export const ModeChoice = ({
  control,
  size = 'sm',
  describedBy,
}: {
  control: ModelControl;
  size?: 'sm' | 'lg';
  describedBy?: string;
}) => {
  const t = useT();
  const { mode, locked, choose } = control;
  // arrows move the choice, as in any group of radio buttons; the focus follows it
  const onKey = (e: KeyboardEvent<HTMLSpanElement>) => {
    const next = { ArrowLeft: 'optimal', ArrowUp: 'optimal', ArrowRight: 'high', ArrowDown: 'high' }[e.key] as
      | ModelMode
      | undefined;

    if (!next) return;
    e.preventDefault();
    if (next !== mode) choose(next);
    e.currentTarget.querySelector<HTMLElement>(`[data-mode="${next}"]`)?.focus();
  };

  return (
    <span
      role="radiogroup"
      aria-label={t.modelsName}
      aria-describedby={describedBy}
      aria-disabled={locked ? true : undefined}
      className={`pd-mode pd-mode--${size}${mode === 'high' ? ' is-high' : ''}${locked ? ' is-locked' : ''}`}
      onKeyDown={onKey}
    >
      {MODES.map((m) => (
        // biome-ignore lint/a11y/useSemanticElements: a segmented control; the buttons follow the ARIA radio group pattern
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={m === mode}
          tabIndex={m === mode ? 0 : -1}
          data-mode={m}
          className={`pd-mode__opt is-${m}${m === mode ? ' is-on' : ''}`}
          onClick={() => m !== mode && choose(m)}
        >
          {m === 'high' && <span className="pd-mode__glow" aria-hidden="true" />}
          <span className="pd-mode__name">{t.modelModes[m]}</span>
        </button>
      ))}
    </span>
  );
};

/** Where the choice lives, or why it cannot be made here: the one line under the switch (the tooltip, the card). */
const useScope = (control: ModelControl): string => {
  const t = useT();

  if (control.locked === 'env') return t.modelsLockedEnv;
  if (control.locked === 'readonly') return t.modelsLockedReadOnly;

  return t.modelsChoice(control.mode === control.teamDefault, t.modelModes[control.teamDefault]);
};

/** Why the switch cannot move (`lock`, where nothing else says it) and why the last press was refused. */
const Notes = ({ control, lock = true }: { control: ModelControl; lock?: boolean }) => {
  const t = useT();

  return (
    <>
      {lock && control.locked === 'env' && <span className="pd-mode__note">{t.modelsLockedEnv}</span>}
      {lock && control.locked === 'readonly' && <span className="pd-mode__note">{t.modelsLockedReadOnly}</span>}
      {control.error && (
        <span className="pd-mode__error" role="alert">
          {t.settingsSaveFailed}: {control.error}
        </span>
      )}
    </>
  );
};

/** The tooltip of the capsule: which mode, what it means, where the choice lives and what a press does. */
const Tip = ({ control, id }: { control: ModelControl; id: string }) => {
  const t = useT();
  const { mode, locked } = control;
  const copy = t.modelCopy[mode];
  const scope = useScope(control);

  return (
    <span id={id} role="tooltip" className="pd-powertip">
      <span className="pd-powertip__head">
        <span>{t.modelsName}</span>
        <b className={mode === 'high' ? 'is-high' : undefined}>{t.modelModes[mode]}</b>
      </span>
      <strong>{copy.lead}</strong>
      <span className="pd-powertip__detail">{copy.detail}</span>
      <span className="pd-powertip__scope">
        <Icon name="monitor" size={14} />
        <span>{scope}</span>
      </span>
      {!locked && (
        <span className="pd-powertip__press">{t.modelsPress(t.modelModes[mode === 'high' ? 'optimal' : 'high'])}</span>
      )}
      <Notes control={control} lock={false} />
    </span>
  );
};

/**
 * The one entry for satellites and models, at the foot of the left panel next to Settings: the page's name, a link to it,
 * and in the same row the power switch. The tooltip opens above it on hover or keyboard focus of the whole capsule.
 */
export const ModelCapsule = ({ showSwitch }: { showSwitch: boolean }) => {
  const t = useT();
  const control = useModelMode();
  const high = control.mode === 'high';

  return (
    // a refused press keeps the tooltip open with the reason (`has-error`), so the person who clicked and moved on still sees it
    <div className={`pd-powercap${high ? ' is-high' : ''}${showSwitch && control.error ? ' has-error' : ''}`}>
      <span className="pd-powercap__pill">
        <a className="pd-powercap__link" href={SATELLITES_HASH}>
          <Icon name="orbit" size={16} />
          {t.satellites}
        </a>
        {showSwitch && <ModeChoice control={control} describedBy="pd-models-tip" />}
      </span>
      {showSwitch && <Tip control={control} id="pd-models-tip" />}
    </div>
  );
};

/** One mode of the card: its name and the short line on it; press it to choose it. */
const ModeCell = ({ control, mode }: { control: ModelControl; mode: ModelMode }) => {
  const t = useT();
  const on = control.mode === mode;

  return (
    // biome-ignore lint/a11y/useSemanticElements: one half of the card's two-mode choice, the ARIA radio group pattern
    <button
      type="button"
      className={`pd-models-card__mode is-${mode}${on ? ' is-on' : ''}`}
      role="radio"
      aria-checked={on}
      aria-disabled={control.locked ? true : undefined}
      onClick={() => control.choose(mode)}
    >
      <span className="pd-models-card__name">
        {t.modelModes[mode]}
        {on && <Icon name="check" size={14} />}
      </span>
      <span className="pd-models-card__lead">{t.modelCopy[mode].lead}</span>
    </button>
  );
};

/**
 * The card at the head of the Satellites page, kept to one short row: the two modes either side of the switch, and under
 * them where the choice lives. What each mode does in detail is one press away, so the list of satellites stays in view.
 */
export const ModelsCard = () => {
  const t = useT();
  const control = useModelMode();
  const [open, setOpen] = useState(false);
  const { mode } = control;
  const scope = useScope(control);

  return (
    <section className={`pd-models-card${mode === 'high' ? ' is-high' : ''}`} aria-labelledby="pd-models-title">
      <div className="pd-models-card__top">
        <h2 id="pd-models-title">{t.modelsName}</h2>
        <div className="pd-models-card__modes" role="radiogroup" aria-labelledby="pd-models-title">
          <ModeCell control={control} mode="optimal" />
          <ModeCell control={control} mode="high" />
        </div>
      </div>
      <div className="pd-models-card__foot">
        <p>
          <Icon name="monitor" size={14} />
          {scope}
        </p>
        <button
          type="button"
          className="pd-models-card__more"
          aria-expanded={open}
          aria-controls="pd-models-more"
          onClick={() => setOpen(!open)}
        >
          {t.modelsDetails}
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={14} />
        </button>
      </div>
      {open && (
        <dl id="pd-models-more" className="pd-models-card__details">
          <p>{t.modelsCardLead}</p>
          {MODES.map((m) => (
            <div key={m}>
              <dt>{t.modelModes[m]}</dt>
              <dd>{t.modelCopy[m].detail}</dd>
            </div>
          ))}
        </dl>
      )}
      <Notes control={control} lock={false} />
    </section>
  );
};

/** The row in Settings, Only me. */
export const ModelsRow = () => {
  const t = useT();
  const control = useModelMode();

  return (
    <div className="pd-set__row pd-set__row--models">
      <div>
        <span id="pd-set-models" className="pd-set__label">
          {t.modelsName}
        </span>
        <p>{t.modelsRowNote}</p>
        <Notes control={control} />
      </div>
      <ModeChoice control={control} describedBy="pd-set-models" />
    </div>
  );
};
