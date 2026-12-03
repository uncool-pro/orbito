import { useViewer } from '../app/context';
import { Icon } from '../app/icons';
import { SATELLITES_HASH } from '../app/routes';
import { useT } from '../i18n';
import { humanName, itemTags } from './model';
import type { ItemTag, Profile, ProfileProcess, ProfileRole, ProfileSection, ProfileSkill } from './model';
import { countsLine, progressOf } from './model';
import { Disc, OnItsWay, OriginBadges } from './parts';
import { SatelliteSwitch, useLaunch } from './SatelliteSwitch';

const Tags = ({ item }: { item: ProfileSkill['item'] }) => {
  const t = useT();
  const label = (tag: ItemTag, from?: string) =>
    ({
      official: t.tagOfficial,
      rules: t.tagRules,
      update: t.tagUpdate,
      team: from ? t.tagFrom(from) : t.tagTeam,
      local: t.tagLocal,
    })[tag];

  return (
    <span className="pd-tags">
      {itemTags(item).map(({ tag, from }) => (
        <span key={tag} className={`pd-tag is-${tag}`}>
          {label(tag, from)}
        </span>
      ))}
    </span>
  );
};

const SkillRow = ({ skill }: { skill: ProfileSkill }) => (
  <li className="pd-item">
    <div>
      <code>{skill.item.name}</code>
      {skill.purpose && <p>{skill.purpose}</p>}
    </div>
    <Tags item={skill.item} />
  </li>
);

const Role = ({ role }: { role: ProfileRole }) => (
  <article className="pd-role">
    <header>
      <b className="pd-role__name">{humanName(role.item.name)}</b>
      <code>{role.item.name}</code>
      {role.model && (
        <span className="pd-role__model">
          {role.model}
          {role.effort ? ` · ${role.effort}` : ''}
        </span>
      )}
      <Tags item={role.item} />
    </header>
    {role.description && <p>{role.description}</p>}
    {role.skills.length > 0 && (
      <ul className="pd-items">
        {role.skills.map((s) => (
          <SkillRow key={s.item.name} skill={s} />
        ))}
      </ul>
    )}
  </article>
);

const Section = ({ section, titled }: { section: ProfileSection; titled: boolean }) => {
  const t = useT();
  const empty = section.roles.length === 0 && section.skills.length === 0;

  return (
    <section className="pd-prof__section" data-section={section.id}>
      {titled && <h2>{section.title}</h2>}
      {empty && <p className="pd-prof__none">{t.satelliteHasNothing}</p>}
      {section.roles.map((r) => (
        <Role key={r.item.name} role={r} />
      ))}
      {section.skills.length > 0 && (
        <article className="pd-role">
          <header>
            <b className="pd-role__name">{t.skillsOfSatellite}</b>
          </header>
          <ul className="pd-items">
            {section.skills.map((s) => (
              <SkillRow key={s.item.name} skill={s} />
            ))}
          </ul>
        </article>
      )}
    </section>
  );
};

const Process = ({ p, roles }: { p: ProfileProcess; roles: Set<string> }) => {
  const t = useT();
  const { processState } = useViewer();
  // the project's progress, only on the process it follows: done steps get a tick, the current one stands out
  const progress = progressOf(p, processState);

  return (
    <article className={`pd-role pd-proc${progress ? ' is-followed' : ''}`}>
      <header>
        <b className="pd-role__name">{humanName(p.name)}</b>
        <code>{p.name}</code>
        {progress && <i className="pd-tag is-rules">{t.processFollowed}</i>}
      </header>
      {p.steps.length > 0 && (
        <ol className="pd-proc__steps">
          {p.steps.map((s) => {
            const status = progress?.[s.n.toLowerCase()];

            return (
              <li
                key={s.n}
                className={status ? `is-${status}` : undefined}
                aria-current={status === 'current' ? 'step' : undefined}
              >
                <span className="pd-proc__n">{status === 'done' ? <Icon name="check" size={12} /> : s.n}</span>
                <span>
                  <b>{s.step}</b>
                  <i className={`pd-tag${roles.has(s.role) ? ' is-official' : ''}`}>{humanName(s.role)}</i>
                  <code>{s.skill}</code>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </article>
  );
};

/**
 * The profile of one satellite (`#/satellites/<id>`): what it is, and what it brings: a section for each moon of a group, with
 * its roles and their skills, then the processes it takes part in. The orbit on the left half stays and marks this one.
 */
export const SatelliteProfile = ({ profile }: { profile: Profile }) => {
  const t = useT();
  const { satellites } = useViewer();
  const s = profile.satellite;
  const launch = useLaunch(s);
  const counts = countsLine(s.counts, { roles: t.rolesN, skills: t.skillsN, processes: t.processesN });
  const roles = new Set(profile.sections.flatMap((x) => x.roles.map((r) => r.item.name)));
  const extensions = (s.extensions ?? []).map((e) => satellites?.find((x) => x.id === e)?.title ?? e);

  return (
    <div className="pd-prof" data-profile={s.id}>
      <a className="pd-sats__back" href={SATELLITES_HASH}>
        <Icon name="chevron-left" size={16} />
        {t.backToSatellites}
      </a>
      <header className="pd-prof__head">
        <Disc s={s} large />
        <div className="pd-prof__title">
          <h1>{s.title}</h1>
          <code>{s.id}</code>
        </div>
        <div className="pd-sat__side">
          {s.always && <span className="pd-sat__state">{t.alwaysOn}</span>}
          <SatelliteSwitch satellite={s} launch={launch} />
        </div>
      </header>
      {launch.error && (
        <p className="pd-sat__error" role="alert">
          {t.switchFailed}: {launch.error}
        </p>
      )}
      <p className="pd-prof__text">{s.description}</p>
      <div className="pd-prof__badges">
        <span className="pd-sat-badge">{s.origin === 'official' ? t.officialBadge : t.originTeam}</span>
        <OriginBadges s={{ ...s, origin: 'official' }} />
        <span className={`pd-sat-badge is-${s.state}`}>
          {s.state === 'on' ? t.stateOn : s.state === 'off' ? t.stateOff : t.stateOnItsWay}
        </span>
        {counts && <span className="pd-sat-badge">{counts}</span>}
        {extensions.length > 0 && <span className="pd-sat-badge is-team">{`+ ${extensions.join(', ')}`}</span>}
      </div>
      {s.state === 'on-its-way' && <OnItsWay id={s.id} />}

      {profile.sections.map((section) => (
        <Section key={section.id} section={section} titled={profile.group} />
      ))}

      {profile.processes.length > 0 && (
        <section className="pd-prof__section" data-section="processes">
          <h2>{t.processesOfSatellite}</h2>
          <p className="pd-prof__lead">{t.processesOfSatelliteLead}</p>
          {profile.processes.map((p) => (
            <Process key={p.name} p={p} roles={roles} />
          ))}
        </section>
      )}
    </div>
  );
};
