import { useEffect } from 'react';

import { useT } from '../i18n';
import { Icon } from './icons';
import { canvasHash } from './routes';
import { setZoom, useShell } from './shell/state';

/**
 * The prototype's answer to an address of a screen the project does not have (`#/s/<id>`): inside the shell, so the top
 * bar, the panels and the island stay, it names the id and offers one way back, to the board of the page the person was
 * on. Nothing is selected while it shows, so the details do not describe a screen that is not there, and the island's
 * zoom reads 100%, the size the page is drawn at, not the zoom of the view the person came from.
 */
export const NoSuchScreen = ({ id, page }: { id: string; page?: string }) => {
  const { select } = useShell();
  const t = useT();

  useEffect(() => {
    select(null);
    setZoom(1);
  }, [select]);

  return (
    <div className="pd-missing" role="status">
      <div className="pd-missing__card">
        <span className="pd-missing__icon" aria-hidden="true">
          <Icon name="search-x" size={24} />
        </span>
        <h1>{t.notFound}</h1>
        <p>{t.notFoundLead(id)}</p>
        <a className="pd-btn pd-btn--primary" href={canvasHash('board', page)}>
          <Icon name="arrow-left" size={16} />
          {t.backToBoard}
        </a>
      </div>
    </div>
  );
};
