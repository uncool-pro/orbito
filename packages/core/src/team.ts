/**
 * The team of an Orbito project, read from Claude Code's files: skills (`.claude/skills/<name>/SKILL.md`) and agents
 * (`.claude/agents/<name>.md`). Three layers, as the viewer's skills map draws them:
 * - Orbito (the lead, the main session) and the processes it runs (`process-*` skills, with a "## Steps" table);
 * - roles: the agents;
 * - competences: the skills each agent owns (its `skills:` list, or the skills its instructions name).
 */

import { parseProcessSteps } from './process-graph.ts';
import type { ProcessNext } from './process-graph.ts';

export type SkillInfo = { name: string; description: string };
export type AgentInfo = {
  name: string;
  description: string;
  model?: string;
  effort?: string;
  skills: string[];
  skillModels?: Record<string, { model: string; effort?: string }>;
};
export type ProcessStep = {
  /** The number as written in the table: `3`, or `3a` for a step that runs side by side with `3b`. */
  n: string;
  step: string;
  role: string;
  skill: string;
  output: string;
  gate: string;
  /** Steps numbered 3a, 3b share the group "3". */
  parallelGroup?: string;
  /** The gate sends the work back to this step when it is not passed (`↺ 2`). */
  loopTo?: string;
  /** The Next column: where the process goes after this step, one road or a choice (`process-graph.ts`). */
  next?: ProcessNext[];
};
/** `own` is set on a process the project wrote itself (a skill with `orbito-kind: process` that Orbito did not install). */
export type ProcessInfo = { name: string; description: string; steps: ProcessStep[]; own?: true };
/** The project's own skills and agents (not installed by Orbito): shown apart, never mixed into Orbito's team. */
export type OwnTeam = { skills: string[]; agents: AgentInfo[] };
/** A satellite as the skills map shows it: what it is and which skills and agents it brought. */
export type SatelliteInfo = {
  id: string;
  title: string;
  description: string;
  source: 'official' | 'local';
  skills: string[];
  agents: string[];
};
export type Team = {
  lead: { skills: string[] };
  /** The satellites on in the project (from 0.9.80); absent for a project not updated since. */
  satellites?: SatelliteInfo[];
  processes: ProcessInfo[];
  agents: AgentInfo[];
  skills: SkillInfo[];
  own?: OwnTeam;
  models?: 'optimal' | 'high';
  modelsSource?: 'env' | 'local' | 'team' | 'default';
};

/** What the files hold before they are linked. */
export type AgentSource = {
  name: string;
  description: string;
  model?: string;
  effort?: string;
  own?: boolean;
  skills?: string[];
  skillModels?: Record<string, { model: string; effort?: string }>;
  body: string;
};
/** `kind` is the skill's `orbito-kind` front matter, as written (`lead`, `process` or `competence`). */
export type SkillSource = SkillInfo & { body?: string; own?: boolean; kind?: string };

export type SkillKind = 'lead' | 'process' | 'competence';

/** Skills the main session uses itself (the lead); any competence no agent owns also stays with the lead. */
export const LEAD_SKILLS = ['orbito', 'orbito-workspace', 'project-kickoff', 'product-feedback'];

export const isProcess = (name: string) => name.startsWith('process-');

/** The `orbito-kind` values a skill may declare in its front matter (a flat key: the reader keeps one level only). */
export const SKILL_KINDS: SkillKind[] = ['lead', 'process', 'competence'];

/**
 * What a skill is in the team: what it says itself (`orbito-kind`), and for a skill that says nothing (older projects,
 * a team's own skill) what Orbito always inferred: the lead's names, the `process-` prefix, otherwise a competence.
 */
export const kindOf = (skill: { name: string; kind?: string }): SkillKind => {
  const said = skill.kind?.trim().toLowerCase();

  if (said && (SKILL_KINDS as string[]).includes(said)) return said as SkillKind;

  return LEAD_SKILLS.includes(skill.name) ? 'lead' : isProcess(skill.name) ? 'process' : 'competence';
};

/**
 * Reads the `---` front matter of a skill or agent file: `key: value` lines, folded continuation lines, and YAML lists
 * (`key:` followed by `  - item` lines, returned as a comma-separated value).
 */
