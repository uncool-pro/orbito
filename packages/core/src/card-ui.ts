/**
 * The interface a card on the board carries outside its box, as the viewer draws it (`viewer/src/styles/changes.css`):
 * one source for the board's layout, which leaves room for it, and for the CSS, which `core/test/layout.test.ts` checks
 * against these numbers. Not exported from the package: the board's layout is what people rely on, not these.
 */
export const CARD_UI = {
  /** The version switch above a card (`.pd-card__switch`): its top, above the card, and its height. */
  switchTop: 26,
  switchH: 22,
  /** The "In review" tag under a card's screen (`.pd-card__review`): its gap under the screen, and its height. */
  tagGap: 12,
  tagH: 20,
  /** Air between that interface and an arrow or another card. */
  air: { above: 8, below: 2 },
} as const;
