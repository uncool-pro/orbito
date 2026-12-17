/**
 * The room the board keeps beside a feature's name card for its pills (`.pd-field__head .pd-status` in board.css). A
 * pill is a native dropdown, as wide as its widest option, so the room never depends on the value set: changing a
 * status never moves the board. Each pill: 13 px semibold text against the 12 px of the measure, 10 px of padding on
 * each side, the 7 px dot and the 5 px gap after it, 12 px for the dropdown's arrow, and the 10 px gap before it.
 */
const PILL_TEXT = (13 / 12) * 1.02;
const PILL_BOX = 10 + 7 + 5 + 12 + 10;
const PILL_GAP = 10;
/** A little slack, so a rounding of the font never cuts a letter. */
const SLACK = 4;

/** The room for the pills shown, each given as every text it can show; an empty list is a pill that is not shown. */
export const pillsRoom = (measure: (text: string) => number, pills: readonly (readonly string[])[]): number => {
  const shown = pills.filter((options) => options.length > 0);

  if (!shown.length) return 0;

  return Math.ceil(
    shown.reduce((sum, options) => sum + PILL_GAP + PILL_BOX + Math.max(...options.map(measure)) * PILL_TEXT, 0) +
      SLACK,
  );
};
