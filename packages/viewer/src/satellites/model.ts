/**
 * What the satellites page shows, worked out from the project's data. Pure: no React, no DOM, so each rule has a test.
 * A group counts once (its moons are not rows and not satellites of their own), and so do extensions (they show inside
 * the official satellite they extend). The orbit is not a peer of the others: it is the line above the list.
 */
import { gateOf, processGraph, processProgress, progressBelongsTo, purposeOf } from '@uncool-pro/orbito-core';
import type {
  GraphStep,
  ProcessInfo,
  ProcessProgress,
  ProcessStep,
  SatelliteCounts,
  SatelliteItem,
  SatelliteView,
  StepStatus,
  Team,
} from '@uncool-pro/orbito-core';

/** The satellite that is Orbito itself. */
export const ORBIT_ID = 'orbit';

/** A satellite that has a place of its own on the page: not a moon of a group, not an extension of another. */
export const isTopLevel = (s: SatelliteView) => !s.group && !s.extends;

export type OrbitStats = { satellites: number; roles: number; skills: number; processes: number };

/**
 * The numbers above the orbit: the satellites that are on for this person (the orbit itself not counted), and what the
 * AI works by in total (the orbit's roles, skills and processes included). A group's counts already hold its moons'.
 */
export const orbitStats = (all: readonly SatelliteView[]): OrbitStats => {
  const on = all.filter((s) => isTopLevel(s) && s.on);

  return {
    satellites: on.filter((s) => s.id !== ORBIT_ID).length,
    roles: on.reduce((n, s) => n + s.counts.roles, 0),
    skills: on.reduce((n, s) => n + s.counts.skills, 0),
    processes: on.reduce((n, s) => n + s.counts.processes, 0),
  };
};

/** The rows of the list: groups first (Product Design), then the others in the order the data has them. */
export const listRows = (all: readonly SatelliteView[]): SatelliteView[] => {
  const rows = all.filter((s) => isTopLevel(s) && s.id !== ORBIT_ID);

  return [...rows.filter((s) => s.members?.length), ...rows.filter((s) => !s.members?.length)];
};

export const orbitOf = (all: readonly SatelliteView[]) => all.find((s) => s.id === ORBIT_ID);

/**
 * The hue of a satellite: its identity, never its state (state is the line, the dashes and the dimming). The planet in
 * the middle keeps Orbito's own violet and indigo; the satellites are colourful on purpose (Jakub, 3.12.2026), warm
 * colours included, but never the Uncool logo's mint or plum. Orbito's own satellites have fixed hues; a team's
 * satellite gets one of six team hues worked out from its id, so it is always the same one and nothing new is needed in
 * `satellite.json`. A moon and an extension take the hue of the satellite they belong to. The colours themselves are
 * tokens in `styles/base.css`.
 */
export type Hue = 'cyan' | 'red' | 'lavender' | 'blue' | 'orange' | 'amber' | 'rose' | 'sky' | 'green';

// Rapid Prototyping is red, the fastest cars are (Jakub, 18.12.2026); Dev moved to blue for it
const OFFICIAL_HUES: Record<string, Hue> = {
  'product-design': 'cyan',
  'rapid-prototyping': 'red',
  dev: 'blue',
  research: 'lavender',
};
const TEAM_HUES: readonly Hue[] = ['orange', 'amber', 'rose', 'sky', 'green'];

export const hueOf = (s: Pick<SatelliteView, 'id' | 'origin' | 'group' | 'extends'>): Hue => {
  const owner = s.group ?? s.extends ?? s.id;
  const fixed = OFFICIAL_HUES[owner];
  if (fixed) return fixed;
  let h = 0;
  for (const ch of owner) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;

  return TEAM_HUES[h % TEAM_HUES.length]!;
};

export type OrbitSatellite = {
  id: string;
  title: string;
  hue: Hue;
  /** Tiny moons around it (a group: Product Design has two). */
  moons: number;
  /** Not on: drawn as a dashed ring at its place, only so a profile can show where the satellite would sit. */
  off?: true;
  /** On, but not installed yet: it waits further out on its way in, faint, with a dashed ring. */
  way?: true;
};

/** What the orbit picture draws: the satellites that are on, in the order of the list, with the moons of a group. */
export const graphicSatellites = (all: readonly SatelliteView[], profiled?: string): OrbitSatellite[] =>
  listRows(all)
    .filter((s) => s.on || s.id === profiled)
    .map((s) => ({
      id: s.id,
      title: s.title,
      hue: hueOf(s),
      moons: s.members?.length ?? 0,
      ...(s.on ? {} : { off: true as const }),
      ...(s.on && s.state === 'on-its-way' ? { way: true as const } : {}),
    }));

/** "3 roles · 13 skills · 1 process": what is zero is left out. */
export const countsLine = (
  c: SatelliteCounts,
  say: { roles: (n: number) => string; skills: (n: number) => string; processes: (n: number) => string },
) =>
  [c.roles && say.roles(c.roles), c.skills && say.skills(c.skills), c.processes && say.processes(c.processes)]
    .filter(Boolean)
    .join(' · ');

/** "ux-designer" → "UX designer", "process-new-product" → "New product". */
export const humanName = (name: string) =>
  name
    .replace(/^process-/, '')
    .split('-')
    .map((w, i) => (['ux', 'ui', 'ds'].includes(w) ? w.toUpperCase() : i === 0 ? w[0]!.toUpperCase() + w.slice(1) : w))
    .join(' ');

export type ItemTag = 'official' | 'rules' | 'update' | 'team' | 'local';

