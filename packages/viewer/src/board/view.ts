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

/**
 * Which of the screens drawn (`drawn`: the screens of the cards on a board, the steps of a diagram) stands for `screen`:
 * the screen itself; else, for a screen with versions, the one shown in its place (Latest: a change's version) or the
 * place itself (the approved screen). A prototype or a search can name a version the canvas draws under another id.
 */
export const standingFor = (
  drawn: readonly string[],
  screen: string,
  inView: Pick<ChangesInView, 'shownIn' | 'placeOf'>,
): string | undefined => {
  const has = new Set(drawn);
  const place = inView.placeOf(screen);

  return [screen, inView.shownIn(screen), ...(place === undefined ? [] : [place])].find((id) => has.has(id));
};
