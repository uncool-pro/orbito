import { useEffect } from 'react';
import type { ReactNode } from 'react';

import type { SatelliteView } from '@uncool-pro/orbito-core';

import { useViewer } from '../app/context';
import { Icon } from '../app/icons';
import { isTextField } from '../dom';
import {
  cameFromSettings,
  go,
  lastCanvasHash,
  parseRoute,
  SATELLITES_HASH,
  SETTINGS_HASH,
  satelliteHash,
} from '../app/routes';
import { useCopy } from '../app/useCopy';
import { useT } from '../i18n';
import { SkillsMap } from '../skills/SkillsMap';
import { countsLine, graphicSatellites, listRows, orbitOf, orbitStats, profileOf } from './model';
import { OrbitGraphic } from './OrbitGraphic';
import { Disc, OnItsWay, OriginBadges } from './parts';
import { SatelliteProfile } from './SatelliteProfile';
import { SatelliteSwitch, useLaunch } from './SatelliteSwitch';

const Row = ({ s }: { s: SatelliteView }) => {
  const t = useT();
  const launch = useLaunch(s);
  const counts = countsLine(s.counts, { roles: t.rolesN, skills: t.skillsN, processes: t.processesN });

  return (
    <li
      className={`pd-sat${launch.checked ? ' is-on' : ''}${s.state === 'on-its-way' ? ' is-way' : ''}${s.always ? ' is-locked' : ''}`}
      data-satellite={s.id}
    >
      <div className="pd-sat__row">
        <a className="pd-sat__main" href={satelliteHash(s.id)}>
          <Disc s={s} />
          <span className="pd-sat__body">
            <span className="pd-sat__title">
              <b>{s.title}</b>
              <OriginBadges s={s} />
            </span>
            <span className="pd-sat__text">{s.description}</span>
            <span className="pd-sat__counts">{counts}</span>
          </span>
          <Icon name="chevron-right" size={16} className="pd-sat__chev" />
        </a>
        <div className="pd-sat__side">
          {s.always && <span className="pd-sat__state">{t.alwaysOn}</span>}
          {!s.always && s.state === 'on-its-way' && <span className="pd-sat__state">{t.stateOnItsWay}</span>}
          <SatelliteSwitch satellite={s} launch={launch} />
        </div>
      </div>
      {s.state === 'on-its-way' && <OnItsWay id={s.id} />}
      {launch.error && (
        <p className="pd-sat__error" role="alert">
          {t.switchFailed}: {launch.error}
        </p>
      )}
    </li>
  );
};

/** The orbit is the ground every satellite sits on, not one of them: a line above the list, always on. */
const OrbitLine = ({ s }: { s: SatelliteView }) => {
  const t = useT();
  const launch = useLaunch(s);
  const counts = countsLine(s.counts, { roles: t.rolesN, skills: t.skillsN, processes: t.processesN });

  return (
    <div className="pd-sat pd-sat--orbit is-locked is-on" data-satellite={s.id}>
      <div className="pd-sat__row">
        <a className="pd-sat__main" href={satelliteHash(s.id)}>
          <svg className="pd-ring" viewBox="0 0 32 20" aria-hidden="true">
            <ellipse cx="16" cy="10" rx="14" ry="7" />
          </svg>
          <span className="pd-sat__body">
            <span className="pd-sat__title">
              <b>Orbito</b>
              <span className="pd-sat__sub">{t.orbitLine}</span>
            </span>
            <span className="pd-sat__text">{s.description}</span>
            <span className="pd-sat__counts">{counts}</span>
          </span>
          <Icon name="chevron-right" size={16} className="pd-sat__chev" />
        </a>
        <div className="pd-sat__side">
          <span className="pd-sat__state">{t.alwaysOn}</span>
          <SatelliteSwitch satellite={s} launch={launch} />
        </div>
      </div>
    </div>
  );
};

