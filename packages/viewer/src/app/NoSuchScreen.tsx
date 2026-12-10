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
  const t = useT();

  return <Missing title={t.notFound} lead={t.notFoundLead(id)} href={canvasHash('board', page)} link={t.backToBoard} />;
};

/**
 * A board or diagram whose page is not in the project at this moment (`#/board/<page>`, `#/flows/<page>`): most often its
 * flows file is being written or has an error, and the page comes back with the next hot update. The address stays as
 * it is, never rewritten to another page, so the person is back where they were the moment the file loads again.
 */
export const PageAway = ({ page }: { page: string }) => {
  const t = useT();

  return <Missing title={t.pageAway} lead={t.pageAwayLead(page)} href={canvasHash('board')} link={t.firstPage} />;
};

const Missing = ({ title, lead, href, link }: { title: string; lead: string; href: string; link: string }) => {
  const { select } = useShell();

  useEffect(() => {
    select(null);
    setZoom(1);
  }, [select]);

  return (
    <div className="pd-missing" role="status">
      <div className="pd-missing__card">
        <span className="pd-missing__icon" aria-hidden="true">
          <Icon name="search-x" size={18} />
        </span>
        <h1>{title}</h1>
        <p>{lead}</p>
        <a className="pd-btn pd-btn--primary" href={href}>
          <Icon name="arrow-left" size={16} />
          {link}
        </a>
      </div>
    </div>
  );
};
