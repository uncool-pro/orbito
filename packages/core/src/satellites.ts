/**
 * Satellites: the parts of Orbito's know-how a project switches on. Each is a folder with a `satellite.json` (read as
 * data, never run) and its `skills/<name>/SKILL.md` and `agents/<name>.md`. Orbito's own satellites ship in the Orbito
 * folder (`satellites/<id>/`); a team's own live in the project (`satellites/<id>/`, same shape). The orbit (`always`)
 * is always on.
 *
 * Two layers decide which are on. The team's shelf is in git: all the satellite folders, and the team's default choice
 * in `.orbito/satellites.json` (without that file every satellite is on, as before satellites existed). The personal
 * launch is local: `.orbito/local/satellites.json` adds satellites for one person, or turns off some the team chose,
 * and never reaches the team's commits. A satellite that is always on cannot be turned off by either.
 *
 * One scope says where something lives: `team` (in git, for everyone) or `local` (only on this computer, kept out of
 * git). A team's satellite folder can say `"scope": "local"`; whatever is on only because of the personal file is local
 * too. A team's satellite may `extend` one of Orbito's: its skills and agents are installed next to the parent's and
 * shown inside it, and it is on whenever the parent is.
 *
 * A group satellite (`members`) shows several satellites as one with moons ("Product Design": UX, UI).
 * It has no skills of its own: it is on when its members are. A satellite's `features` switch on parts of the interface
 * and are honoured only for Orbito's own satellites: a team's satellite is data, never code, and turns on nothing.
 * Pure: the callers read the files.
 */

import { PERSONAL_SATELLITES } from './personal.ts';

export const SATELLITE_FILE = 'satellite.json';
export const PROJECT_SATELLITES = '.orbito/satellites.json';

/** Where a satellite folder comes from: Orbito's own, or the project's (`satellites/<id>/`). */
export type SatelliteSource = 'official' | 'local';
/** Who made it, as the interface says it. */
export type SatelliteOrigin = 'official' | 'team';
/** Where it lives: committed with the team, or only on this computer. */
export type SatelliteScope = 'team' | 'local';

/**
 * What a satellite may switch on in the interface. `dev-mode`: the dev seat (code, measuring) of the board.
 * `rapid-mode`: the rapid prototype seat (the screens and their notes, no product process around them).
 */
export const SATELLITE_FEATURES = ['dev-mode', 'rapid-mode'] as const;
export type SatelliteFeature = (typeof SATELLITE_FEATURES)[number];

export type Satellite = {
  id: string;
  title: string;
  description: string;
  /** On in every project (the orbit). */
  always?: boolean;
  /** Other satellites this one cannot work without. */
  requires?: string[];
  /** A group: the satellites shown as its moons. A member is an ordinary satellite, in at most one group. */
  members?: string[];
  /** Parts of the interface this satellite switches on. Kept only for Orbito's own satellites. */
  features?: SatelliteFeature[];
  /** The official satellite this one extends (a team's satellite only). */
  extends?: string;
  /**
   * Orbito's satellites this one takes the place of: the team's own version of them (a team's satellite only, the
   * team's choice only). While it is on, the replaced ones are not installed and it may use their skill names.
   */
  replaces?: string[];
  /** `local`: never committed (a team's satellite only; needs `"schema": 2`). Absent means `team`. */
  scope?: 'local';
  source: SatelliteSource;
};

/** The team's choice, `.orbito/satellites.json`. */
export type SatelliteChoice = { satellites?: string[] };
/** One person's launch, `.orbito/local/satellites.json`: satellites added for them, and some of the team's turned off. */
export type SatellitePersonal = { satellites?: string[]; off?: string[] };

const ID = /^[a-z][a-z0-9-]{0,47}$/;
/**
 * The `satellite.json` layout this Orbito reads. New optional fields need no change (unknown fields are ignored); a
 * field an older Orbito must not ignore (say, a satellite that runs in an image of its own) raises it, so an older
 * Orbito refuses the satellite instead of installing half of it.
 */
const SATELLITE_SCHEMA = 2;
/**
 * Schema 2 is only for what an older Orbito must not ignore: `"scope": "local"`. An older Orbito that skipped it would
 * install the satellite and leave it where git would commit it. `extends` needs no bump: an older Orbito installs the
 * extension as an ordinary satellite, which is harmless. `replaces` needs schema 2: an older Orbito would put Orbito's
 * version back next to the team's own.
 */

