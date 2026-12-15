import { useState } from 'react';

import type { ModelMode } from '@uncool-pro/orbito-core';

import { useT } from '../i18n';
import { Icon } from './icons';
import { useModelMode } from './modelMode';
import type { ModelControl } from './modelMode';
import { SATELLITES_HASH } from './routes';

/**
 * The model mode, as a power switch: off is Optimal (as calm as the rest of the interface), on is High, where the track
 * burns warm: a hot core, a glow that breathes behind it and a few sparks rising. The choice is this person's, on this
 * computer (`modelMode.ts`). Three places show it, all from here: the top bar's capsule, a card on the Satellites page
 * and a row in Settings. Everything that moves is opacity or transform on a small element (styles/models.css), it is
 * paused while the mode is Optimal, and it never reaches the board's screens.
 */

const MODES: ModelMode[] = ['optimal', 'high'];

/** Where each spark starts, in the order of the five `<i>` of the glow (styles/models.css gives each its own timing). */
const SPARKS = [0, 1, 2, 3, 4];

export const PowerSwitch = ({
  control,
  size = 'sm',
  labels = 'active',
  describedBy,
}: {
  control: ModelControl;
  size?: 'sm' | 'lg';
  /** `active`: the name of the mode in use after the switch; `both`: both names around it; `none`: the switch alone. */
  labels?: 'active' | 'both' | 'none';
  describedBy?: string;
}) => {
  const t = useT();
  const { mode, locked, toggle } = control;
  const high = mode === 'high';
  const name = (m: ModelMode) => t.modelModes[m];

  return (
    <button
      type="button"
      role="switch"
      aria-checked={high}
      aria-disabled={locked ? true : undefined}
      aria-label={`${t.modelsName}: ${name(mode)}`}
      aria-describedby={describedBy}
      className={`pd-power pd-power--${size}${high ? ' is-high' : ''}${locked ? ' is-locked' : ''}`}
      onClick={toggle}
    >
      {labels === 'both' && <span className={`pd-power__name${high ? '' : ' is-on'}`}>{name('optimal')}</span>}
      {labels === 'active' && (
        // the name first and the switch after it, at the end of the capsule as switches usually are; both names share one
        // cell, so the capsule never changes width when the mode changes
        <span className="pd-power__active">
          {MODES.map((m) => (
            <span key={m} className={m === mode ? 'is-on' : undefined}>
              {name(m)}
            </span>
          ))}
        </span>
      )}
      <span className="pd-power__body">
        <span className="pd-ember" aria-hidden="true">
          <span className="pd-ember__halo pd-ember__halo--wide" />
          <span className="pd-ember__halo pd-ember__halo--near" />
          {SPARKS.map((n) => (
            <i key={n} className="pd-ember__spark" />
          ))}
        </span>
        <span className="pd-power__track">
          <span className="pd-power__fill" />
          <span className="pd-power__core" />
        </span>
        <span className="pd-power__knob">
          <Icon name="power" size={size === 'lg' ? 16 : 12} />
        </span>
      </span>
      {labels === 'both' && <span className={`pd-power__name${high ? ' is-on' : ''}`}>{name('high')}</span>}
    </button>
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
      {lock && control.locked === 'env' && <span className="pd-power__note">{t.modelsLockedEnv}</span>}
      {lock && control.locked === 'readonly' && <span className="pd-power__note">{t.modelsLockedReadOnly}</span>}
      {control.error && (
        <span className="pd-power__error" role="alert">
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
 * The top bar's one entry for satellites and models: the page's name, a link to it, and in the same capsule the power
 * switch. The tooltip opens on hover or keyboard focus of the whole capsule.
 */
export const ModelCapsule = ({ showSwitch }: { showSwitch: boolean }) => {
  const t = useT();
  const control = useModelMode();
  const high = control.mode === 'high';

  return (
    // a refused press keeps the tooltip open with the reason (`has-error`), so the person who clicked and moved on still sees it
    <div className={`pd-powercap${high ? ' is-high' : ''}${showSwitch && control.error ? ' has-error' : ''}`}>
      <span className="pd-powercap__pill">
        <a className="pd-topnav" href={SATELLITES_HASH}>
          {t.satellites}
        </a>
        {showSwitch && (
          <>
            <span className="pd-powercap__sep" aria-hidden="true" />
            <PowerSwitch control={control} describedBy="pd-models-tip" />
          </>
        )}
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
    <button
      type="button"
      className={`pd-models-card__mode is-${mode}${on ? ' is-on' : ''}`}
      aria-pressed={on}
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
        <ModeCell control={control} mode="optimal" />
        <PowerSwitch control={control} size="lg" labels="none" />
        <ModeCell control={control} mode="high" />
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
      <PowerSwitch control={control} labels="both" describedBy="pd-set-models" />
    </div>
  );
};
