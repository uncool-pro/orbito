import { useCallback, useEffect, useRef, useState } from 'react';

import type { Card } from '@uncool-pro/orbito-core';

import { useShell } from '../app/shell/state';

/** How long a card the camera jumps to flashes. */
const FLASH_MS = 1800;

/**
 * The active card after the selection changed: the card a click made active (the wheel scrolls its screen) stays active
 * while its screen is the one selected; any other selection, or none, ends it.
 */
export const activeAfter = (
  active: string | null,
  selected: string | null,
  screenOf: (key: string) => string | undefined,
): string | null => (active && selected && screenOf(active) === selected ? active : null);

/**
 * What a card on the board is besides selected (the shell's selection): the active one, whose screen the wheel scrolls,
 * and the one that flashes after a jump. Owned here and nowhere else: the camera reads the active card (`activeRef`),
 * the selection sets it and asks for a flash, the drawing shows both.
 */
export const useCardFocus = (cards: readonly Card[]) => {
  const { selected } = useShell();
  const cardsRef = useRef(cards);
  const [active, setActive] = useState<string | null>(null);
  const activeRef = useRef(active);
  const [flash, setFlash] = useState<string | null>(null);
  const flashTimer = useRef(0);

  cardsRef.current = cards;
  activeRef.current = active;
  useEffect(() => {
    setActive((a) => activeAfter(a, selected, (key) => cardsRef.current.find((c) => c.key === key)?.screenId));
  }, [selected]);
  const flashCard = useCallback((key: string) => {
    setFlash(null);
    window.clearTimeout(flashTimer.current);
    // a frame later, so that a second jump to the same card flashes again
    requestAnimationFrame(() => setFlash(key));
    flashTimer.current = window.setTimeout(() => setFlash(null), FLASH_MS);
  }, []);

  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  return { active, activeRef, setActive, flash, flashCard };
};
