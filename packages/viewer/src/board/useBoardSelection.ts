import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type React from 'react';

import type { BoardLayout, Card, Change, ChangesInView } from '@uncool-pro/orbito-core';

import { openScreen } from '../app/routes';
import { useShell } from '../app/shell/state';
import { isTextField } from '../dom';
import { getPinned, setPinned } from '../app/pinned';
import { endReview, getReview } from '../app/shell/reviewSession';
import { outsideScreens } from '../notation/light';
import type { BoardCamera } from './useBoardCamera';
import { standingFor } from './view';

/** How close the camera comes to a screen it brings into view. */
const JUMP_MIN_K = 0.7;
/** The last focus request a board flashed a card for: a board opened later on the same selection does not flash again. */
let flashedFor = 0;

/**
 * Selection, clicks and keys on the board. A click on a screen selects it and shows its details on the right (in the
 * dev seat, its code), the same in every mode, and makes it the active one (the wheel scrolls it until Esc or a click on
 * the empty board); the prototype starts from ▶ above the screen or a double click; a click on the empty board clears
 * the selection; never after a drag. A screen picked in the left panel or the search comes into view, and a change
 * picked in the bar over the board takes the camera to its first changed screen, which flashes once.
 */
export const useBoardSelection = ({
  camera,
  layout,
  inView,
  setActive,
  flashCard,
  pin,
}: {
  /** What the selection asks of the camera. */
  camera: BoardCamera;
  layout: BoardLayout;
  /** What the view drawn shows where: the approved screen whose place a card shows, the version shown in a place. */
  inView: Pick<ChangesInView, 'view' | 'placeOf' | 'shownIn'>;
  setActive: (key: string | null) => void;
  flashCard: (key: string) => void;
  /** While measuring: a click on the selected screen pins an element of it (`true`: the click is taken); see Measure. */
  pin?: React.RefObject<((x: number, y: number) => boolean) | null>;
}) => {
  const { follow } = camera;
  const {
    selected,
    select,
    focusTick,
    inspectorOpen,
    togglePanel,
    commentsOn,
    openComments,
    chooseVersion,
    setChangeView,
  } = useShell();
  const layoutRef = useRef(layout);
  const inViewRef = useRef(inView);

  layoutRef.current = layout;
  inViewRef.current = inView;

  // a change picked in the right panel: the camera goes to its screen (or its first one), showing that change's version
  // there (whatever the card showed before, Latest if the board showed Approved), and the card flashes once
  /** The screen of a change the camera goes to once the layout shows it (after a version was chosen on its card). */
  const [landing, setLanding] = useState<string | null>(null);
  const land = useCallback(
    (card: Card) => {
      if (!camera.ready()) return;
      // the camera stays on the card while the board settles (the links come in, a panel opens), as for a search pick:
      // a board just opened on another page would otherwise go back to its first view
      follow(card.screenId, JUMP_MIN_K);
      select(card.screenId);
      if (!inspectorOpen) togglePanel('inspector');
      flashCard(card.key);
    },
    [camera, follow, select, inspectorOpen, togglePanel, flashCard],
  );
  const jumpToChange = useCallback(
    (change: Change, screen?: string): boolean => {
      const cards = layoutRef.current.cards;

      // one screen of the change when it is named, else its first one the board can show
      for (const s of change.screens.filter((x) => screen === undefined || x.id === screen)) {
        if (s.missing) continue;
        // Approved draws no screen of a change: Latest, with this change's version in its place (the switch clears the
        // choices on the cards first, then this one is made)
        if (inViewRef.current.view === 'approved') {
          setChangeView('latest');
          if (s.replaces !== undefined) chooseVersion(s.replaces, s.id);
          setLanding(s.id);

          return true;
        }
        const own = cards.find((c) => c.screenId === s.id);

        if (own) {
          land(own);

          return true;
        }
        // its place shows another version (the approved one, or another change's): show this change's there first
        const place = s.replaces;

        if (place !== undefined && cards.some((c) => inViewRef.current.placeOf(c.screenId) === place)) {
          chooseVersion(place, s.id);
          setLanding(s.id);

          return true;
        }
      }

      return false;
    },
    [land, chooseVersion, setChangeView],
  );
  // the version chosen for the jump is laid out: before the paint, so the camera and the card arrive together
  useLayoutEffect(() => {
    if (!landing) return;
    const card = layout.cards.find((c) => c.screenId === landing);

    // one try, on the layout of the view and versions asked for: a screen this board does not draw is not waited for
    setLanding(null);
    if (card) land(card);
  }, [landing, layout, land]);

  // ---- keyboard: Esc leaves the selection and the active screen (the camera's keys are the camera's)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTextField(e.target) || !camera.ready() || e.key !== 'Escape') return;
      // a pinned element first (app/Measure.tsx): the next Esc leaves the selection; a pin whose screen is gone is let go
      const pinned = getPinned();

      setPinned(null);
      if (pinned?.isConnected) {
        e.preventDefault();

        return;
      }
      // nothing selected: the next Esc leaves a review session (the list goes back to everything to review)
      if (!selected && getReview()) endReview();
      setActive(null);
      select(null);
      e.preventDefault();
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [camera, select, setActive, selected]);

  // a screen picked in the left panel or the search, or opened from the prototype: its first card (the one that stands
  // for it in this view: a version of a change is drawn in the place of the screen it replaces) selected and in view,
  // and the camera stays on it until the person moves the board; a new request flashes the card
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a focus request moves the camera, a plain selection does not
  useEffect(() => {
    const cards = layoutRef.current.cards;
    const id = selected
      ? standingFor(
          cards.map((c) => c.screenId),
          selected,
          inViewRef.current,
        )
      : undefined;
    const card = id === undefined ? undefined : cards.find((c) => c.screenId === id);

    if (!card || !camera.ready() || !focusTick) return;
    if (card.screenId !== selected) select(card.screenId);
    follow(card.screenId, JUMP_MIN_K);
    if (focusTick > flashedFor) {
      flashedFor = focusTick;
      flashCard(card.key);
    }
  }, [focusTick]);

  /** What is under the pointer, not the event target: whatever the browser picks as a click's target (a captured
   * pointer, an overlay), the thing the person clicked is the one under the pointer. */
  const under = (e: React.MouseEvent) => (document.elementFromPoint(e.clientX, e.clientY) ?? e.target) as Element;
  const cardAt = (e: React.MouseEvent) => {
    const target = under(e);

    return target.closest('[data-pd-ui]')
      ? undefined
      : (outsideScreens(target).closest<HTMLElement>('[data-pd-card]') ?? null);
  };
  const showDetails = (screen: string) => {
    select(screen);
    if (!inspectorOpen) togglePanel('inspector');
  };
  const onClick = (e: React.MouseEvent) => {
    // the comment button above a card: the bubble with the screen's comments, next to it (a second click closes it). Read
    // from the edge of a screen outwards, like every lookup here: an element of the project's own named like it is not it
    const comment = outsideScreens(e.target as Element).closest<HTMLElement>('[data-pd-comment]')?.dataset.pdComment;

    if (comment) {
      select(comment);
      openComments(commentsOn === comment ? null : comment);

      return;
    }
    // a feature's name, or a card leading to another feature: they open it, unless the pointer dragged the board.
    // They are part of the board (a drag that starts on them moves it), so the address is followed here
    const go = outsideScreens(under(e)).closest<HTMLAnchorElement>('a[data-pd-feature], a[data-pd-exit]');
    // the small card of a screen another feature draws: to the live card, selected
    const ref = outsideScreens(under(e)).closest<HTMLElement>('[data-pd-ref]')?.dataset.pdRef;

    if (go) e.preventDefault();
    if (camera.consumeDrag()) return;
    if (go) {
      window.location.hash = go.getAttribute('href') ?? '';

      return;
    }
    if (ref) {
      const live = layoutRef.current.cards.find((c) => c.screenId === ref);

      if (live) {
        setActive(null);
        land(live);
      }

      return;
    }
    // measuring: a click on the selected screen pins the element under it (any other click lets go and goes on)
    const pinnedNow = pin?.current?.(e.clientX, e.clientY);
    const card = cardAt(e);

    if (pinnedNow) {
      // the pinned screen becomes the active one, as any click on it does: the wheel scrolls it
      if (card?.dataset.pdCard) setActive(card.dataset.pdCard);

      return;
    }

    if (card === undefined) return;
    if (card?.dataset.screen) {
      // the clicked screen becomes the active one: the wheel scrolls it until Esc or a click on the empty board
      setActive(card.dataset.pdCard ?? null);
      showDetails(card.dataset.screen);

      return;
    }
    setActive(null);
    select(null);
  };
  const onDoubleClick = (e: React.MouseEvent) => {
    const card = cardAt(e);
    const screen = card === undefined ? undefined : (card?.dataset.screen ?? null);

    if (screen) openScreen(screen);
  };

  return { jumpToChange, onClick, onDoubleClick };
};
