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
import type { LinkMap } from './links.ts';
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
 * What a person chose on a screen's card: for an approved screen, the id of the screen of the version shown in its place
 * (the approved screen's own id for the approved version). It lives for the session; a choice that no longer names a
 * version of the screen counts as no choice.
 */
export type VersionChoices = Readonly<Record<string, string>>;

/**
 * Which screen is drawn in the place of each approved screen that an open change replaces. A changed screen is shown
 * where the screen it replaces stands, in the same flows and with the same links; there are no lanes of versions.
 */
export type Places = {
  /** An approved screen an open change replaces, to the screen drawn in its place. */
  shown: ReadonlyMap<string, string>;
  /** The approved screen and every screen that replaces it, to the approved id (the place). */
  placeOf: ReadonlyMap<string, string>;
};

/**
 * The places of a view. Approved: every screen is its own. Latest: a screen an open change replaces is drawn as its
 * newest version (the first change's), or as the version the person chose on its card.
 */
export const placesFor = (pages: readonly Page[], view: ChangeView, choices: VersionChoices = {}): Places => {
  const shown = new Map<string, string>();
  const placeOf = new Map<string, string>();

  replacedScreenIds(pages).forEach((id) => {
    const versions = screenHistory.versionsOf(pages, id);
    const chosen = choices[id];

    versions.forEach((v) => placeOf.set(v.screen, id));
    shown.set(
      id,
      view === 'approved' ? id : (versions.find((v) => v.screen === chosen) ?? versions[1] ?? versions[0]!).screen,
    );
  });

  return { shown, placeOf };
};

/** The screen drawn where this one stands: the screen itself, its place's approved screen or the version shown there. */
export const shownIn = (places: Places, id: string): string => places.shown.get(places.placeOf.get(id) ?? id) ?? id;

/** The links of a view: a link to a screen leads to what is drawn in its place, so arrows end on the card that shows it. */
export const linksForView = (links: LinkMap, places: Places): LinkMap => {
  let changed = false;

  for (const [id, shown] of places.shown) if (id !== shown) changed = true;
  if (!changed) return links;
  const out: LinkMap = {};

  for (const [id, hotspots] of Object.entries(links))
    out[id] = hotspots.map((h) => {
      const to = h.to === null ? null : shownIn(places, h.to);

      return to === h.to ? h : { ...h, to };
    });

  return out;
};

/**
 * The flows as a view shows them, with no lanes of versions in either view.
 *  - `approved`: the approved screens only.
 *  - `latest`: a screen an open change replaces is drawn in its place (see `placesFor`), and a new screen of a change
 *    joins the flow that declares it, after the screen it says it comes `after`, else after the last screen of the flow.
 *    Closed versions (merged, abandoned) and versions with no screens are records and draw nothing.
 * `pages` is the whole project: a change is one across all its flows and pages.
 */
export const flowsForView = (
  flows: readonly Flow[],
  view: ChangeView,
  pages: readonly Page[] = [],
  choices: VersionChoices = {},
): Flow[] => {
  if (view === 'approved') return flows.map(({ versions: _versions, ...flow }) => flow);
  const places = placesFor(pages, view, choices);

  return flows.map(({ versions, ...flow }) => {
    const screens = flow.screens.map((id) => shownIn(places, id));
    const added = new Set<string>();
    const listed = new Set(flow.screens.flatMap((id) => [id, shownIn(places, id)]));
    const placeKey = (id: string) => places.placeOf.get(id) ?? id;

    (versions ?? [])
      .filter((v) => v.state === 'open' && v.screens.length > 0)
      .forEach((v) =>
        v.screens.forEach((vs) => {
          // a replacing screen takes the place of the screen it replaces; if this flow does not list that one, it is as new here
          if (vs.replaces !== undefined && (listed.has(vs.replaces) || shownIn(places, vs.replaces) !== vs.id)) return;
          if (listed.has(vs.id)) return;
          const at = vs.after === undefined ? -1 : screens.findIndex((id) => placeKey(id) === placeKey(vs.after!));
          let i = at < 0 ? screens.length : at + 1;

          // several new screens after the same one keep the order they are declared in
          while (at >= 0 && i < screens.length && added.has(screens[i]!)) i++;
          screens.splice(i, 0, vs.id);
          added.add(vs.id);
          listed.add(vs.id);
        }),
      );

    return { ...flow, screens };
  });
};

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
 * The screen a link leads to in a view. Approved: the screen itself. Latest: the prototype follows what the board shows,
 *  - a new screen that a change puts `after` the screen the link comes from (`from`, itself or the screen that replaces
 *    it), in a flow where `screenId` follows it, comes first;
 *  - otherwise the screen drawn in the place of `screenId`: the version the person chose on its card (`choices`), else
 *    the screen of the first open change that replaces it;
 *  - otherwise `screenId`.
 */
export const screenInView = (
  pages: readonly Page[],
  view: ChangeView,
  screenId: string,
  from?: string,
  choices: VersionChoices = {},
): string => {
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

  return placesFor(pages, view, choices).shown.get(screenId) ?? screenId;
};

/** The open change a screen belongs to as its version or as a new screen (not the approved screen it replaces), and its entry. */
export const changeOfScreen = (
  pages: readonly Page[],
  screenId: string,
): { change: Change; screen: ChangeScreen } | undefined => {
  for (const change of openChanges(pages)) {
    const screen = change.screens.find((s) => s.id === screenId);

    if (screen) return { change, screen };
  }

  return undefined;
};
