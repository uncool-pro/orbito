/**
 * Screen history: the one place that answers two questions about a screen that has a change waiting.
 *
 *   1. Which versions does a screen have?    `screenHistory.versionsOf`
 *   2. What happens to a screen that a change replaces, once the change is approved?    `screenHistory.onApproval`
 *
 * The answers of Orbito itself are small on purpose: a screen has an approved version and one version per open change
 * that replaces it (the latest), and a replaced screen is not stored anywhere: git keeps it. Nothing else is kept, so
 * there is no history to read or to clean. Everything that asks (the board, the prototype, the review screen, the
 * approval skill) goes through this module, so a different answer, such as keeping the replaced screens, is one more
 * implementation of `ScreenHistory` here and nothing else changes.
 *
 * A *change* is what the file convention calls a version of a flow (`flows/*.flow.ts`, `versions`) while its state is
 * `open`: screens that replace screens of the approved project, or are new, waiting for a decision. Real projects
 * declare one change as a version with the same key on every flow it touches, and list the same replacement screen in
 * several flows because the approved screen is shared between them. So versions with the same key and name are ONE
 * change, however many flows (and pages) declare them, and each of its screens counts once. Versions with no screens
 * (merged ones kept as a record) are not changes. Pure functions, no React.
 */
import type { Flow, Page } from './model.ts';

/** Which screens the board and the prototype show: only what is approved, or the approved ones with the open changes. */
export const CHANGE_VIEWS = ['approved', 'latest'] as const;
export type ChangeView = (typeof CHANGE_VIEWS)[number];

export const isChangeView = (v: unknown): v is ChangeView =>
  typeof v === 'string' && (CHANGE_VIEWS as readonly string[]).includes(v);

/** One screen of a change, once: it replaces an approved screen, or is new (and then may say where it goes). */
export type ChangeScreen = {
  id: string;
  /** The approved screen it replaces; absent for a new screen. */
  replaces?: string;
  /** For a new screen: it comes after this screen in the flows that list it. */
  after?: string;
  findings: number[];
  note?: string;
};

/** Where a change is declared: the version entry of one flow. */
export type ChangeDeclaration = { page: string; flow: string; flowName: string; version: string };

/** A change waiting for approval: every open version with the same key and name, as one. */
export type Change = {
  /** The key of its decision in `.orbito/status.json`: `change:<key>`, with `/<name>` added when two changes share a key. */
  id: string;
  key: string;
  name: string;
  date?: string;
  /** Markdown report the findings come from, relative to the project root. */
  report?: string;
  screens: ChangeScreen[];
  /** The flow versions that declare it. */
  declared: ChangeDeclaration[];
};

export const CHANGE_ID_PREFIX = 'change:';

/** Whether a status key is the decision on a change (`change:…`), not on a feature (`flow:…`). */
export const isChangeStatusId = (id: string) => id.startsWith(CHANGE_ID_PREFIX) && id.length > CHANGE_ID_PREFIX.length;

/** Characters a status key may hold (the status endpoint checks `[\w.:/-]`). */
const safe = (s: string) => s.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'change';

/** The git tag the approval skill puts on the commit of an approved change. */
export const approvalTag = (change: Pick<Change, 'key'>) => `approve/${safe(change.key)}`;

/** The changes waiting for approval, in the order of the flow files. */
export const openChanges = (pages: readonly Page[]): Change[] => {
  const groups = new Map<string, Change>();

  pages.forEach((p) =>
    p.flows.forEach((f) =>
      (f.versions ?? [])
        .filter((v) => v.state === 'open' && v.screens.length > 0)
        .forEach((v) => {
          const at = `${v.key}\u0000${v.name}`;
          const change: Change = groups.get(at) ?? {
            id: '',
            key: v.key,
            name: v.name,
            date: v.date,
            report: v.report,
            screens: [],
            declared: [],
          };

          change.declared.push({ page: p.key, flow: f.key, flowName: f.name, version: v.key });
          v.screens.forEach((s) => {
            const known = change.screens.find((c) => c.id === s.id && c.replaces === s.replaces);

            if (known) {
              known.findings = [...new Set([...known.findings, ...(s.findings ?? [])])];
              known.note ??= s.note;
              known.after ??= s.after;
            } else
              change.screens.push({
                id: s.id,
                replaces: s.replaces,
                after: s.after,
                findings: [...(s.findings ?? [])],
                note: s.note,
              });
          });
          groups.set(at, change);
        }),
    ),
  );
  const all = [...groups.values()];
  const sameKey = (key: string) => all.filter((c) => c.key === key).length;

  all.forEach((c, i) => {
    // a key two changes share (different names) takes the name too, so each keeps its own decision
    const slug = c.name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    c.id = `${CHANGE_ID_PREFIX}${safe(c.key)}${sameKey(c.key) > 1 ? `/${slug || `n${i + 1}`}` : ''}`;
  });

  return all;
};

