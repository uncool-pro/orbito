/**
 * How the team's agents use models — a personal choice of each person, never a change to shared files.
 *
 * - Two profiles ship with Orbito in `agents/models.json` (copied to a project's `.orbito/models.json`):
 *   `optimal` — Opus medium for the work, Opus high for strategic decisions, Sonnet high (the floor) only for synthetic
 *   personas, run many at once, and for routine requested changes (the agent files carry the role's values);
 *   `high` — Opus everywhere, one effort step up, very high (`xhigh`) for strategic decisions.
 * - The mode in use is resolved per person, highest first: the `ORBITO_MODELS` environment variable →
 *   `.orbito/local/models.json` (personal, git-ignored) → `.orbito/settings.json` (the team's default, committed) → `optimal`.
 * - A competence can need more than the rest of its role's work: a `<role>/<skill>` entry (`ui-designer/look-and-feel`)
 *   overrides the role's values when the role is called for that competence.
 * - Agent files are never rewritten. Orbito (the main session) passes the profile's model and effort each time it
 *   calls an agent, which Claude Code applies over the agent file's own values.
 */

export type ModelMode = 'optimal' | 'high';
export const MODEL_MODES: ModelMode[] = ['optimal', 'high'];
export type ModelChoice = { model: string; effort?: string };
export type ModelProfiles = Record<ModelMode, Record<string, ModelChoice>>;
export type OrbitoSettings = { models?: ModelMode };
/** Where the mode in use comes from. */
export type ModeSource = 'env' | 'local' | 'team' | 'default';

export const isModelMode = (v: unknown): v is ModelMode => v === 'optimal' || v === 'high';

/** The mode in use for this person, and where it comes from. */
export const resolveMode = (sources: {
  env?: string;
  local?: OrbitoSettings;
  team?: OrbitoSettings;
}): { mode: ModelMode; source: ModeSource } => {
  if (isModelMode(sources.env)) return { mode: sources.env, source: 'env' };
  if (isModelMode(sources.local?.models)) return { mode: sources.local!.models!, source: 'local' };
  if (isModelMode(sources.team?.models)) return { mode: sources.team!.models!, source: 'team' };

  return { mode: 'optimal', source: 'default' };
};

/** What a person has chosen on this computer: their own mode (`.orbito/local/models.json`) and the one `ORBITO_MODELS` forces. */
export type ModeChoices = { personal?: ModelMode; env?: ModelMode };

/**
 * The mode in use from those choices and the team's default, the way the board works it out when the person flips the
 * switch: the same order as `resolveMode`, which is the only place that order is written.
 */
export const modeInUse = (choices: ModeChoices, teamDefault?: ModelMode): { mode: ModelMode; source: ModeSource } =>
  resolveMode({
    env: choices.env,
    local: { models: choices.personal },
    team: { models: teamDefault },
  });

/**
 * The model and effort of a role in a mode — for one of its competences when `skill` is given and the profile has an
 * entry for it; roles the profiles do not know (the project's own agents) get `undefined`.
 */
export const modelFor = (
  profiles: ModelProfiles | undefined,
  mode: ModelMode,
  role: string,
  skill?: string,
): ModelChoice | undefined => (skill ? profiles?.[mode]?.[`${role}/${skill}`] : undefined) ?? profiles?.[mode]?.[role];

/** The competences of a role that run on their own model and effort in a mode (`<role>/<skill>` entries). */
export const skillModels = (
  profiles: ModelProfiles | undefined,
  mode: ModelMode,
  role: string,
): Record<string, ModelChoice> =>
  Object.fromEntries(
    Object.entries(profiles?.[mode] ?? {})
      .filter(([key]) => key.startsWith(`${role}/`))
      .map(([key, choice]) => [key.slice(role.length + 1), choice]),
  );

/**
 * The agent tools Orbito knows the models of (`satellites/orbit/model-tools.json`). The profiles name Anthropic's tiers
 * (`opus` the strongest, `sonnet` the lighter one); a tool's entry says what each tier is there, whether effort can be
 * set per agent, and how the lead passes them. Model ids change often: the table carries the date it was checked.
 */
export type AgentTool = {
  name: string;
  /** An environment variable the tool sets for the commands it runs; absent when the tool sets none we can rely on. */
  detect?: string;
  /** Tier → the tool's model id; `inherit` means the agent runs on the model the person picked in the tool. */
  models: Record<string, string>;
  /** Whether the effort can be set per agent. */
  effort: boolean;
  /** How the lead gives an agent its model there, in one line. */
  how: string;
};
export type AgentTools = { checked?: string; tools: Record<string, AgentTool> };

/** The tool this command runs in: the one named (`--agent`, `ORBITO_AGENT`), else the first whose variable is set. */
export const agentToolIn = (
  tools: AgentTools | undefined,
  env: Record<string, string | undefined>,
  named?: string,
): string | undefined => {
  const all = tools?.tools ?? {};
  const asked = named ?? env.ORBITO_AGENT;

  if (asked) return asked in all ? asked : undefined;

  return Object.entries(all).find(([, t]) => t.detect && env[t.detect])?.[0];
};

/** A role's choice as one tool runs it: the tier turned into its model id, the effort kept only where it can be set. */
export const choiceIn = (choice: ModelChoice, tool: AgentTool | undefined): ModelChoice => {
  if (!tool) return choice;
  const model = tool.models[choice.model] ?? choice.model;

  return tool.effort && choice.effort ? { model, effort: choice.effort } : { model };
};
