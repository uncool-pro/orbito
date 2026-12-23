import { useEffect, useState } from 'react';

import type { Change, Page } from '@uncool-pro/orbito-core';

import { useViewer } from '../app/context';
import { canvasHash, go } from '../app/routes';
import { claimJump, releaseJump, useReviewSession } from '../app/shell/reviewSession';

/** How many frames a fresh board waits for its camera before it gives a request up. */
const WAIT_FRAMES = 60;

/**
 * Carries out the review session's request to show a screen (`goToReview`): on this board when it draws the screen, else
 * on the board of the page that shows it, which takes the request once it is mounted and its camera is ready, so the
 * screen is zoomed to on arrival, never only its page opened.
 */
export const useReviewJump = ({
  page,
  flowKey,
  ready,
  jumpToChange,
}: {
  page: Page;
  /** The feature this board shows alone, if it does. */
  flowKey?: string;
  ready: () => boolean;
  jumpToChange: (change: Change, screen?: string) => boolean;
}) => {
  const { changes } = useViewer();
  const session = useReviewSession();
  const [tries, setTries] = useState(0);
  const asking = session?.jump;

  // a new request gets the full wait again
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs for each request, not on every render
  useEffect(() => setTries(0), [asking]);

  useEffect(() => {
    if (!session) return;
    // a frame later: the board that just opened has settled its camera by then (in development React mounts it twice,
    // and the second mount would put the first view back over a jump made at once)
    const f = requestAnimationFrame(() => {
      if (!ready()) {
        if (tries < WAIT_FRAMES) setTries((n) => n + 1);

        return;
      }
      const asked = claimJump();

      if (!asked) return;
      const change = changes.find(asked.change);

      if (!change) return;
      // another board shows it: that page's board (or this page's own, from one feature's) takes the request
      if (!changes.drawsOn(change, asked.screen, page.key, flowKey)) {
        const there = changes.pageOf(change, asked.screen, page.key);

        if (!there || (there === page.key && flowKey === undefined)) return;
        releaseJump(asked.jump);
        go(canvasHash('board', there));

        return;
      }
      jumpToChange(change, asked.screen);
    });

    return () => cancelAnimationFrame(f);
  }, [session, tries, page.key, flowKey, changes, jumpToChange, ready]);
};
