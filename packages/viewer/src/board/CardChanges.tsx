import type { ScreenVersion } from '@uncool-pro/orbito-core';

import { useShell } from '../app/shell/state';
import { useT } from '../i18n';

/**
 * What a card says about changes waiting for approval, kept in small parts so that only a card with a change re-renders
 * when the view or the selection changes. The dot is drawn by the card itself (it needs no state).
 */

/** In Latest, over the screen's corner: an open change replaces this screen. */
export const ChangeDot = () => <i className="pd-card__dot" aria-hidden="true" />;

/**
 * The versions of a screen as letters, only when two different changes replace it: A is the approved screen, B and C the
 * changes. A letter selects the screen that holds that version, and the details on the right show it.
 */
export const VersionLetters = ({ versions }: { versions: ScreenVersion[] }) => {
  const { select, selected } = useShell();
  const t = useT();

  return (
    // biome-ignore lint/a11y/useSemanticElements: a row of buttons; <fieldset> belongs to forms
    <span className="pd-card__letters" data-pd-ui role="group" aria-label={t.changesView}>
      {versions.map((v) => (
        <button
          key={v.letter}
          type="button"
          className={selected === v.screen ? 'is-on' : ''}
          title={v.change ? t.alternativeTip(v.letter, v.change.name) : t.alternativeApproved}
          onClick={() => select(v.screen, { focus: true })}
        >
          {v.letter}
        </button>
      ))}
    </span>
  );
};

/** In Approved, on a screen a change replaces: a way to see the newer one. */
export const NewerVersion = () => {
  const { setChangeView } = useShell();
  const t = useT();

  return (
    <button
      type="button"
      className="pd-card__newer"
      data-pd-ui
      title={t.newerVersionTip}
      onClick={() => setChangeView('latest')}
    >
      {t.newerVersion}
    </button>
  );
};
