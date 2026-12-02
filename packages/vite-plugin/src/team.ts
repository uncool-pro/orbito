// The team for the skills map: Orbito's agents and skills, read from their markdown files, grouped by satellite.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildTeam, listOf, modelFor, parseFrontmatter, resolveMode, skillModels } from '@uncool-pro/orbito-core';
import type {
  AgentSource,
  ModelProfiles,
  OrbitoSettings,
  SatelliteInfo,
  SkillSource,
  Team,
} from '@uncool-pro/orbito-core';

import { readJson } from './files.ts';

// the tool's folder, for telling what ships with Orbito from the project's own items
const TOOL_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

export type TeamDirs = {
  /** Folders holding skills (`<dir>/<name>/SKILL.md`) and agents (`<dir>/<name>.md`). */
  skills: string[];
  agents: string[];
  /** What to watch for changes. */
  watch: string[];
  /** The project's .claude/ folder (true) or the satellites of the tool repository, e.g. for the demo (false). */
  inProject: boolean;
  /** The satellites folder, when the team is read from it. */
  satellites?: string;
};

const subdirs = (dir: string) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
        .sort()
    : [];

/** Where the team lives: the project's .claude/ folder, or (in the tool repository, e.g. the demo) the satellites above. */
export const teamDirs = (root: string): TeamDirs | undefined => {
  if (existsSync(resolve(root, '.claude/skills'))) {
    const skills = resolve(root, '.claude/skills');
    const agents = resolve(root, '.claude/agents');

    return { skills: [skills], agents: [agents], watch: [skills, agents], inProject: true };
  }
  for (let dir = root, i = 0; i < 4; i++, dir = dirname(dir)) {
    const satellites = resolve(dir, 'satellites');

    if (existsSync(resolve(satellites, 'orbit', 'satellite.json'))) {
      const ids = subdirs(satellites);

      return {
        skills: ids.map((id) => resolve(satellites, id, 'skills')),
        agents: ids.map((id) => resolve(satellites, id, 'agents')),
        watch: [satellites],
        inProject: false,
        satellites,
      };
    }
  }

  return undefined;
};

/** The names of the skills and agents Orbito ships, in all its satellites. */
const shipped = (() => {
  let cache: { skills: Set<string>; agents: Set<string> } | undefined;

  return () => {
    if (cache) return cache;
    const root = resolve(TOOL_ROOT, 'satellites');
    const skills = new Set<string>();
    const agents = new Set<string>();

    for (const id of subdirs(root)) {
      for (const s of subdirs(resolve(root, id, 'skills'))) skills.add(s);
      if (existsSync(resolve(root, id, 'agents')))
        for (const f of readdirSync(resolve(root, id, 'agents')))
          if (f.endsWith('.md')) agents.add(f.replace(/\.md$/, ''));
    }
    cache = { skills, agents };

    return cache;
  };
})();

/** The satellites behind the team: from the project's list of what Orbito installed, or from the satellite folders. */
const readSatellites = (root: string, dirs: TeamDirs): SatelliteInfo[] | undefined => {
  if (dirs.inProject) {
    const installed = readJson<{ satellites?: Record<string, Omit<SatelliteInfo, 'id'>> }>(
      resolve(root, '.orbito/managed.json'),
      {},
    ).satellites;

    return installed ? Object.entries(installed).map(([id, s]) => ({ id, ...s })) : undefined;
  }
  if (!dirs.satellites) return undefined;

  return subdirs(dirs.satellites).flatMap((id) => {
    const dir = resolve(dirs.satellites as string, id);
    const meta = readJson<{ title?: string; description?: string } | null>(resolve(dir, 'satellite.json'), null);

    if (!meta) return [];
    const agents = existsSync(resolve(dir, 'agents'))
      ? readdirSync(resolve(dir, 'agents'))
          .filter((f) => f.endsWith('.md'))
          .map((f) => f.replace(/\.md$/, ''))
      : [];

    return [
      {
        id,
        title: meta.title ?? id,
        description: meta.description ?? '',
        source: 'official' as const,
        skills: subdirs(resolve(dir, 'skills')),
        agents,
      },
    ];
  });
};

/** Reads skills and agents from their markdown files (front matter + the skills each agent's instructions name). */
export const readTeam = (root: string): Team | null => {
  const dirs = teamDirs(root);

  if (!dirs) return null;
  // the project's own items: neither installed by Orbito (`.orbito/managed.json`) nor shipped with it
  const managed = readJson<{ items?: Record<string, string> }>(resolve(root, '.orbito/managed.json'), {}).items ?? {};
  const ownSkill = (name: string) =>
    dirs.inProject && !managed[`.claude/skills/${name}`] && !shipped().skills.has(name);
  const ownAgent = (name: string) =>
    dirs.inProject && !managed[`.claude/agents/${name}.md`] && !shipped().agents.has(name);
  const skills: SkillSource[] = dirs.skills.flatMap((dir) =>
    subdirs(dir)
      .filter((name) => existsSync(resolve(dir, name, 'SKILL.md')))
      .map((name) => {
        const { data, body } = parseFrontmatter(readFileSync(resolve(dir, name, 'SKILL.md'), 'utf8'));

        return {
          name: data.name || name,
          description: data.description || '',
          body,
          own: ownSkill(name),
          kind: data['orbito-kind'],
        };
      }),
  );
  const agents: AgentSource[] = dirs.agents.flatMap((dir) =>
    (existsSync(dir) ? readdirSync(dir) : [])
      .filter((f) => f.endsWith('.md'))
      .map((f) => {
        const { data, body } = parseFrontmatter(readFileSync(resolve(dir, f), 'utf8'));

        return {
          name: data.name || f.replace(/\.md$/, ''),
          description: data.description || '',
          model: data.model,
          effort: data.effort,
          skills: listOf(data.skills),
          body,
          own: ownAgent(f.replace(/\.md$/, '')),
        };
      }),
  );

  // the model mode of the person running the viewer: environment → personal settings → the team's default
  const { mode, source } = resolveMode({
    env: process.env.ORBITO_MODELS,
    local: readJson<OrbitoSettings>(resolve(root, '.orbito/settings.local.json'), {}),
    team: readJson<OrbitoSettings>(resolve(root, '.orbito/settings.json'), {}),
  });
  const profiles =
    readJson<ModelProfiles | undefined>(resolve(root, '.orbito/models.json'), undefined) ??
    readJson<ModelProfiles | undefined>(resolve(TOOL_ROOT, 'satellites/orbit/models.json'), undefined);
  // each agent as Orbito will call it in this mode (the profile wins over the agent file's own values)
  const inMode = agents.map((a) => ({
    ...a,
    ...(modelFor(profiles, mode, a.name) ?? {}),
    skillModels: skillModels(profiles, mode, a.name),
  }));
  const satellites = readSatellites(root, dirs);

  return { ...buildTeam(skills, inMode), ...(satellites ? { satellites } : {}), models: mode, modelsSource: source };
};