const idList = (v: unknown): v is string[] => Array.isArray(v) && v.every((r) => typeof r === 'string');

/** A satellite manifest checked field by field; an error names the folder and what is wrong, a warning what was ignored. */
export const readSatellite = (
  value: unknown,
  folder: string,
  source: SatelliteSource,
): { satellite?: Satellite; error?: string; warnings?: string[] } => {
  const where = `satellite ${folder} (${source === 'official' ? "Orbito's" : "the project's"})`;

  if (!value || typeof value !== 'object' || Array.isArray(value))
    return { error: `${where}: satellite.json is not an object` };
  const v = value as Record<string, unknown>;

  if (v.schema !== undefined && !(Number.isInteger(v.schema) && (v.schema as number) >= 1))
    return { error: `${where}: "schema" must be a whole number from 1` };
  if (typeof v.schema === 'number' && v.schema > SATELLITE_SCHEMA)
    return {
      error: `${where}: made for a newer Orbito (satellite schema ${v.schema}, this Orbito reads up to ${SATELLITE_SCHEMA}): update Orbito first`,
    };
  if (typeof v.id !== 'string' || !ID.test(v.id))
    return { error: `${where}: "id" must be lowercase letters, digits and hyphens` };
  if (v.id !== folder) return { error: `${where}: "id" is "${v.id}", but the folder is ${folder}: they must match` };
  if (typeof v.title !== 'string' || !v.title.trim()) return { error: `${where}: "title" is missing` };
  if (v.requires !== undefined && !idList(v.requires))
    return { error: `${where}: "requires" must be a list of satellite ids` };
  if (v.members !== undefined) {
    if (!idList(v.members) || v.members.some((m) => !ID.test(m)))
      return { error: `${where}: "members" must be a list of satellite ids` };
    if (v.members.includes(v.id)) return { error: `${where}: a satellite cannot be a member of itself` };
    if (new Set(v.members).size !== v.members.length) return { error: `${where}: "members" names a satellite twice` };
  }
  if (v.features !== undefined && !idList(v.features))
    return { error: `${where}: "features" must be a list of feature names` };

  if (v.scope !== undefined && v.scope !== 'team' && v.scope !== 'local')
    return { error: `${where}: "scope" must be "team" or "local"` };
  if (v.extends !== undefined) {
    if (typeof v.extends !== 'string' || !ID.test(v.extends))
      return { error: `${where}: "extends" must be the id of one of Orbito's satellites` };
    if (source === 'official') return { error: `${where}: only a team's satellite can extend another` };
    if (v.extends === v.id) return { error: `${where}: a satellite cannot extend itself` };
    if (Array.isArray(v.members) && v.members.length)
      return { error: `${where}: an extension cannot be a group (it has "members")` };
  }
  if (v.replaces !== undefined) {
    if (!idList(v.replaces) || !v.replaces.length || v.replaces.some((r) => !ID.test(r)))
      return { error: `${where}: "replaces" must be a list of the ids of Orbito's satellites it takes the place of` };
    if (source === 'official') return { error: `${where}: only a team's satellite can replace one of Orbito's` };
    if (v.replaces.includes(v.id)) return { error: `${where}: a satellite cannot replace itself` };
    if (v.extends !== undefined)
      return { error: `${where}: a satellite either extends one of Orbito's or replaces it, not both` };
    if (Array.isArray(v.members) && v.members.length)
      return { error: `${where}: a group cannot replace a satellite: make one replacement per satellite` };
    if (v.scope === 'local')
      return {
        error: `${where}: a satellite that replaces one of Orbito's is the team's choice and cannot be local: remove "scope"`,
      };
    if (!(typeof v.schema === 'number' && v.schema >= 2))
      return {
        error: `${where}: "replaces" needs "schema": 2 next to it, so an older Orbito does not put Orbito's version back next to yours`,
      };
  }
  const warnings: string[] = [];
  const local = source === 'local' && v.scope === 'local';

  if (local && !(typeof v.schema === 'number' && v.schema >= 2))
    return {
      error: `${where}: "scope": "local" needs "schema": 2 next to it, so an older Orbito does not install it where git would commit it`,
    };
  if (source === 'official' && v.scope === 'local')
    warnings.push(`${where}: "scope" is ignored: Orbito's satellites are shared`);
  let features: SatelliteFeature[] = [];

  if (Array.isArray(v.features) && v.features.length) {
    if (source !== 'official')
      warnings.push(
        `${where}: "features" is ignored: a team's satellite is data and cannot switch on parts of the interface`,
      );
    else {
      const known = (v.features as string[]).filter((f): f is SatelliteFeature =>
        (SATELLITE_FEATURES as readonly string[]).includes(f),
      );
      const unknown = (v.features as string[]).filter((f) => !known.includes(f as SatelliteFeature));

      if (unknown.length)
        warnings.push(`${where}: the feature ${unknown.join(', ')} is not known to this Orbito: ignored`);
      features = [...new Set(known)];
    }
  }

  return {
    satellite: {
      id: v.id,
      title: v.title.trim(),
      description: typeof v.description === 'string' ? v.description : '',
      ...(v.always === true ? { always: true } : {}),
      ...(Array.isArray(v.requires) && v.requires.length ? { requires: v.requires as string[] } : {}),
      ...(Array.isArray(v.members) && v.members.length ? { members: v.members as string[] } : {}),
      ...(features.length ? { features } : {}),
      ...(typeof v.extends === 'string' ? { extends: v.extends } : {}),
      ...(Array.isArray(v.replaces) && v.replaces.length ? { replaces: [...new Set(v.replaces as string[])] } : {}),
      ...(local ? { scope: 'local' as const } : {}),
      source,
    },
    ...(warnings.length ? { warnings } : {}),
  };
};

