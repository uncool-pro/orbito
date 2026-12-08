import type { Role } from './settings.ts';

/**
 * What a feature (a flow) carries in `.orbito/status.json`, under `flow:<page>/<flow>`: a work status and a handover
 * stage, independent of each other. The tool owns the lists; a project's team turns each on in its settings
 * (`workStatus`, `handoverStages`), and with both off the board shows neither. Nothing is assumed for a feature that has
 * no entry: there is no default status.
 */
/** The file that holds the statuses, stages and decisions on changes. */
export const STATUS_PATH = '.orbito/status.json';

export const STATUSES = ['todo', 'wip', 'review', 'changes', 'approved', 'onHold', 'dropped'] as const;
export type Status = (typeof STATUSES)[number];

/** Where a feature is in the handover from one role to the next. A handover, not progress. */
export const STAGES = ['requirements', 'ux', 'ui', 'ready'] as const;
export type Stage = (typeof STAGES)[number];

/** Whose stage each is: Requirements are the PM's, UX the UX designer's, UI the UI designer's, Ready is with the devs. */
export const STAGE_ROLE: Record<Stage, Role> = { requirements: 'pm', ux: 'ux', ui: 'ui', ready: 'dev' };

export type StatusEntry = { status?: Status; stage?: Stage; note?: string; updatedAt?: string };
export type StatusFile = Record<string, StatusEntry>;

export const isStatus = (v: unknown): v is Status =>
  typeof v === 'string' && (STATUSES as readonly string[]).includes(v);

export const isStage = (v: unknown): v is Stage => typeof v === 'string' && (STAGES as readonly string[]).includes(v);

/**
 * What the file says about a feature: only values this Orbito knows (a status or a stage a newer one wrote is left
 * unread), and `{}` for a feature with no entry.
 */
export const statusOf = (file: StatusFile, id: string): StatusEntry => {
  const e = file[id] as Record<string, unknown> | undefined;

  if (!e || typeof e !== 'object') return {};

  return {
    ...(isStatus(e.status) ? { status: e.status } : {}),
    ...(isStage(e.stage) ? { stage: e.stage } : {}),
    ...(typeof e.note === 'string' && e.note ? { note: e.note } : {}),
    ...(typeof e.updatedAt === 'string' ? { updatedAt: e.updatedAt } : {}),
  };
};

/** The key of a feature (flow) in the status file. */
export const flowStatusId = (pageKey: string, flowKey: string) => `flow:${pageKey}/${flowKey}`;
