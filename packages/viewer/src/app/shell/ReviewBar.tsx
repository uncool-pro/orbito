import type { Change } from '@uncool-pro/orbito-core';

import { StageActions } from '../../review/StageActions';
import { useT } from '../../i18n';
import { useSettings } from '../../settings';
import { useViewer } from '../context';
import { Icon } from '../icons';
import { reviewHash } from '../routes';
import { useEffect } from 'react';

import { endReview, getReview, goToReview, jumpPending, markReview, useReviewSession } from './reviewSession';

/** Where a session is in its change: the screen it is on, the one before and the next (a screen with no file is skipped). */
const placeIn = (change: Change, screen: string) => {
  const list = change.screens;
  // the session may name an earlier stage's screen (UX under UI): it stands for the screen of the change
  const i = list.findIndex((x) => x.id === screen || x.replaces === screen || x.earlier?.some((e) => e.id === screen));
  const step = (by: 1 | -1) => {
    for (let j = i + by; j >= 0 && j < list.length; j += by) if (!list[j]!.missing) return list[j]!;

    return undefined;
  };

  return { i, current: list[i], prev: step(-1), next: step(1) };
};

/**
 * The change being gone through: its name, which screen of how many, Previous, Next (the board goes there, on another
 * page too) and ✕ (Esc with nothing selected ends it too). The head of the right panel in a session.
 */
export const ReviewNav = ({ change, heading }: { change: Change; heading?: string }) => {
  const session = useReviewSession();
  const t = useT();

  if (!session || session.change !== change.id) return null;
  const { i, prev, next } = placeIn(change, session.screen);

  return (
    <div className="pd-revbar__row">
      <button
        type="button"
        className="pd-btn pd-btn--sm pd-btn--soft pd-revbar__step is-icon"
        disabled={!prev}
        title={t.reviewPrevOnBoard}
        aria-label={t.reviewPrevOnBoard}
        onClick={() => prev && goToReview(change.id, prev.id)}
      >
        <Icon name="chevron-left" size={14} />
      </button>
      <span className="pd-revbar__where">
        <b id={heading}>{change.name}</b>
        <small>{t.reviewOf(i + 1, change.screens.length)}</small>
      </span>
      <button
        type="button"
        className="pd-btn pd-btn--sm pd-btn--soft pd-revbar__step"
        disabled={!next}
        title={t.reviewNextOnBoard}
        onClick={() => next && goToReview(change.id, next.id)}
      >
        {t.reviewNextShort}
        <Icon name="chevron-right" size={14} />
      </button>
      <button
        type="button"
        className="pd-revbar__close"
        title={t.reviewEnd}
        aria-label={t.reviewEnd}
        onClick={endReview}
      >
        <Icon name="x" size={14} />
      </button>
    </div>
  );
};

/**
 * Over a selected screen of the change a person goes through: the change's navigation, then this screen's step when the
 * team reviews in stages, and Compare. Over any other screen the panel is the screen's alone (the session waits in the
 * list); with nothing selected the change itself is in the panel, with the same navigation. A screen of the change picked
 * on the board moves the session there, so Next goes on from it.
 */
export const ReviewBar = ({ selected }: { selected: string }) => {
  const session = useReviewSession();
  const { changes } = useViewer();
  const { team } = useSettings();
  const t = useT();
  const change = session ? changes.find(session.change) : undefined;
  const { current } = change ? placeIn(change, selected) : { current: undefined };

  // only when the person picks another screen: Next moves the session first and the board after it, and must win
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the selection changes, not when the session does
  useEffect(() => {
    const now = getReview();

    if (!change || !current || now?.change !== change.id || now.screen === current.id || jumpPending()) return;
    markReview(change.id, current.id);
  }, [selected]);

  if (!session || !change || !current) return null;

  return (
    <section className="pd-revbar" aria-label={t.reviewSession} data-change={change.id}>
      <ReviewNav change={change} />
      <div className="pd-revbar__row pd-revbar__screen">
        {team.reviewStages && <StageActions change={change} screen={current} small />}
        <a
          className="pd-btn pd-btn--sm pd-revbar__compare"
          href={reviewHash(change.id, current.id)}
          title={t.compareTip}
        >
          {t.compare}
        </a>
      </div>
    </section>
  );
};
