import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, RefObject, SetStateAction } from 'react';
import type React from 'react';

import type { BoardLayout, Card, Change, ChangesInView } from '@uncool-pro/orbito-core';

import { openScreen } from '../app/routes';
import { useShell } from '../app/shell/state';
import { zoomAt, zoomTo } from '../canvas/camera';
import type { Camera } from '../canvas/camera';
import type { CanvasController } from '../canvas/controller';
import { canvasSize } from '../canvas/fit';
import type { Area } from '../canvas/fit';
import { isTextField } from '../dom';
import { outsideScreens } from '../notation/light';
import { standingFor } from './view';

/** How close the camera comes to a screen it brings into view. */
const JUMP_MIN_K = 0.7;
/** How long a card the camera jumps to flashes. */
const FLASH_MS = 1800;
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
  ctrl,
  root,
  layout,
  inView,
  setActive,
  bringIntoView,
  follow,
  fitAll,
}: {
  ctrl: MutableRefObject<CanvasController | null>;
  root: RefObject<HTMLDivElement | null>;
  layout: BoardLayout;
  /** What the view drawn shows where: the approved screen whose place a card shows, the version shown in a place. */
  inView: Pick<ChangesInView, 'placeOf' | 'shownIn'>;
  setActive: Dispatch<SetStateAction<string | null>>;
  bringIntoView: (r: Area, minK: number) => void;
  /** The camera on a screen's card, staying there until the person moves the board. */
  follow: (screen: string, minK: number) => void;
  fitAll: () => Camera;
}) => {
  const { selected, select, focusTick, inspectorOpen, togglePanel, commentsOn, openComments, chooseVersion } =
    useShell();
  const layoutRef = useRef(layout);
  const inViewRef = useRef(inView);

  layoutRef.current = layout;
  inViewRef.current = inView;

  // a change picked in the bar over the board: the camera goes to its first changed screen, showing that change's
  // version there (whatever the card showed before), and the card flashes once
  const [flash, setFlash] = useState<string | null>(null);
  const flashTimer = useRef(0);
  /** The screen of a change the camera goes to once the layout shows it (after a version was chosen on its card). */
  const [landing, setLanding] = useState<string | null>(null);
  const flashCard = useCallback((key: string) => {
    setFlash(null);
    window.clearTimeout(flashTimer.current);
    // a frame later, so that a second click on the same change flashes again
    requestAnimationFrame(() => setFlash(key));
    flashTimer.current = window.setTimeout(() => setFlash(null), FLASH_MS);
  }, []);
  const land = useCallback(
    (card: Card) => {
      if (!ctrl.current) return;
      bringIntoView(card, JUMP_MIN_K);
      select(card.screenId);
      if (!inspectorOpen) togglePanel('inspector');
      flashCard(card.key);
    },
    [ctrl, bringIntoView, select, inspectorOpen, togglePanel, flashCard],
  );
  const jumpToChange = useCallback(
    (change: Change) => {
      const cards = layoutRef.current.cards;

      for (const s of change.screens) {
        if (s.missing) continue;
        const own = cards.find((c) => c.screenId === s.id);

        if (own) return land(own);
        // its place shows another version (the approved one, or another change's): show this change's there first
        const place = s.replaces;

        if (place !== undefined && cards.some((c) => inViewRef.current.placeOf(c.screenId) === place)) {
          chooseVersion(place, s.id);
          setLanding(s.id);

          return;
        }
      }
    },
    [land, chooseVersion],
  );
  // the version chosen for the jump is laid out: before the paint, so the camera and the card arrive together
  useLayoutEffect(() => {
    if (!landing) return;
    const card = layout.cards.find((c) => c.screenId === landing);

    if (!card) return;
    setLanding(null);
    land(card);
  }, [landing, layout, land]);
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  // ---- keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTextField(e.target)) return;
      const c = ctrl.current;

      if (!c) return;
      const { w, h } = canvasSize(root.current);

      if (e.key === 'Escape') {
        setActive(null);
        select(null);
      } else if (e.shiftKey && e.code === 'Digit1') c.set(fitAll());
      else if (e.shiftKey && e.code === 'Digit0') c.set(zoomTo(c.camera, 1, w / 2, h / 2));
      else if (e.key === '+' || e.key === '=') c.set(zoomAt(c.camera, 1.25, w / 2, h / 2));
      else if (e.key === '-') c.set(zoomAt(c.camera, 0.8, w / 2, h / 2));
      else return;
      e.preventDefault();
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [ctrl, root, fitAll, select, setActive]);

  // the active (scrollable) card is the clicked one while its screen stays selected; another selection ends it
  useEffect(() => {
    setActive((a) =>
      a && selected && layoutRef.current.cards.find((c) => c.key === a)?.screenId === selected ? a : null,
    );
  }, [selected, setActive]);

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

    if (!card || !ctrl.current || !focusTick) return;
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
    // the comment button above a card: the bubble with the screen's comments, next to it (a second click closes it)
    const comment = (e.target as Element).closest<HTMLElement>('[data-pd-comment]')?.dataset.pdComment;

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
    if (ctrl.current?.consumeDrag()) return;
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
    const card = cardAt(e);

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

  return { flash, jumpToChange, onClick, onDoubleClick };
};