/**
 * Satellites Orbito no longer ships, each with the satellite its skills went to. A project can still name one: in
 * `.orbito/satellites.json`, in the personal file, or in a team satellite's `extends`, `replaces`, `requires` or
 * `members`. None of that stops the board or the update; each is read as the note says and reported as a warning. The id
 * stays reserved: a team's satellite cannot take it.
 */
const RETIRED_SATELLITES: Readonly<Record<string, string>> = { requirements: 'ux-design' };
const successorOf = (id: string): string | undefined =>
  Object.hasOwn(RETIRED_SATELLITES, id) ? RETIRED_SATELLITES[id] : undefined;
const retiredWhy = (id: string) =>
  `${id} is not one of Orbito's satellites any more (its skills are part of ${successorOf(id)} now, and requirements stay in your tracker)`;

/** A team's satellite that names a retired one: read as the nearest thing that still exists, with a warning for each. */
const withoutRetired = (s: Satellite, warnings: string[]): Satellite => {
  const out = { ...s };
  const gone = (ids: string[] | undefined) => (ids ?? []).filter((id) => successorOf(id));
  const warn = (ids: string[], what: string, then: string) =>
    warnings.push(`satellite ${s.id} ${what} ${ids.join(', ')}, but ${retiredWhy(ids[0] as string)}: ${then}`);

  if (s.extends && successorOf(s.extends)) {
    out.extends = successorOf(s.extends);
    warn([s.extends], 'extends', `it extends ${out.extends} now (change "extends" in its satellite.json)`);
  }
  if (gone(s.replaces).length) {
    const rest = (s.replaces ?? []).filter((r) => !successorOf(r));

    warn(
      gone(s.replaces),
      'replaces',
      `nothing is replaced and it stays an ordinary satellite. A skill of it named like one that moved (user-stories, prototype-scope, value-proposition) needs another name, or its rules a LOCAL.md next to Orbito's skill`,
    );
    if (rest.length) out.replaces = rest;
    else delete out.replaces;
  }
  if (gone(s.requires).length) {
    warn(
      gone(s.requires),
      'needs',
      `it needs the satellite its skills went to (change "requires" in its satellite.json)`,
    );
    out.requires = [...new Set((s.requires ?? []).map((r) => successorOf(r) ?? r))];
  }
  if (gone(s.members).length) {
    const rest = (s.members ?? []).filter((m) => !successorOf(m));

    warn(gone(s.members), 'lists', 'left out of the group');
    if (rest.length) out.members = rest;
    else delete out.members;
  }

  return out;
};

export type SatelliteGroup = { id: string; members: string[]; on: boolean };
export type SatelliteResolved = {
  /** Every satellite that exists, in a stable order (the orbit first, then Orbito's, then the project's). */
  all: Satellite[];
  /** The ones that are on. */
  on: Satellite[];
  /** The groups, and whether each is on (all its members are). */
  groups: SatelliteGroup[];
  /** On, or off, only because of this person's file. */
  personal: { on: string[]; off: string[] };
  /** The features switched on by the satellites that are on (Orbito's own, and those the team's versions replace). */
  features: SatelliteFeature[];
  /** Orbito's satellites the team replaced with its own version, each with the satellite that took its place. */
  replaced: Record<string, string>;
  errors: string[];
  warnings: string[];
};

