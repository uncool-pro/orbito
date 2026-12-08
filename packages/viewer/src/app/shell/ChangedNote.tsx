import { useMemo } from 'react';

import { openChanges } from '@uncool-pro/orbito-core';
import type { Change, ChangeScreen } from '@uncool-pro/orbito-core';

import { useFindingTitles } from '../../board/findings';
import { useT } from '../../i18n';
import { useViewer } from '../context';
import { reviewHash } from '../routes';

/** One change that touches the selected screen: a line that says so and leads to its review, and for the screen that is the change's own version, what changed and the findings it answers (they were on the card, in the lanes of versions). */
const ChangeLine = ({ change, entry, own }: { change: Change; entry: ChangeScreen; own: boolean }) => {
  const t = useT();
  const titles = useFindingTitles(own ? change.report : undefined);
  const lines = own
    ? [...(entry.note ? [entry.note] : []), ...entry.findings.map((n) => `#${n} ${titles[n] ?? ''}`.trim())]
    : [];

  return (
    <div className="pd-insp__change" data-change={change.id}>
      <p className="pd-insp__changed">
        {t.changedIn(change.name)} · <a href={reviewHash(change.id, entry.id)}>{t.changeReview}</a>
      </p>
      {lines.length > 0 && (
        <ul className="pd-insp__findings" aria-label={t.findings}>
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}
    </div>
  );
};

/**
 * In the details of a screen: when an open change replaces the selected screen (or the screen belongs to one), one line
 * says so and leads to its review; on the change's own screen it also lists what changed and its findings. Nothing is
 * shown for a screen no change touches.
 */
export const ChangedNote = ({ screen }: { screen: string }) => {
  const { project } = useViewer();
  const changes = useMemo(
    () =>
      openChanges(project.pages).flatMap((change) => {
        const entry = change.screens.find((s) => s.id === screen || s.replaces === screen);

        return entry ? [{ change, entry }] : [];
      }),
    [project.pages, screen],
  );

  return (
    <>
      {changes.map(({ change, entry }) => (
        <ChangeLine key={change.id} change={change} entry={entry} own={entry.id === screen} />
      ))}
    </>
  );
};
