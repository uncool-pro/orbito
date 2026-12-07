import { isChangeView } from '@uncool-pro/orbito-core';
import type { ChangeView } from '@uncool-pro/orbito-core';

import type { Seat } from './seats';

/**
 * Latest or Approved, for the board and the prototype. Remembered on this computer for each seat: a seat opens on what its
 * `changes` says (Product on Latest, Dev on Approved) until the person has chosen once in that seat.
 */
export const changeViewKey = (seat: Pick<Seat, 'id'>) => `pd.changes.${seat.id}`;

export const recallChangeView = (recall: (key: string) => string | null, seat: Seat): ChangeView => {
  const saved = recall(changeViewKey(seat));

  return isChangeView(saved) ? saved : seat.changes;
};
