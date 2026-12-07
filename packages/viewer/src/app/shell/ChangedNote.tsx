import { useMemo } from 'react';

import { openChanges } from '@uncool-pro/orbito-core';

import { useT } from '../../i18n';
import { useViewer } from '../context';
import { reviewHash } from '../routes';

/**
 * In the dev panel: when an open change replaces the selected screen (or the screen belongs to one), one line says so
 * and leads to its review. Nothing is shown for a screen no change touches.
 */
export const ChangedNote = ({ screen }: { screen: string }) => {
  const { project } = useViewer();
  const t = useT();
  const changes = useMemo(
    () => openChanges(project.pages).filter((c) => c.screens.some((s) => s.id === screen || s.replaces === screen)),
    [project.pages, screen],
  );

  return (
    <>
      {changes.map((c) => (
        <p key={c.id} className="pd-insp__changed" data-change={c.id}>
          {t.changedIn(c.name)} · <a href={reviewHash(c.id)}>{t.changeReview}</a>
        </p>
      ))}
    </>
  );
};