/**
 * The satellites on in a project, in a stable order, and what is wrong with the choice. The team's choice and the
 * person's launch are merged here: always-on, plus the team's choice (everything when it made none), plus what the person
 * added, minus what the person turned off (never an always-on satellite). A project's satellite may not take the id of
 * one of Orbito's. A mistake in the person's own file is a warning, not an error: it must not stop the team's update.
 */
export const resolveSatellites = ({
  official,
  local = [],
  choice,
  personal,
}: {
  official: Satellite[];
  local?: Satellite[];
  choice?: SatelliteChoice | null;
  personal?: SatellitePersonal | null;
}): SatelliteResolved => {
  const errors: string[] = [];
  const warnings: string[] = [];
  const known = new Map<string, Satellite>();

  for (const s of official) known.set(s.id, s);
  for (const s of local) {
    if (known.has(s.id))
      errors.push(`the project's satellite ${s.id} has the id of one of Orbito's: rename its folder and id`);
    else if (successorOf(s.id))
      errors.push(`the project's satellite ${s.id} has the id of a satellite Orbito retired: rename its folder and id`);
    else known.set(s.id, withoutRetired(s, warnings));
  }

  // groups: members exist, are not groups themselves, and belong to one group at most
  const groupOf = new Map<string, string>();

  for (const g of known.values()) {
    for (const m of g.members ?? []) {
      const member = known.get(m);

      if (!member) errors.push(`satellite ${g.id} names ${m} as a member, but there is no satellite with that id`);
      else if (member.members?.length)
        errors.push(`satellite ${g.id} names ${m} as a member, but ${m} is a group itself`);
      else if (groupOf.has(m)) errors.push(`satellite ${m} is a member of two groups, ${groupOf.get(m)} and ${g.id}`);
      else groupOf.set(m, g.id);
    }
  }
  // extensions: a team's satellite that extends one of Orbito's (not a group, not an extension itself)
  const parentOf = new Map<string, string>();

  for (const e of known.values()) {
    if (!e.extends) continue;
    const parent = known.get(e.extends);

    if (!parent) errors.push(`satellite ${e.id} extends ${e.extends}, but there is no satellite with that id`);
    else if (parent.source !== 'official')
      errors.push(
        `satellite ${e.id} extends ${parent.id}, which is not one of Orbito's: only Orbito's satellites can be extended`,
      );
    else if (parent.members?.length)
      errors.push(`satellite ${e.id} extends ${parent.id}, which is a group: extend one of its members`);
    else parentOf.set(e.id, parent.id);
  }
  const isGroup = (id: string) => !!known.get(id)?.members?.length;
  const membersOf = (id: string) => (known.get(id)?.members ?? []).filter((m) => known.has(m));
  /** A group's id stands for its members. */
  const expand = (ids: Iterable<string>) => {
    const out = new Set<string>();

    for (const id of ids) {
      if (isGroup(id)) for (const m of membersOf(id)) out.add(m);
      else out.add(id);
    }

    return out;
  };
  /** The groups follow their members: a group is on exactly when all its members are. */
  const withGroups = (wanted: Set<string>) => {
    // an extension is on whenever its parent is, and only then
    for (const [e, parent] of parentOf) {
      if (wanted.has(parent)) wanted.add(e);
      else wanted.delete(e);
    }

    for (const s of known.values()) {
      if (!isGroup(s.id)) continue;
      const members = membersOf(s.id);

      if (members.length && members.every((m) => wanted.has(m))) wanted.add(s.id);
      else wanted.delete(s.id);
    }

    return wanted;
  };
  const alwaysOn = new Set<string>();

  for (const s of known.values()) if (s.always) alwaysOn.add(s.id);
  for (const id of [...alwaysOn]) if (isGroup(id)) for (const m of membersOf(id)) alwaysOn.add(m);

  // the team's choice
  const chosen = choice?.satellites;
  const team = new Set<string>(alwaysOn);

  if (!chosen) for (const s of known.values()) team.add(s.id);
  for (const id of chosen ?? []) {
    if (known.has(id)) team.add(id);
    else if (successorOf(id))
      warnings.push(
        `${PROJECT_SATELLITES} names ${id}, but ${retiredWhy(id)}: ignored, take it out of the list (${successorOf(id)} is always on)`,
      );
    else errors.push(`${PROJECT_SATELLITES} names ${id}, but there is no satellite with that id`);
  }
  // a satellite of the team's own folder marked local is not the team's: it is on for this person only
  for (const s of known.values()) if (s.scope === 'local' && !parentOf.has(s.id)) team.delete(s.id);
  const teamOn = withGroups(expand(team));
  const localOnes = [...known.values()].filter((s) => s.scope === 'local' && !parentOf.has(s.id));

  // the person's launch on top of it
  const wanted = new Set(teamOn);

  for (const s of localOnes) wanted.add(s.id);
  for (const id of personal?.satellites ?? []) {
    if (known.has(id)) for (const m of expand([id])) wanted.add(m);
    else if (successorOf(id))
      warnings.push(`${PERSONAL_SATELLITES} names ${id}, but ${retiredWhy(id)}: ignored, take it out of the file`);
    else warnings.push(`${PERSONAL_SATELLITES} names ${id}, but there is no satellite with that id: ignored`);
  }
  for (const id of personal?.off ?? []) {
    if (!known.has(id) && successorOf(id))
      warnings.push(`${PERSONAL_SATELLITES} turns off ${id}, but ${retiredWhy(id)}: ignored, take it out of the file`);
    else if (!known.has(id))
      warnings.push(`${PERSONAL_SATELLITES} turns off ${id}, but there is no satellite with that id: ignored`);
    else if (alwaysOn.has(id)) warnings.push(`${PERSONAL_SATELLITES} turns off ${id}, which is always on: ignored`);
    else if (known.get(id)?.replaces?.length && teamOn.has(id))
      warnings.push(
        `${PERSONAL_SATELLITES} turns off ${id}, your team's version of ${known.get(id)?.replaces?.join(', ')}: ignored (the team chooses which version it works with, in ${PROJECT_SATELLITES})`,
      );
    else for (const m of expand([id])) if (!alwaysOn.has(m)) wanted.delete(m);
  }
  withGroups(wanted);

  // the team's own version of one of Orbito's satellites: while the team has it on, it takes that satellite's place. The
  // replaced one is not installed (the AI never sees two versions of a role) and the role stays, in the team's version
  const replaced: Record<string, string> = {};
  const claimed = new Map<string, string>();

  for (const s of known.values()) {
    for (const t of s.replaces ?? []) {
      const target = known.get(t);

      if (!target) errors.push(`satellite ${s.id} replaces ${t}, but there is no satellite with that id`);
      else if (target.source !== 'official')
        errors.push(`satellite ${s.id} replaces ${t}, which is not one of Orbito's: change that satellite itself`);
      else if (isGroup(t))
        errors.push(`satellite ${s.id} replaces ${t}, which is a group: replace its members one by one`);
      else if (target.always && !groupOf.has(t))
        errors.push(
          `satellite ${s.id} replaces ${t}, which is Orbito itself: add your team's rules in a LOCAL.md instead`,
        );
      else if (claimed.has(t))
        errors.push(`${t} is replaced by two satellites, ${claimed.get(t)} and ${s.id}: keep one`);
      else {
        claimed.set(t, s.id);
        if (!wanted.has(s.id)) continue;
        if (!teamOn.has(s.id)) {
          warnings.push(
            `satellite ${s.id} replaces ${t}, but it is on only for you: a replacement is the team's choice, in ${PROJECT_SATELLITES}; ignored`,
          );
          wanted.delete(s.id);
        } else replaced[t] = s.id;
      }
    }
  }
  for (const t of Object.keys(replaced)) wanted.delete(t);
  for (const [e, parent] of parentOf) {
    if (!replaced[parent] || !wanted.has(e)) continue;
    wanted.delete(e);
    warnings.push(
      `satellite ${e} extends ${parent}, which your team replaced with ${replaced[parent]}: put what it adds into ${replaced[parent]}`,
    );
  }
  // a group stays on when a member is there in the team's version
  for (const g of known.values()) {
    if (!isGroup(g.id)) continue;
    const members = membersOf(g.id);

    if (members.length && members.every((m) => wanted.has(m) || (replaced[m] && wanted.has(replaced[m]))))
      wanted.add(g.id);
  }

  const rank = (s: Satellite) => (s.always ? 0 : s.source === 'official' ? 1 : 2);
  const all = [...known.values()].sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
  const on = all.filter((s) => wanted.has(s.id));

  for (const s of on) {
    for (const r of s.requires ?? []) {
      if (!wanted.has(r) && !(replaced[r] && wanted.has(replaced[r])))
        errors.push(
          !known.has(r)
            ? `satellite ${s.id} needs ${r}, which does not exist`
            : teamOn.has(r)
              ? `satellite ${s.id} needs ${r}, which you turned off in ${PERSONAL_SATELLITES}: turn it on or turn ${s.id} off too`
              : `satellite ${s.id} needs ${r}: add "${r}" to ${PROJECT_SATELLITES}`,
        );
    }
  }
  // the parts of the interface stay with the role: a replaced satellite's features come with its replacement
  const features = [
    ...new Set(
      [
        ...on.filter((s) => s.source === 'official'),
        ...Object.keys(replaced).map((t) => known.get(t) as Satellite),
      ].flatMap((s) => s.features ?? []),
    ),
  ];

  return {
    all,
    on,
    groups: all.filter((s) => isGroup(s.id)).map((s) => ({ id: s.id, members: membersOf(s.id), on: wanted.has(s.id) })),
    personal: {
      on: all.filter((s) => wanted.has(s.id) && !teamOn.has(s.id)).map((s) => s.id),
      off: all.filter((s) => !wanted.has(s.id) && teamOn.has(s.id) && !replaced[s.id]).map((s) => s.id),
    },
    features,
    replaced,
    errors,
    warnings,
  };
};

