import type { ChangesInView, Changes, ChangeView } from '@uncool-pro/orbito-core';

/**
 * The interface a card carries around its screen in the view drawn (see `BoardCard`): the version switch above a screen
 * that has versions in Latest and above a new screen, the "In review" tag below a changed one. An arrow ends on a card
 * without it.
 */
export const cardUi =
  (changes: Pick<Changes, 'of'>, view: ChangeView, inView: Pick<ChangesInView, 'placeOf'>) => (id: string) => {
    const latest = view === 'latest';
    const entry = latest ? changes.of(id) : undefined;

    return {
      above: (latest && inView.placeOf(id) !== undefined) || (!!entry && !entry.screen.replaces),
      below: !!entry,
    };
  };
