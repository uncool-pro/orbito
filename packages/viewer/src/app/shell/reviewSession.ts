import { useSyncExternalStore } from 'react';

/**
 * A review session: a person going through the screens of one change, one after another, on the board (the list in the
 * right panel, Next and Previous at the top of it) or on the review page. It lives for this visit of the viewer, outside
 * React state so every board and panel reads the same one, and it ends when the person closes it (✕, or Esc with nothing
 * selected on the board): a click on the empty board, another screen, another page or the review page keep it.
 *
 * `jump` counts the requests to take the board to the session's screen; a board carries out each one once (`claimJump`).
 */
export type ReviewSession = { change: string; screen: string; jump: number };

let session: ReviewSession | null = null;
let asked = 0;
let done = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

/** Starts a session on a screen of a change, or moves it there, and asks the board to go to that screen. */
export const goToReview = (change: string, screen: string) => {
  asked += 1;
  session = { change, screen, jump: asked };
  emit();
};

/** Moves the session to a screen without moving the board (the review page shows the screen itself). */
export const markReview = (change: string, screen: string) => {
  if (session?.change === change && session.screen === screen) return;
  session = { change, screen, jump: done };
  emit();
};

/** Ends the session (✕, or Esc with nothing selected). */
export const endReview = () => {
  if (!session) return;
  session = null;
  emit();
};

export const getReview = () => session;

/** The session's request to move the board, once: a board takes it when it can carry it out. */
export const claimJump = (): ReviewSession | null => {
  if (!session || session.jump <= done) return null;
  done = session.jump;

  return session;
};

/** A request to move the board waits (Next was pressed and no board has gone there yet). */
export const jumpPending = () => session !== null && session.jump > done;

/** Gives back a request a board could not carry out on its page (the board of another page takes it). */
export const releaseJump = (jump: number) => {
  if (done === jump) done = jump - 1;
};

export const useReviewSession = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);

      return () => subs.delete(f);
    },
    () => session,
  );