/** A skill or an agent as the interface shows it. */
export type SatelliteItem = {
  name: string;
  /** Who made it: Orbito, or the team (an extension's, or the team's own satellite's). */
  origin: SatelliteOrigin;
  /** Where it lives: with the team in git, or only on this computer. */
  scope: SatelliteScope;
  /** Orbito's items: as shipped, changed by the team, or with a newer version from Orbito waiting. */
  state?: 'official' | 'customised' | 'update-available';
  /** The team keeps its own rules for this skill (`LOCAL.md` next to it). */
  rules?: true;
  /** The extension it comes from, when it is shown inside the official satellite it extends. */
  from?: string;
};
/** What a satellite brings, for the interface: roles are its agents, processes its skills named `process-*`. */
export type SatelliteCounts = { roles: number; skills: number; processes: number };

/**
 * A satellite as the interface shows it (the `satellites` list of the virtual project): plain data, nothing to run.
 * A group's counts and items are those of its members; an official satellite's include its extensions'.
 */
export type SatelliteView = {
  id: string;
  title: string;
  description: string;
  /** Where the folder comes from. */
  source: SatelliteSource;
  /** Who made it. */
  origin: SatelliteOrigin;
  /** Where it lives for this person: `local` when its folder says so or when only their personal file turns it on. */
  scope: SatelliteScope;
  always: boolean;
  /** The ids of its moons, when this is a group. */
  members?: string[];
  /** The group this satellite belongs to. */
  group?: string;
  /** The official satellite this one extends: the interface shows it inside that one. */
  extends?: string;
  /** The extensions of this official satellite (their items are in its lists, marked `from`). */
  extensions?: string[];
  /** Orbito's satellites this team's satellite takes the place of. */
  replaces?: string[];
  /** One of Orbito's, replaced in this project by the team's own version: that satellite's id. */
  replacedBy?: string;
  /** Parts of the interface it switches on (Orbito's own satellites only). */
  features: SatelliteFeature[];
  /** On for this person: the team's choice and the personal launch together. */
  on: boolean;
  /** Set when only this person's file made it on (`on`) or off (`off`). */
  personal?: 'on' | 'off';
  /** `on-its-way`: chosen in the files, but not installed yet (the next update brings it). */
  state: 'on' | 'off' | 'on-its-way';
  skills: SatelliteItem[];
  agents: SatelliteItem[];
  counts: SatelliteCounts;
};

