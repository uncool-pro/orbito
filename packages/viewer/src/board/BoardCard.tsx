import { memo } from 'react';
import type { ComponentType } from 'react';

import { screenName } from '@uncool-pro/orbito-core';
import type { Card, Change, ChangeScreen, ChangeView, Screen, ScreenVersion, Viewport } from '@uncool-pro/orbito-core';
import { FrameContext } from '@uncool-pro/orbito-runtime';

import { ErrorBoundary } from '../app/ErrorBoundary';
import { screenHash } from '../app/routes';
import { canComment, useComments } from '../comments';
import { Icon } from '../app/icons';
import { useT } from '../i18n';
import { NewerVersion, ReviewNew, ReviewTag, VersionSwitch } from './CardChanges';

/**
 * The live screen inside a card. It is `inert`: the board never lets a screen react to the pointer (no hover states,
 * no focus, no navigation), so a click on a card is always a click on the board. Memoised: panning never re-renders it.
 */
export const LiveScreen = memo(
  ({ screen, viewport, card }: { screen: Screen<ComponentType>; viewport: Viewport; card: Pick<Card, 'frame'> }) => {
    const S = screen.component;

    return (
      <div className="pd-card__viewport" style={{ width: card.frame.w, height: card.frame.h }}>
        <div
          className="pd-card__inner"
          data-pd-content
          inert
          style={{
            width: viewport.width,
            height: viewport.height,
            transform: `scale(${card.frame.scale})`,
            overflow: 'hidden',
          }}
        >
          <FrameContext.Provider value={{ mode: 'board', viewport }}>
            <ErrorBoundary name={screen.code ?? screen.id}>
              <S />
            </ErrorBoundary>
          </FrameContext.Provider>
        </div>
      </div>
    );
  },
);

type Props = {
  card: Card;
  screen: Screen<ComponentType>;
  viewport: Viewport;
  live: boolean;
  state: 'idle' | 'hl' | 'dim';
  active: boolean;
  /** The approved screen whose place this card is, when an open change replaces it. */
  place?: string;
  /** The versions of that screen (the approved one first), else nothing. */
  versions?: ScreenVersion[];
  /** The change this card's screen belongs to, as a version of an approved screen or as a new screen. */
  entry?: { change: Change; screen: ChangeScreen };
  view: ChangeView;
  /** The card was just picked in the bar of changes: it flashes once. */
  flash: boolean;
};

export const BoardCard = memo(
  ({ card, screen, viewport, live, state, active, place, versions, entry, view, flash }: Props) => {
    const t = useT();
    const comments = useComments(card.screenId);
    const waiting = comments.filter((c) => c.status !== 'done').length;
    // in Latest a screen of a change is framed in the accent colour so that it is seen from far away
    const inReview = view === 'latest' ? entry : undefined;

    return (
      <div
        className={`pd-card pd-card--${state}${active ? ' pd-card--active' : ''}${inReview ? ' pd-card--review' : ''}${flash ? ' pd-card--flash' : ''}`}
        data-pd-card={card.key}
        data-screen={card.screenId}
        style={{ left: card.x, top: card.y, width: card.w, height: card.h }}
      >
        {/* above that, outside the screen: which version is drawn here and how to change it */}
        {view === 'latest' && place && versions && (
          <VersionSwitch place={place} versions={versions} shown={card.screenId} />
        )}
        {inReview && !inReview.screen.replaces && <ReviewNew change={inReview.change} screen={inReview.screen} />}
        {/* a light caption above the screen, as in design tools: the code small on top, the functional name right over
          the screen, up to two lines */}
        <div className="pd-card__head" title={screen.title}>
          {(screen.code || entry || versions) && (
            <div className="pd-card__meta">
              {screen.code && <span className="pd-card__code">{screen.code}</span>}
              {inReview && !inReview.screen.replaces && <i className="pd-badge pd-badge--new">{t.newScreen}</i>}
              {versions && view === 'approved' && <NewerVersion />}
            </div>
          )}
          <span className="pd-card__name">{screenName(screen)}</span>
          {/* the comments on this screen, in a bubble next to it; the number says how many still wait to be made */}
          {(canComment() || comments.length > 0) && (
            <button
              type="button"
              className="pd-card__comment"
              data-pd-ui
              data-pd-comment={screen.id}
              data-comments-opener
              data-tip={waiting ? t.commentsWaiting(waiting) : t.commentOnScreen}
              aria-label={waiting ? t.commentsWaiting(waiting) : t.commentOnScreen}
            >
              <Icon name="message-circle" size={14} />
              {waiting > 0 && <b>{waiting}</b>}
            </button>
          )}
          {/* the prototype starts here, as Play in a design tool; a click elsewhere on the card only selects it */}
          <a
            className="pd-card__play"
            href={screenHash(screen.id)}
            data-pd-ui
            data-tip={t.playPrototype}
            aria-label={t.playPrototype}
          >
            <Icon name="play" size={14} fill />
          </a>
        </div>
        <div
          className="pd-card__frame"
          data-comment-anchor={card.screenId}
          style={{ left: card.frame.x - card.x, top: card.frame.y - card.y }}
        >
          {live ? (
            <LiveScreen screen={screen} viewport={viewport} card={card} />
          ) : (
            <div className="pd-card__placeholder" style={{ width: card.frame.w, height: card.frame.h }} />
          )}
        </div>
        {inReview && (
          <ReviewTag
            change={inReview.change}
            top={card.frame.y - card.y + card.frame.h}
            left={card.frame.x - card.x}
            room={card.frame.w}
            frameH={card.frame.h}
          />
        )}
      </div>
    );
  },
);
