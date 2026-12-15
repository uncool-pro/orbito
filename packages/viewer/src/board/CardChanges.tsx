import type { ChangeScreen, Change, ScreenVersion } from '@uncool-pro/orbito-core';

import { reviewHash } from '../app/routes';
import { useShell } from '../app/shell/state';
import { useT } from '../i18n';
import { useStatuses } from '../status';
import { useViewer } from '../app/context';

/**
 * What a card says about changes waiting for approval, kept in small parts so that only a card with a change re-renders
 * when the view or the selection changes. All of it is board interface (`data-pd-ui`) around the screen, never in it.
 */

/**
 * Above a screen in Latest, next to its code: which version of the screen is drawn here, and a way to change it. One
 * change reads `Approved | <the change's name>`; two or more read `Approved | B | C`, with the name of the one shown next
 * to it and every name in the tooltip of its letter. A click shows that version in this same place; Compare opens the
 * review of the change on this screen, before and after big enough to read.
 */
export const VersionSwitch = ({
  place,
  versions,
  shown,
}: {
  /** The approved screen whose place this is. */
  place: string;
  versions: ScreenVersion[];
  /** The screen drawn now: the approved one or the screen of one of the changes. */
  shown: string;
}) => {
  const { chooseVersion, select, selected } = useShell();
  const t = useT();
  const letters = versions.length > 2;
  const active = versions.find((v) => v.screen === shown) ?? versions[0]!;
  // with the approved version shown, Compare opens the first change; otherwise the one on the card
  const compared = active.change ? active : versions.find((v) => v.change);

  return (
    <div className="pd-card__switch" data-pd-ui>
      {/* biome-ignore lint/a11y/useSemanticElements: a row of buttons; <fieldset> belongs to forms */}
      <span className="pd-vseg" role="group" aria-label={t.versionShown}>
        {versions.map((v) => (
          <button
            key={v.letter}
            type="button"
            aria-pressed={v.screen === shown}
            className={v.screen === shown ? 'is-on' : ''}
            title={
              v.change
                ? letters
                  ? t.alternativeTip(v.letter, v.change.name)
                  : v.change.name
                : letters
                  ? t.alternativeApproved
                  : t.versionApprovedTip
            }
            onClick={() => {
              chooseVersion(place, v.screen);
              // the details on the right follow the screen that was selected
              if (selected === shown) select(v.screen);
            }}
          >
            <span className="pd-card__label">{!v.change ? t.viewApproved : letters ? v.letter : v.change.name}</span>
          </button>
        ))}
      </span>
      {letters && active.change && <span className="pd-card__switchname pd-card__label">{active.change.name}</span>}
      {compared?.change && (
        <a
          className="pd-card__compare"
          href={reviewHash(compared.change.id, compared.screen)}
          title={t.compareTip}
          data-compare={compared.screen}
        >
          <span className="pd-card__label">{t.compare}</span>
        </a>
      )}
    </div>
  );
};

/** On a new screen of a change (no approved screen to put beside it): a way into its review. */
export const ReviewNew = ({ change, screen }: { change: Change; screen: ChangeScreen }) => {
  const t = useT();

  return (
    <div className="pd-card__switch" data-pd-ui>
      <a className="pd-card__compare" href={reviewHash(change.id, screen.id)} title={change.name}>
        <span className="pd-card__label">{t.changeReview}</span>
      </a>
    </div>
  );
};

/** On the frame of a screen that belongs to a change: where the change is, in words readable from far away. */
export const ReviewTag = ({
  change,
  top,
  left,
  room,
  frameH,
}: {
  change: Change;
  top: number;
  left: number;
  /** The width of the frame: far away the tag grows inside it, never wider. */
  room: number;
  /** The height of the frame: far away the tag moves to its top, over the status bar. */
  frameH: number;
}) => {
  const { changes } = useViewer();
  const statuses = useStatuses();
  const t = useT();
  const decision = changes.decisionOf(statuses, change);
  const label = t.changeStates[decision];
  // how much it may grow: the frame's width less a margin on each side, over its own width (11 px type, a rough measure)
  const cap = Math.max(1, (room - 20) / (label.length * 6.6 + 18));
  const style = { top, left, '--pd-tag-cap': cap.toFixed(2), '--pd-frame-h': `${frameH}px` } as React.CSSProperties;

  return (
    <span className={`pd-card__review is-${decision}`} style={style} title={change.name}>
      <span className="pd-card__label">{label}</span>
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