/** The change with this status key, if it is open. */
export const findChange = (pages: readonly Page[], id: string): Change | undefined =>
  openChanges(pages).find((c) => c.id === id);

/**
 * The flows as a view shows them. `approved`: the approved screens only, no lanes of versions. `latest`: the flows as
 * they are, with the lanes of their versions (closed ones too when the board is told to show them), except the versions
 * with no screens, which are records and draw nothing.
 */
export const flowsForView = (flows: readonly Flow[], view: ChangeView): Flow[] =>
  flows.map(({ versions, ...flow }) => {
    const shown = view === 'latest' ? (versions ?? []).filter((v) => v.screens.length > 0) : [];

    return shown.length ? { ...flow, versions: shown } : flow;
  });

/** One version of a screen. The approved one is always `A`; each open change that replaces the screen adds the next letter. */
export type ScreenVersion = {
  letter: string;
  /** The id of the screen that holds this version: the approved screen itself, or the screen of the change. */
  screen: string;
  /** `undefined` for the approved version. */
  change?: Change;
};

/** What approving a change does, as a plan the approval skill carries out. */
export type ApprovalPlan = {
  /** For each screen that replaces an approved one: its content goes under the approved id, so links keep working. */
  moves: { from: string; into: string }[];
  /** Screens that replace nothing: they join the flows that list them, after `after` when it says where, else at the end. */
  added: { id: string; after?: string }[];
  /** The flow versions to mark as merged. */
  declared: ChangeDeclaration[];
  /** What becomes of a screen that was replaced: `git-only` = nothing is stored, the earlier commits keep it. */
  replaced: 'git-only';
  /** The tag on the one commit the approval makes. */
  tag: string;
};

export type ScreenHistory = {
  /** The versions of a screen, the approved one first. A screen with no change waiting has one. */
  versionsOf: (pages: readonly Page[], screenId: string) => ScreenVersion[];
  /** What happens to the screens of a change when it is approved, and to the ones it replaced. */
  onApproval: (change: Change) => ApprovalPlan;
};

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Orbito's answer: only the approved version and the latest of each open change; a replaced screen is left to git. */
export const screenHistory: ScreenHistory = {
  versionsOf: (pages, screenId) => {
    // one alternative per change: a change that lists two screens for the same one counts once
    const alternatives = openChanges(pages).flatMap((change) => {
      const s = change.screens.find((c) => c.replaces === screenId);

      return s ? [{ screen: s.id, change }] : [];
    });

    return [
      { letter: 'A', screen: screenId },
      ...alternatives.map((a, i) => ({ letter: LETTERS[i + 1] ?? String(i + 2), ...a })),
    ];
  },
  onApproval: (change) => ({
    moves: change.screens.flatMap((s) => (s.replaces ? [{ from: s.id, into: s.replaces }] : [])),
    added: change.screens.filter((s) => !s.replaces).map((s) => ({ id: s.id, after: s.after })),
    declared: change.declared,
    replaced: 'git-only',
    tag: approvalTag(change),
  }),
};

/** The ids of the approved screens that an open change replaces. */
export const replacedScreenIds = (pages: readonly Page[]): string[] => [
  ...new Set(openChanges(pages).flatMap((c) => c.screens.flatMap((s) => (s.replaces ? [s.replaces] : [])))),
];

/**
 * The screen a link leads to in a view. Approved: the screen itself. Latest: the prototype follows the newest design, so
 *  - a new screen that a change puts `after` the screen the link comes from (`from`, itself or the screen that replaces
 *    it), in a flow where `screenId` follows it, comes first;
 *  - otherwise the screen of the first open change that replaces `screenId`;
 *  - otherwise `screenId`.
 */
export const screenInView = (pages: readonly Page[], view: ChangeView, screenId: string, from?: string): string => {
  if (view === 'approved') return screenId;
  const changes = openChanges(pages);

  if (from) {
    const base = changes.flatMap((c) => c.screens).find((s) => s.id === from)?.replaces ?? from;
    const followsInAFlow = pages.some((p) =>
      p.flows.some((f) => {
        const i = f.screens.indexOf(base);

        return i >= 0 && f.screens[i + 1] === screenId;
      }),
    );
    const inserted = followsInAFlow
      ? changes.flatMap((c) => c.screens).find((s) => !s.replaces && s.after === base && s.id !== from)
      : undefined;

    if (inserted) return inserted.id;
  }

  return screenHistory.versionsOf(pages, screenId)[1]?.screen ?? screenId;
};