const countOf = (skills: SatelliteItem[], agents: SatelliteItem[]): SatelliteCounts => ({
  roles: agents.length,
  skills: skills.filter((i) => !i.name.startsWith('process-')).length,
  processes: skills.filter((i) => i.name.startsWith('process-')).length,
});

/**
 * The satellites for the interface. `installed` is the ids in `.orbito/managed.json`; without a list (a project not
 * updated since it existed, or the tool's own repository) nothing is "on its way". `contents` is what each satellite
 * folder holds; `stateOf` says how an official item stands (read from the fingerprints in `.orbito/managed.json`).
 */
export const satelliteViews = ({
  resolved,
  installed,
  contents,
  stateOf,
}: {
  resolved: SatelliteResolved;
  installed?: ReadonlySet<string> | null;
  contents: Record<string, { skills: string[]; agents: string[] }>;
  stateOf?: (kind: 'skill' | 'agent', name: string) => { state?: SatelliteItem['state']; rules?: boolean };
}): SatelliteView[] => {
  const on = new Set(resolved.on.map((s) => s.id));
  const groupOf = new Map<string, string>();
  const byId = new Map(resolved.all.map((s) => [s.id, s]));

  for (const g of resolved.groups) for (const m of g.members) groupOf.set(m, g.id);
  const waiting = (id: string) => on.has(id) && !!installed && !installed.has(id);
  const scopeOf = (s: Satellite): SatelliteScope =>
    s.scope === 'local' || resolved.personal.on.includes(s.id) ? 'local' : 'team';
  const originOf = (s: Satellite): SatelliteOrigin => (s.source === 'official' ? 'official' : 'team');
  const itemsOf = (s: Satellite, from?: string) => {
    const mine = contents[s.id] ?? { skills: [], agents: [] };
    const item =
      (kind: 'skill' | 'agent') =>
      (name: string): SatelliteItem => {
        const known = s.source === 'official' ? stateOf?.(kind, name) : undefined;

        return {
          name,
          origin: originOf(s),
          scope: scopeOf(s),
          ...(s.source === 'official' ? { state: known?.state ?? 'official' } : {}),
          ...(known?.rules ? { rules: true as const } : {}),
          ...(from ? { from } : {}),
        };
      };

    return { skills: mine.skills.map(item('skill')), agents: mine.agents.map(item('agent')) };
  };
  const extensionsOf = (id: string) =>
    resolved.all.filter((e) => e.extends === id && byId.get(id)?.source === 'official');

  return resolved.all.map((s) => {
    const members = resolved.groups.find((g) => g.id === s.id)?.members;
    // a group shows its members' items; an official satellite shows the items of its extensions inside its own
    const parts = (members ?? []).flatMap((m) => {
      const member = byId.get(m) as Satellite;

      return [itemsOf(member), ...extensionsOf(m).map((e) => itemsOf(e, e.id))];
    });
    const own = itemsOf(s);
    const inside = extensionsOf(s.id).map((e) => itemsOf(e, e.id));
    const all = [own, ...inside, ...parts];
    const skills = all.flatMap((p) => p.skills);
    const agents = all.flatMap((p) => p.agents);
    const extensions = extensionsOf(s.id).map((e) => e.id);
    const personal = resolved.personal.on.includes(s.id)
      ? 'on'
      : resolved.personal.off.includes(s.id)
        ? 'off'
        : undefined;
    const ids = [s.id, ...(members ?? []), ...extensions];

    return {
      id: s.id,
      title: s.title,
      description: s.description,
      source: s.source,
      origin: originOf(s),
      scope: scopeOf(s),
      always: !!s.always,
      ...(members ? { members } : {}),
      ...(groupOf.has(s.id) ? { group: groupOf.get(s.id) as string } : {}),
      ...(s.extends ? { extends: s.extends } : {}),
      ...(extensions.length ? { extensions } : {}),
      ...(s.replaces ? { replaces: s.replaces } : {}),
      ...(resolved.replaced[s.id] ? { replacedBy: resolved.replaced[s.id] } : {}),
      features: s.source === 'official' ? (s.features ?? []) : [],
      on: on.has(s.id),
      ...(personal ? { personal } : {}),
      state: !on.has(s.id) ? 'off' : ids.some(waiting) ? 'on-its-way' : 'on',
      skills,
      agents,
      counts: countOf(skills, agents),
    };
  });
};

/** The interface features that are switched on, from the list the project module carries. */
export const activeFeatures = (satellites: readonly SatelliteView[]): SatelliteFeature[] => [
  ...new Set(satellites.filter((s) => (s.on || s.replacedBy) && s.source === 'official').flatMap((s) => s.features)),
];