/** The step-by-step tile at the end of the list: how a team adds a satellite of its own. */
const CreateTile = () => {
  const t = useT();
  const { copied, copy } = useCopy();
  const steps: { n: number; title: string; text: string; extra?: ReactNode }[] = [
    {
      n: 1,
      title: t.createStep1,
      text: t.createStep1Text,
      extra: (
        <div className="pd-create__prompt">
          <span className="pd-create__label">{t.createPromptLabel}</span>
          <div className="pd-create__box">
            <p>{t.createPrompt}</p>
            <button type="button" className="pd-btn" onClick={() => copy('prompt', t.createPrompt)}>
              <Icon name={copied === 'prompt' ? 'check' : 'copy'} size={14} />
              {copied === 'prompt' ? t.copied : t.copy}
            </button>
          </div>
        </div>
      ),
    },
    { n: 2, title: t.createStep2, text: t.createStep2Text },
    { n: 3, title: t.createStep3, text: t.createStep3Text },
  ];

  return (
    <section className="pd-create" id="create-satellite" aria-labelledby="create-satellite-title">
      <header className="pd-create__head">
        <span className="pd-create__plus">
          <Icon name="plus" size={16} />
        </span>
        <div>
          <h2 id="create-satellite-title">{t.createTitle}</h2>
          <p>{t.createLead}</p>
        </div>
      </header>
      <ol className="pd-create__steps">
        {steps.map((s) => (
          <li key={s.n}>
            <span className="pd-create__n">{s.n}</span>
            <div>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              {s.extra}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
};

/**
 * Esc: from a profile back to the list, from the list back to the board (or the flows) the person came from. Read from the
 * address when the key is pressed, not from the page drawn last: right after a click the address is already the profile's.
 */
const useEscapeBack = () => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || isTextField(e.target)) return;
      const route = parseRoute(window.location.hash);

      go(
        route.view === 'satellites' && route.id
          ? SATELLITES_HASH
          : cameFromSettings()
            ? SETTINGS_HASH
            : lastCanvasHash(),
      );
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, []);
};

/**
 * The way back, top left of the screen: to Settings when the person came from there (Settings leads to this screen), else
 * to the board. The satellites screen is a place of its own, not a panel of the board.
 */
const BackToBoard = ({ title }: { title: string }) => {
  const t = useT();
  const fromSettings = cameFromSettings();
  const back = fromSettings ? SETTINGS_HASH : lastCanvasHash();

  return (
    <nav className="pd-sats__top" aria-label={fromSettings ? t.backToSettings : t.backToBoard}>
      <a className="pd-sats__home" href={back}>
        <Icon name={fromSettings ? 'arrow-left' : 'chevron-left'} size={16} />
        {fromSettings ? t.settings : parseRoute(back).view === 'flows' ? t.backToFlows : t.backToBoard}
      </a>
      <span className="pd-sats__project">{title}</span>
    </nav>
  );
};

/**
 * The satellites screen (`#/satellites`, and `#/satellites/<id>` for one): a screen of its own, outside the board (no top
 * bar, no panels, no island), split in half. The left half stays where it is: the way back, your orbit, with the numbers
 * and the picture. The right half scrolls by itself: managing the satellites, the list or the profile of one.
 */
export const SatellitesPage = ({ id }: { id?: string }) => {
  const { satellites, team, project } = useViewer();
  const t = useT();

  useEscapeBack();

  // a project an older Orbito set up has no satellites yet: the old map of roles and skills is all there is to show
  if (!satellites)
    return (
      <div className="pd-sats pd-sats--old" data-pd-ui>
        <BackToBoard title={project.config.title} />
        <SkillsMap />
      </div>
    );
  const stats = orbitStats(satellites);
  const profile = id ? profileOf(id, satellites, team) : null;
  const orbit = orbitOf(satellites);
  const rows = listRows(satellites);

  return (
    <div className="pd-sats" data-pd-ui>
      <section className="pd-sats__orbit" aria-label={t.orbitTitle}>
        <BackToBoard title={project.config.title} />
        <h2 className="pd-sats__eyebrow">{t.orbitTitle}</h2>
        <dl className="pd-stats">
          {(
            [
              [stats.satellites, t.statSatellites],
              [stats.roles, t.statRoles],
              [stats.skills, t.statSkills],
              [stats.processes, t.statProcesses],
            ] as const
          ).map(([n, label]) => (
            <div key={label}>
              <dt>{n}</dt>
              <dd>{label}</dd>
            </div>
          ))}
        </dl>
        <div className="pd-sats__graphic">
          <OrbitGraphic
            satellites={graphicSatellites(satellites, profile?.satellite.id)}
            highlight={profile?.satellite.id}
          />
        </div>
        <p className="pd-sats__note">{t.orbitNote}</p>
      </section>

      <section className="pd-sats__side" key={id ?? 'list'}>
        {id ? (
          profile ? (
            <SatelliteProfile profile={profile} />
          ) : (
            <div className="pd-sats__missing">
              <a className="pd-sats__back" href={SATELLITES_HASH}>
                <Icon name="chevron-left" size={16} />
                {t.backToSatellites}
              </a>
              <h1>{t.noSuchSatellite}</h1>
              <p>
                <code>{id}</code>
              </p>
            </div>
          )
        ) : (
          <>
            <header className="pd-sats__head">
              <div>
                <h1>{t.satellitesTitle}</h1>
                <p>{t.satellitesLead}</p>
                {team && (
                  <p className="pd-sats__models">
                    <b>{t.modelsBadge[team.models ?? 'optimal']}</b> · {t.modelsTip[team.models ?? 'optimal']}
                  </p>
                )}
              </div>
              <button
                type="button"
                className="pd-btn"
                onClick={() =>
                  document.getElementById('create-satellite')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
              >
                <Icon name="plus" size={14} />
                {t.createOwn}
              </button>
            </header>
            {orbit && <OrbitLine s={orbit} />}
            {rows.length === 0 && !orbit && <p className="pd-sats__empty">{t.noSatellites}</p>}
            <ul className="pd-sats__list">
              {rows.map((s) => (
                <Row key={s.id} s={s} />
              ))}
            </ul>
            <CreateTile />
          </>
        )}
      </section>
    </div>
  );
};