/**
 * The tags on a skill or an agent: Orbito's own shows "Official" until the team changes it ("Your team's rules": its
 * own `LOCAL.md`, or the skill itself changed), "New version" while a newer one waits; the team's own says "Your team".
 */
export const itemTags = (item: SatelliteItem): { tag: ItemTag; from?: string }[] => {
  const tags: { tag: ItemTag; from?: string }[] = [];

  if (item.rules || item.state === 'customised') tags.push({ tag: 'rules' });
  else if (item.origin === 'official' && item.state !== 'update-available') tags.push({ tag: 'official' });
  if (item.state === 'update-available') tags.push({ tag: 'update' });
  if (item.origin === 'team') tags.push({ tag: 'team', ...(item.from ? { from: item.from } : {}) });
  if (item.scope === 'local' && item.origin === 'team') tags.push({ tag: 'local' });

  return tags;
};

export type ProfileSkill = { item: SatelliteItem; purpose: string };
export type ProfileRole = {
  item: SatelliteItem;
  description: string;
  model?: string;
  effort?: string;
  /** The skills this role owns, among those of the section. */
  skills: ProfileSkill[];
};
/** One role's worth of a satellite: the agents of a satellite (or of one moon) and the skills nobody owns. */
export type ProfileSection = { id: string; title: string; roles: ProfileRole[]; skills: ProfileSkill[] };
export type ProfileProcess = { name: string; description: string; steps: ProcessStep[] };
export type Profile = {
  satellite: SatelliteView;
  group: boolean;
  sections: ProfileSection[];
  processes: ProfileProcess[];
};

const isProcessSkill = (name: string) => name.startsWith('process-');

const sectionOf = (s: SatelliteView, team: Team | null): ProfileSection => {
  const info = new Map((team?.skills ?? []).map((k) => [k.name, k.description]));
  const agentInfo = new Map((team?.agents ?? []).map((a) => [a.name, a]));
  const skills = s.skills.filter((k) => !isProcessSkill(k.name));
  const purpose = (k: SatelliteItem): ProfileSkill => ({
    item: k,
    purpose: info.get(k.name) ? purposeOf(info.get(k.name) as string) : '',
  });
  const taken = new Set<string>();
  const roles = s.agents.map((a): ProfileRole => {
    const known = agentInfo.get(a.name);
    const owned = skills.filter((k) => known?.skills.includes(k.name) && !taken.has(k.name));

    for (const k of owned) taken.add(k.name);

    return {
      item: a,
      description: known?.description ? purposeOf(known.description) : '',
      ...(known?.model ? { model: known.model } : {}),
      ...(known?.effort ? { effort: known.effort } : {}),
      skills: owned.map(purpose),
    };
  });

  return { id: s.id, title: s.title, roles, skills: skills.filter((k) => !taken.has(k.name)).map(purpose) };
};

/**
 * The processes a satellite takes part in: those it brings itself (a `process-*` skill, all their steps), and those where
 * one of its roles or skills works a step (only those steps). Processes are read from the team's skills, whose Steps
 * table says the role and skill of each step.
 */
export const processesOf = (s: SatelliteView, processes: readonly ProcessInfo[]): ProfileProcess[] => {
  const skills = new Set(s.skills.map((k) => k.name));
  const roles = new Set(s.agents.map((a) => a.name));
  const out: ProfileProcess[] = [];

  for (const p of processes) {
    const own = skills.has(p.name);
    const steps = own ? p.steps : p.steps.filter((x) => roles.has(x.role) || skills.has(x.skill));

    if (own || steps.length) out.push({ name: p.name, description: p.description, steps });
  }

  return out;
};

/** The profile of a satellite: a section per moon for a group, one section otherwise; `null` when there is no such satellite. */
export const profileOf = (id: string, all: readonly SatelliteView[], team: Team | null): Profile | null => {
  const satellite = all.find((s) => s.id === id);

  if (!satellite) return null;
  const moons = (satellite.members ?? []).flatMap((m) => all.find((s) => s.id === m) ?? []);
  const sections = (moons.length ? moons : [satellite]).map((s) => sectionOf(s, team));

  return { satellite, group: moons.length > 0, sections, processes: processesOf(satellite, team?.processes ?? []) };
};

/**
 * How far the project got in this process, from `.orbito/process.md`: the status of each step by its number, or `null`
 * when the file names another process (or none), so progress shows only on the process the project follows.
 */
export const progressOf = (p: ProfileProcess, processState: string | null): Record<string, StepStatus> | null => {
  const progress = processProgressOf(p, processState);

  return progress ? Object.fromEntries(Object.entries(progress.steps).map(([id, step]) => [id, step.status])) : null;
};

/** The steps of a process as the graph reads them (`process-graph.ts`), from what the skills map carries. */
export const graphStepsOf = (p: Pick<ProfileProcess, 'steps'>): GraphStep[] =>
  p.steps.map((s) => ({
    id: s.n.toLowerCase(),
    n: s.n,
    title: s.step,
    role: s.role,
    skills: s.skill ? [s.skill] : [],
    output: s.output,
    ...(gateOf(s.gate) ? { gate: gateOf(s.gate) } : {}),
    ...(s.parallelGroup ? { parallelGroup: s.parallelGroup } : {}),
    ...(s.loopTo ? { loopTo: s.loopTo } : {}),
    ...(s.next ? { next: s.next } : {}),
  }));

/** The project's progress in this process, with the roads taken; `null` when `.orbito/process.md` follows another one. */
export const processProgressOf = (p: ProfileProcess, processState: string | null): ProcessProgress | null => {
  if (!processState) return null;
  const progress = processProgress(processGraph(graphStepsOf(p)), processState);

  return progress.tracked && progressBelongsTo(progress, p.name) ? progress : null;
};