export const parseFrontmatter = (text: string): { data: Record<string, string>; body: string } => {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);

  if (!m) return { data: {}, body: text };
  const data: Record<string, string> = {};
  let key: string | undefined;

  for (const line of m[1]!.split(/\r?\n/)) {
    const kv = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    const item = /^\s+-\s+(.*)$/.exec(line);

    if (kv) {
      key = kv[1]!;
      data[key] = kv[2]!.replace(/^[>|]-?\s*$/, '').replace(/^["']|["']$/g, '');
    } else if (key && item) {
      data[key] = `${data[key] ? `${data[key]}, ` : ''}${item[1]!.trim()}`;
    } else if (key && /^\s+\S/.test(line)) {
      // folded continuation of a long value
      data[key] = `${data[key] ? `${data[key]} ` : ''}${line.trim()}`;
    }
  }

  return { data, body: m[2]! };
};

/** A comma-separated front-matter value as a list. */
export const listOf = (value?: string): string[] | undefined =>
  value
    ? value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;

/** The part of a skill description that says what it is for, without the trigger list ("Use when …"). */
export const purposeOf = (description: string): string => `${description.split(/\.\s+Use\b/)[0]!.replace(/\.$/, '')}.`;

/** `text` as it stands inside a regular expression: a name such as `c++` or `a(b` matches itself and nothing else. */
const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The "## Steps" table of a process skill: `| # | Step | Role | Skill | Output | Gate |`, one row per step, as the skills
 * map shows it. The table is read by `parseProcessSteps` (`process-graph.ts`), the only reader of this table: steps
 * numbered `3a` and `3b` (side by side) are kept here as there, with the group in `parallelGroup`, and the loop marker
 * of a gate (`↺ 2`) in `loopTo`. A row that does not parse is left out.
 */
export const parseSteps = (body: string): ProcessStep[] => {
  const section = /##\s+Steps\s*\r?\n([\s\S]*?)(?:\r?\n##\s|$)/.exec(body)?.[1] ?? '';

  return parseProcessSteps(section).steps.map((s) => ({
    n: s.n,
    step: s.title,
    role: s.role,
    skill: s.skills.join(', '),
    output: s.output,
    gate: s.gate?.text ?? '',
    ...(s.parallelGroup ? { parallelGroup: s.parallelGroup } : {}),
    ...(s.loopTo ? { loopTo: s.loopTo } : {}),
    ...(s.next ? { next: s.next } : {}),
  }));
};

export const buildTeam = (skills: SkillSource[], agents: AgentSource[]): Team => {
  const names = new Set(skills.map((s) => s.name));
  const ownSkills = new Set(skills.filter((s) => s.own).map((s) => s.name));
  const kinds = new Map(skills.map((s) => [s.name, kindOf(s)]));
  const competence = (n: string) => names.has(n) && kinds.get(n) === 'competence';
  const all: AgentInfo[] = agents
    .map((a) => ({
      name: a.name,
      description: a.description,
      model: a.model,
      effort: a.effort,
      ...(a.skillModels && Object.keys(a.skillModels).length ? { skillModels: a.skillModels } : {}),
      // the agent's own `skills:` list when it has one; otherwise the skills its instructions name in backticks, or its
      // description names as a skill ("use only through the synthetic-usability skill")
      skills: (a.skills?.length
        ? a.skills
        : [
            ...new Set([
              ...[...a.body.matchAll(/`([a-z][\w-]*)`/g)].map((m) => m[1]!),
              ...[...names].filter((n) => new RegExp(`(^|[^\\w-])${literal(n)} skill\\b`).test(a.description)),
            ]),
          ]
      ).filter(competence),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const ownAgents = new Set(agents.filter((a) => a.own).map((a) => a.name));
  const linked = all.filter((a) => !ownAgents.has(a.name));
  const used = new Set(linked.flatMap((a) => a.skills));
  const lead = skills
    .map((s) => s.name)
    .filter((n) => !ownSkills.has(n) && kinds.get(n) !== 'process' && (kinds.get(n) === 'lead' || !used.has(n)));
  const own: OwnTeam = { skills: [...ownSkills].sort(), agents: all.filter((a) => ownAgents.has(a.name)) };
  // a team's own process is shown with Orbito's, marked as its own: it is the team's way of working, not a loose skill
  const processes = skills
    .filter((s) => kinds.get(s.name) === 'process')
    .map((s) => ({
      name: s.name,
      description: s.description,
      steps: parseSteps(s.body ?? ''),
      ...(s.own ? { own: true as const } : {}),
    }));

  return {
    lead: { skills: lead },
    processes,
    agents: linked,
    skills: skills.map(({ name, description }) => ({ name, description })).sort((a, b) => a.name.localeCompare(b.name)),
    ...(own.skills.length || own.agents.length ? { own } : {}),
  };
};
