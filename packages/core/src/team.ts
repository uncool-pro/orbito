/**
 * The team of an Orbito project, read from Claude Code's files: skills (`.claude/skills/<name>/SKILL.md`) and agents
 * (`.claude/agents/<name>.md`). Three layers, as the viewer's skills map draws them:
 * - Orbito (the lead, the main session) and the processes it runs (`process-*` skills, with a "## Steps" table);
 * - roles: the agents;
 * - competences: the skills each agent owns (its `skills:` list, or the skills its instructions name).
 */

export type SkillInfo = { name: string; description: string };
export type AgentInfo = {
  name: string;
  description: string;
  model?: string;
  effort?: string;
  skills: string[];
  skillModels?: Record<string, { model: string; effort?: string }>;
};
export type ProcessStep = { n: string; step: string; role: string; skill: string; output: string; gate: string };
export type ProcessInfo = { name: string; description: string; steps: ProcessStep[] };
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
  /** The satellites on in the project (from 0.9.71); absent for a project not updated since. */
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
export type SkillSource = SkillInfo & { body?: string; own?: boolean };

/** Skills the main session uses itself (the lead); any competence no agent owns also stays with the lead. */
export const LEAD_SKILLS = ['orbito', 'orbito-workspace', 'project-kickoff', 'product-feedback'];

export const isProcess = (name: string) => name.startsWith('process-');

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

const clean = (cell: string) => cell.replace(/\*\*|`/g, '').trim();

/** `text` as it stands inside a regular expression: a name such as `c++` or `a(b` matches itself and nothing else. */
const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The "## Steps" table of a process skill: `| # | Step | Role | Skill | Output | Gate |`. */
export const parseSteps = (body: string): ProcessStep[] => {
  const section = /##\s+Steps\s*\r?\n([\s\S]*?)(?:\r?\n##\s|$)/.exec(body)?.[1] ?? '';

  return section
    .split(/\r?\n/)
    .filter((l) => /^\|\s*\d+\s*\|/.test(l))
    .map((l) => {
      const [n = '', step = '', role = '', skill = '', output = '', gate = ''] = l.split('|').slice(1, -1).map(clean);

      return { n, step, role, skill, output, gate: gate === '—' ? '' : gate };
    });
};

export const buildTeam = (skills: SkillSource[], agents: AgentSource[]): Team => {
  const names = new Set(skills.map((s) => s.name));
  const ownSkills = new Set(skills.filter((s) => s.own).map((s) => s.name));
  const competence = (n: string) => names.has(n) && !LEAD_SKILLS.includes(n) && !isProcess(n);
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
    .filter((n) => !ownSkills.has(n) && !isProcess(n) && (LEAD_SKILLS.includes(n) || !used.has(n)));
  const own: OwnTeam = { skills: [...ownSkills].sort(), agents: all.filter((a) => ownAgents.has(a.name)) };
  const processes = skills
    .filter((s) => isProcess(s.name) && !s.own)
    .map((s) => ({ name: s.name, description: s.description, steps: parseSteps(s.body ?? '') }));

  return {
    lead: { skills: lead },
    processes,
    agents: linked,
    skills: skills.map(({ name, description }) => ({ name, description })).sort((a, b) => a.name.localeCompare(b.name)),
    ...(own.skills.length || own.agents.length ? { own } : {}),
  };
};
