import type { SatelliteView } from '@uncool-pro/orbito-core';

import { Icon } from '../app/icons';
import { useCopy } from '../app/useCopy';
import { useT } from '../i18n';

/** The command that brings what was chosen in the files into the project. */
export const UPDATE_COMMAND = '/orbito-update';

/** Who made it and where it lives, as badges: only what is not the usual (Orbito's, shared with the team) is said. */
export const OriginBadges = ({ s }: { s: SatelliteView }) => {
  const t = useT();

  return (
    <>
      {s.origin === 'team' && (
        <span className="pd-sat-badge is-team">
          <Icon name="users" size={12} />
          {t.originTeam}
        </span>
      )}
      {s.scope === 'local' && (
        <span className="pd-sat-badge is-local">
          <Icon name="monitor" size={12} />
          {t.onlyHere}
        </span>
      )}
    </>
  );
};

/** A satellite chosen in the files but not installed yet: the line that says what to do, with the command to copy. */
export const OnItsWay = ({ id }: { id: string }) => {
  const t = useT();
  const { copied, copy } = useCopy();

  return (
    <p className="pd-sat__way" data-way={id}>
      {t.onItsWay}{' '}
      <button type="button" className="pd-sat__cmd" title={t.copyCommand} onClick={() => copy('cmd', UPDATE_COMMAND)}>
        <code>{UPDATE_COMMAND}</code>
        <Icon name={copied === 'cmd' ? 'check' : 'copy'} size={12} />
        <span className="pd-sr">{copied === 'cmd' ? t.copied : t.copyCommand}</span>
      </button>
    </p>
  );
};

/** The round marker of a satellite: filled when it is on, a plain circle when it is off. */
export const Disc = ({ s, large }: { s: SatelliteView; large?: boolean }) => (
  <span
    className={`pd-disc${s.on ? ' is-on' : ''}${s.state === 'on-its-way' ? ' is-way' : ''}${large ? ' is-large' : ''}`}
    aria-hidden="true"
  />
);
