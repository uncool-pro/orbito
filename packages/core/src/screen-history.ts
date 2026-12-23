/**
 * Changes to approve: the one module that knows what a change waiting for approval is and what it does to the board, the
 * prototype, the review screen and the approval skill. Everything that asks goes through `changes(pages)`, worked out
 * once for a project and then asked:
 *
 *   - which changes wait (`list`, `find`), which change a screen belongs to (`of`) and which touch it (`touching`);
 *   - which versions a screen has (`versionsOf`: the approved one, then one per open change that replaces it);
 *   - what a view shows (`view(view, choices)`: the flows the layout gets, the links to match, the screen drawn in each
 *     place, and the screen the prototype leads to);
 *   - where a change is in the people's decision (`decisionOf`) and what approving it does (`onApproval`).
 *
 * Orbito's answers are small on purpose: a screen has an approved version and one version per open change that replaces
 * it (the latest), and a replaced screen is not stored anywhere: git keeps it. Nothing else is kept, so there is no
 * history to read or to clean.
 *
 * A *change* is what the file convention calls a version of a flow (`flows/*.flow.ts`, `versions`) while its state is
 * `open`: screens that replace screens of the approved project, or are new, waiting for a decision. Real projects
 * declare one change as a version with the same key on every flow it touches, and list the same replacement screen in
 * several flows because the approved screen is shared between them. So versions with the same key and name are ONE
 * change, however many flows (and pages) declare them, and each of its screens counts once. Versions with no screens
 * (merged ones kept as a record) are not changes. A screen of a change whose file is not in the project is kept in the
 * change (the review says so) but is never a version: the board keeps the approved screen in its place.
 *
 * Pure, no React, no DOM.
 */
import type { LinkMap } from './links.ts';
import type { ProjectProblem } from './load.ts';
import { isReviewStage, REVIEW_STAGES } from './model.ts';
import type { Flow, Page, ReviewStage } from './model.ts';
import { statusOf } from './status.ts';
import type { StatusFile } from './status.ts';

/** Which screens the board and the prototype show: only what is approved, or the approved ones with the open changes. */
export const CHANGE_VIEWS = ['approved', 'latest'] as const;
export type ChangeView = (typeof CHANGE_VIEWS)[number];

export const isChangeView = (v: unknown): v is ChangeView =>
  typeof v === 'string' && (CHANGE_VIEWS as readonly string[]).includes(v);

/** What people decide on a change, in `.orbito/status.json` under its key. */
export const CHANGE_DECISIONS = ['approved', 'changes'] as const;
export type ChangeDecision = (typeof CHANGE_DECISIONS)[number];

export const CHANGE_ID_PREFIX = 'change:';

/** Whether a status key is the decision on a change (`change:…`), not on a feature (`flow:…`). */
export const isChangeStatusId = (id: string) => id.startsWith(CHANGE_ID_PREFIX) && id.length > CHANGE_ID_PREFIX.length;

/** One screen of a change, once: it replaces an approved screen, or is new (and then may say where it goes). */
export type ChangeScreen = {
  id: string;
  /** The approved screen it replaces; absent for a new screen. */
  replaces?: string;
  /** For a new screen: it comes after this screen in the flows that list it. */
  after?: string;
  findings: number[];
  note?: string;
  /** Its file is not in the project: the change names it, but nothing can show it. */
  missing?: true;
  /** The review stage this screen is the version for (`ux`, `ui`), when the change declares stages. */
  stage?: ReviewStage;
  /**
   * The versions of earlier stages of the same screen in this change, oldest first (the UX version under the UI one).
   * They stay beside the latest one, never overwritten, and are retired when the change is approved.
   */
  earlier?: StageVersion[];
};

/** A version of an earlier review stage of a screen of a change. */
export type StageVersion = { id: string; stage?: ReviewStage; missing?: true };

/**
 * Where one screen of a change is in a review in stages: the stage it is at (the furthest of what was built and what
 * people moved it to, UX at the least) and whether people approved it, or asked for changes.
 */
export type ScreenProgress = { stage: ReviewStage; approved: boolean; changes?: true; note?: string };

/** The screen a screen of a change stands for: the approved one it replaces, else its first stage's screen, else itself. */
export const screenPlace = (s: ChangeScreen) => s.replaces ?? s.earlier?.[0]?.id ?? s.id;

/**
 * The key in `.orbito/status.json` of where one screen of a change is in a review in stages. A screen id is a file name
 * (any letters, spaces): it is written as the change key is, plainly when it can be, else readably with a fingerprint.
 */
export const screenStatusId = (change: Change, screen: ChangeScreen) => `${change.id}@${keyPart(screenPlace(screen))}`;

const stageRank = (stage?: ReviewStage) => (stage ? REVIEW_STAGES.indexOf(stage) + 1 : 0);

/** Where a change is declared: the version entry of one flow. */
export type ChangeDeclaration = { page: string; flow: string; flowName: string; version: string };

/** A change waiting for approval: every open version with the same key and name, as one. */
export type Change = {
  /**
   * The key of its decision in `.orbito/status.json`. `change:<key>` when no other open change has its key (keys made of
   * letters, digits, `_`, `-` and dots are used as they are; any other key is written readably with a short fingerprint
   * of it, so `a b` and `a-b` stay apart); with `/<name>` (readable, with a fingerprint of the name) when two open
   * changes share a key. It depends only on the key and the name, never on where the change stands among the others.
   */
  id: string;
  key: string;
  name: string;
  /** The latest `date` its versions carry. A decision saved before it belongs to an earlier change with the same key. */
  date?: string;
  /** Markdown report the findings come from, relative to the project root. */
  report?: string;
  screens: ChangeScreen[];
  /** The flow versions that declare it. */
  declared: ChangeDeclaration[];
};

/** A screen of a change, with its change. */
export type ChangeEntry = { change: Change; screen: ChangeScreen };

/** One version of a screen. The approved one is always `A`; each open change that replaces the screen adds the next letter. */
export type ScreenVersion = {
  letter: string;
  /** The id of the screen that holds this version: the approved screen itself, or the screen of the change. */
  screen: string;
  /** `undefined` for the approved version. */
  change?: Change;
  /** The review stage of this version, when its change declares stages. */
  stage?: ReviewStage;
};

/**
 * What a person chose on a screen's card: for an approved screen, the id of the screen of the version shown in its place
 * (the approved screen's own id for the approved version). It lives for the session; a choice that no longer names a
 * version of the screen counts as no choice.
 */
export type VersionChoices = Readonly<Record<string, string>>;

/** What approving a change does, as a plan the approval skill carries out. */
export type ApprovalPlan = {
  /** For each screen that replaces an approved one: its content goes under the approved id, so links keep working. */
  moves: { from: string; into: string }[];
  /** Screens that replace nothing: they join the flows that list them, after `after` when it says where, else at the end. */
  added: { id: string; after?: string }[];
  /** Screens the change names whose files are not in the project: the approval stops until they are there or gone. */
  missing: string[];
  /** The flow versions to mark as merged. */
  declared: ChangeDeclaration[];
  /** What becomes of a screen that was replaced: `git-only` = nothing is stored, the earlier commits keep it. */
  replaced: 'git-only';
  /** The tag on the one commit the approval makes: `approve/` and the change's key in the status file. */
  tag: string;
  /** Versions of earlier review stages (the UX version once the UI one is approved): their files go, git keeps them. */
  retired: string[];
  /**
   * The screens the change touched, by the ids they have once it is approved (the approved id for a replaced screen):
   * kept in the merged version entry, so "which screens were in this change?" has an answer after the approval.
   */
  record: string[];
};

/**
 * What one view shows, with the choices made on the cards. A changed screen is drawn where the screen it replaces stands,
 * in the same flows and with the same links; there are no lanes of versions.
 */
export type ChangesInView = {
  view: ChangeView;
  /** For a screen that is a version of an approved screen (the approved one included): that approved screen, its place. */
  placeOf: (screenId: string) => string | undefined;
  /** The screen drawn where this one stands: the screen itself, or the version shown in its place. */
  shownIn: (screenId: string) => string;
  /**
   * The flows as the view draws them. Approved: the approved screens only. Latest: each replaced screen becomes the
   * version shown in its place, and a new screen of a change joins the flow that declares it, after the screen it says
   * it comes `after`, else after the last screen of the flow. Closed versions and screens whose file is missing draw
   * nothing. The board (`layoutBoard`) lays these out and knows nothing of versions.
   */
  flows: (flows: readonly Flow[]) => Flow[];
  /** The links of the view: a link to a screen leads to what is drawn in its place, so arrows end on the card that shows it. */
  links: (links: LinkMap) => LinkMap;
  /**
   * The screen the prototype shows for a link to `screenId` from `from`. Approved: the screen itself. Latest: a new screen
   * that a change puts `after` the screen the link comes from, in a flow that declares the change and where `screenId`
   * follows it, comes first; otherwise the version shown in the place of `screenId`; otherwise `screenId`.
   */
  screenFor: (screenId: string, from?: string) => string;
};

/** Everything about the changes of one project, worked out once. */
export type Changes = {
  /** The changes waiting for approval, in the order of the flow files. */
  list: readonly Change[];
  /** The change with this status key, if it is open. */
  find: (id: string) => Change | undefined;
  /** The open change a screen belongs to as its version or as a new screen (not the approved screen it replaces). */
  of: (screenId: string) => ChangeEntry | undefined;
  /** Every open change that touches a screen: as its own screen, or by replacing it. */
  touching: (screenId: string) => ChangeEntry[];
  /** The versions of a screen, the approved one first. A screen with no change waiting has one. */
  versionsOf: (screenId: string) => ScreenVersion[];
  /** What a view shows, with the versions chosen on the cards. */
  view: (view: ChangeView, choices?: VersionChoices) => ChangesInView;
  /**
   * Where a change is in the people's decision: `approved` or `changes` from its entry in the status file, else in
   * `review`. An entry saved before the change's `date` belongs to an earlier change with the same key, and does not count.
   */
  decisionOf: (statuses: StatusFile, change: Change) => ChangeDecision | 'review';
  /** Where one screen of a change is in a review in stages (`.orbito/status.json`, `screenStatusId`). */
  progressOf: (statuses: StatusFile, change: Change, screen: ChangeScreen) => ScreenProgress;
  /** What happens to the screens of a change when it is approved, and to the ones it replaced. */
  onApproval: (change: Change) => ApprovalPlan;
  /**
   * The changes a page shows, or one feature of it: declared in it, or with a screen its flows show or replace. A new
   * screen counts where its change is declared (it is in no flow until a view puts it there).
   */
  on: (page: string, flow?: string) => Change[];
  /**
   * The page where a screen of a change is seen: `prefer` when that page shows it, else the first page whose flows
   * show it or the screen it replaces, else the first page that declares the change.
   */
  pageOf: (change: Change, screenId: string, prefer?: string) => string | undefined;
  /**
   * Whether the board of a page (or of one feature of it) draws a screen of a change in Latest: its flows show the
   * screen or the one it replaces, or, for a new screen, the change is declared there. An earlier stage's id stands for
   * its screen.
   */
  drawsOn: (change: Change, screenId: string, page: string, flow?: string) => boolean;
  /** What the project should know: open changes that share a key. */
  problems: ProjectProblem[];
};

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const SLUG_MAX = 40;
const PLAIN_MAX = 60;
/** A key that is a status key and a git tag as it is: no spaces, no `..`, no dot at either end, not `*.lock`. */
const PLAIN = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/;

/** A short fingerprint of a text (FNV-1a, 32 bits), the same in every browser and in Node. */
const fingerprint = (text: string) => {
  let h = 0x811c9dc5;

  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;

  return h.toString(16).padStart(8, '0');
};

const slug = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX)
    .replace(/-+$/, '');

/** A text as a part of a status key: readable, and the fingerprint keeps texts apart that read the same (`Café`, `Cafe`). */
const readable = (text: string) => [slug(text), fingerprint(text)].filter(Boolean).join('.');

/** The key of a version as a part of a status key: itself when it can be, else readable with its fingerprint. */
const keyPart = (key: string) =>
  PLAIN.test(key) && key.length <= PLAIN_MAX && !/\.lock$/i.test(key) ? key : readable(key);

/** The open changes of the pages, each with its screens and declarations; ids are given afterwards. */
const collect = (pages: readonly Page[], exists: (id: string) => boolean): Change[] => {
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
            report: v.report,
            screens: [],
            declared: [],
          };

          if (v.date && (!change.date || v.date > change.date)) change.date = v.date;
          change.report ??= v.report;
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
                ...(s.replaces !== undefined ? { replaces: s.replaces } : {}),
                ...(s.after !== undefined ? { after: s.after } : {}),
                findings: [...(s.findings ?? [])],
                ...(s.note !== undefined ? { note: s.note } : {}),
                ...(exists(s.id) ? {} : { missing: true as const }),
                ...(isReviewStage(s.stage) ? { stage: s.stage } : {}),
                ...(typeof s.follows === 'string' ? { follows: s.follows } : {}),
              } as ChangeScreen);
          });
          groups.set(at, change);
        }),
    ),
  );

  return [...groups.values()].map((c) => ({ ...c, screens: foldStages(c.screens as Followed[]) }));
};

type Followed = ChangeScreen & { follows?: string };

/**
 * The versions of the stages of one screen, as one screen of the change: the latest stage in front, the earlier ones
 * under it (`earlier`). Screens of a place where none says a stage are left as they are.
 */
const foldStages = (screens: Followed[]): ChangeScreen[] => {
  const byId = new Map(screens.map((s) => [s.id, s]));
  const groupOf = (s: Followed, seen = new Set<string>()): string => {
    if (s.replaces !== undefined) return `r:${s.replaces}`;
    const prev = s.follows !== undefined ? byId.get(s.follows) : undefined;

    if (prev && !seen.has(prev.id)) return groupOf(prev, seen.add(s.id));

    return `n:${s.id}`;
  };
  const groups = new Map<string, Followed[]>();

  screens.forEach((s) => groups.set(groupOf(s), [...(groups.get(groupOf(s)) ?? []), s]));
  const out: ChangeScreen[] = [];
  const done = new Set<string>();

  screens.forEach((s) => {
    const key = groupOf(s);

    if (done.has(key)) return;
    const group = groups.get(key)!;
    const strip = ({ follows: _follows, ...rest }: Followed): ChangeScreen => rest;

    if (!group.some((g) => g.stage)) {
      out.push(strip(s));

      return;
    }
    done.add(key);
    const sorted = [...group].sort((a, b) => stageRank(a.stage) - stageRank(b.stage));
    // in front: the latest stage whose file is there (a UI version named but not made yet leaves the UX one in front)
    const at = sorted.map((g) => !g.missing).lastIndexOf(true);
    const lead = sorted[at < 0 ? sorted.length - 1 : at]!;
    const main = strip(lead);
    const earlier = sorted.filter((g) => g !== lead);

    // a later stage that follows a screen which replaces one stands in the same place
    if (main.replaces === undefined) {
      const replaced = group.find((g) => g.replaces !== undefined)?.replaces;

      if (replaced !== undefined) main.replaces = replaced;
    }

    out.push({
      ...main,
      findings: [...new Set(sorted.flatMap((g) => g.findings))],
      ...(main.note === undefined && earlier.some((e) => e.note) ? { note: earlier.find((e) => e.note)!.note } : {}),
      ...(main.after === undefined && earlier.some((e) => e.after)
        ? { after: earlier.find((e) => e.after)!.after }
        : {}),
      ...(earlier.length > 0
        ? {
            earlier: earlier.map((e) => ({
              id: e.id,
              ...(e.stage ? { stage: e.stage } : {}),
              ...(e.missing ? { missing: true as const } : {}),
            })),
          }
        : {}),
    });
  });

  return out;
};

/**
 * The changes of a project. `pages` is the whole project: a change is one across all its flows and pages. `exists` says
 * whether a screen's file is in the project (without it, every screen counts as there).
 */
export const changes = (
  pages: readonly Page[],
  { exists = () => true }: { exists?: (screenId: string) => boolean } = {},
): Changes => {
  const list = collect(pages, exists);
  const problems: ProjectProblem[] = [];
  // the decision key: the key alone, or with the name when another open change has the same key
  const byKey = new Map<string, Change[]>();

  list.forEach((c) => byKey.set(keyPart(c.key), [...(byKey.get(keyPart(c.key)) ?? []), c]));
  byKey.forEach((same, k) => {
    same.forEach((c) => {
      c.id = `${CHANGE_ID_PREFIX}${k}${same.length > 1 ? `/${readable(c.name)}` : ''}`;
    });
    if (same.length > 1)
      problems.push({
        level: 'warning',
        message: `open changes ${same.map((c) => `"${c.name}"`).join(' and ')} share the key "${same[0]!.key}": give each its own key. Their decisions are kept apart (${same.map((c) => c.id).join(', ')}); a decision saved as ${CHANGE_ID_PREFIX}${k} applies to neither`,
      });
  });

  const byId = new Map(list.map((c) => [c.id, c]));
  const own = new Map<string, ChangeEntry>();
  const touchingOf = new Map<string, ChangeEntry[]>();
  // one entry per change for a screen: its first screen that is the screen or replaces it
  const touch = (id: string, entry: ChangeEntry) => {
    const known = touchingOf.get(id) ?? [];

    if (!known.some((e) => e.change === entry.change)) touchingOf.set(id, [...known, entry]);
  };
  // the versions of each approved screen an open change replaces with a screen that is there
  const versionsByPlace = new Map<string, ScreenVersion[]>();

  // versions of earlier stages: drawn only when chosen on a card, never as screens of their own
  const earlierIds = new Set<string>();

  list.forEach((change) =>
    change.screens.forEach((screen) => {
      const entry = { change, screen };
      const own_ = [...(screen.earlier ?? []).map((e) => e.id), screen.id];

      own_.forEach((id) => {
        if (!own.has(id)) own.set(id, entry);
        touch(id, entry);
      });
      (screen.earlier ?? []).forEach((e) => earlierIds.add(e.id));
      if (screen.replaces === undefined) return;
      if (screen.replaces !== screen.id) touch(screen.replaces, entry);
      const versions = versionsByPlace.get(screen.replaces) ?? [{ letter: 'A', screen: screen.replaces }];
      const staged = screen.earlier ? [...screen.earlier, screen] : [screen];

      // one version per change and stage: a change that lists two screens for the same one counts once
      if (versions.some((v) => v.change === change && !staged.some((st) => st.stage))) return;
      staged
        .filter((st) => !st.missing && !versions.some((v) => v.screen === st.id))
        .forEach((st) =>
          versions.push({
            letter: LETTERS[versions.length] ?? String(versions.length + 1),
            screen: st.id,
            change,
            ...(st.stage ? { stage: st.stage } : {}),
          }),
        );
      if (versions.length > 1) versionsByPlace.set(screen.replaces, versions);
    }),
  );
  // what Latest shows in a place nobody chose for: the latest stage of the first change that replaces it
  const latestOf = (versions: ScreenVersion[]) => {
    const first = versions[1]!.change;

    return versions.filter((v) => v.change === first).pop()!;
  };
  const placeOf = new Map<string, string>();

  versionsByPlace.forEach((versions, place) => versions.forEach((v) => placeOf.set(v.screen, place)));
  const placeKey = (id: string) => placeOf.get(id) ?? id;
  const flowAt = new Map(pages.flatMap((p) => p.flows.map((f) => [`${p.key}\u0000${f.key}`, f] as const)));

  const view = (which: ChangeView, choices: VersionChoices = {}): ChangesInView => {
    const shown = new Map<string, string>();

    versionsByPlace.forEach((versions, place) =>
      shown.set(
        place,
        which === 'approved' ? place : (versions.find((v) => v.screen === choices[place]) ?? latestOf(versions)).screen,
      ),
    );
    const shownIn = (id: string) => shown.get(placeKey(id)) ?? id;

    return {
      view: which,
      placeOf: (id) => placeOf.get(id),
      shownIn,
      flows: (flows) => {
        if (which === 'approved') return flows.map(({ versions: _versions, ...flow }) => flow);

        return flows.map(({ versions, ...flow }) => {
          const screens = flow.screens.map(shownIn);
          const added = new Set<string>();
          const listed = new Set(flow.screens.flatMap((id) => [id, shownIn(id)]));

          (versions ?? [])
            .filter((v) => v.state === 'open' && v.screens.length > 0)
            .forEach((v) =>
              v.screens.forEach((raw) => {
                if (!exists(raw.id) || earlierIds.has(raw.id)) return;
                // the latest stage of a new screen goes where its first stage said
                const vs = { ...raw, after: raw.after ?? own.get(raw.id)?.screen.after };
                // a replacing screen takes the place of the screen it replaces; if this flow does not list that one, it is as new here
                if (vs.replaces !== undefined && (listed.has(vs.replaces) || shownIn(vs.replaces) !== vs.id)) return;
                if (listed.has(vs.id)) return;
                const at =
                  vs.after === undefined ? -1 : screens.findIndex((id) => placeKey(id) === placeKey(vs.after!));
                let i = at < 0 ? screens.length : at + 1;

                // several new screens after the same one keep the order they are declared in
                while (at >= 0 && i < screens.length && added.has(screens[i]!)) i++;
                screens.splice(i, 0, vs.id);
                added.add(vs.id);
                listed.add(vs.id);
              }),
            );

          // a state and a hint name screens too: they follow the screen drawn in the place of the one they name
          const states = flow.states?.map((st) => ({ ...st, screen: shownIn(st.screen), of: shownIn(st.of) }));
          const place = flow.layout?.place;
          const layout = place
            ? { ...flow.layout, place: Object.fromEntries(Object.entries(place).map(([id, at]) => [shownIn(id), at])) }
            : flow.layout;

          return { ...flow, screens, ...(states ? { states } : {}), ...(layout ? { layout } : {}) };
        });
      },
      links: (links) => {
        let changed = false;
        const out: LinkMap = {};

        for (const [id, hotspots] of Object.entries(links))
          out[id] = hotspots.map((h) => {
            const to = h.to === null ? null : shownIn(h.to);

            if (to === h.to) return h;
            changed = true;

            return { ...h, to };
          });

        return changed ? out : links;
      },
      screenFor: (screenId, from) => {
        if (which === 'approved') return screenId;
        if (from) {
          const base = placeKey(from);
          const target = placeKey(screenId);
          // a new screen after `base`, of a change declared on a flow where the link's target follows `base`
          const inserted = list
            .flatMap((change) =>
              change.screens
                .filter((s) => s.replaces === undefined && !s.missing && s.id !== from)
                .filter((s) => s.after !== undefined && placeKey(s.after) === base)
                .map((s) => ({ change, s })),
            )
            .find(({ change }) =>
              change.declared.some((d) => {
                const f = flowAt.get(`${d.page}\u0000${d.flow}`);

                return !!f?.screens.some(
                  (id, i) =>
                    placeKey(id) === base && i + 1 < f.screens.length && placeKey(f.screens[i + 1]!) === target,
                );
              }),
            );

          if (inserted) return inserted.s.id;
        }

        return shown.get(screenId) ?? screenId;
      },
    };
  };

  // does a page (or one feature of it) show a screen of a change: the screen itself or the one it replaces
  const shows = (page: Page, screen: ChangeScreen, flow?: string) =>
    page.flows.some(
      (f) =>
        (flow === undefined || f.key === flow) &&
        (f.screens.includes(screen.id) || (screen.replaces !== undefined && f.screens.includes(screen.replaces))),
    );
  const declaredOn = (change: Change, page: string, flow?: string) =>
    change.declared.some((d) => d.page === page && (flow === undefined || d.flow === flow));

  return {
    list,
    on: (key, flow) => {
      const page = pages.find((p) => p.key === key);

      return page ? list.filter((c) => declaredOn(c, key, flow) || c.screens.some((s) => shows(page, s, flow))) : [];
    },
    pageOf: (change, screenId, prefer) => {
      const screen = change.screens.find((s) => s.id === screenId || s.earlier?.some((e) => e.id === screenId));

      if (!screen) return undefined;
      const preferred = pages.find((p) => p.key === prefer);

      if (preferred && shows(preferred, screen)) return preferred.key;
      if (prefer !== undefined && screen.replaces === undefined && declaredOn(change, prefer)) return prefer;

      return pages.find((p) => shows(p, screen))?.key ?? change.declared[0]?.page;
    },
    drawsOn: (change, screenId, key, flow) => {
      const screen = change.screens.find((s) => s.id === screenId || s.earlier?.some((e) => e.id === screenId));
      const page = pages.find((p) => p.key === key);

      if (!screen || !page) return false;

      return shows(page, screen, flow) || (screen.replaces === undefined && declaredOn(change, key, flow));
    },
    find: (id) => byId.get(id),
    of: (id) => own.get(id),
    touching: (id) => touchingOf.get(id) ?? [],
    versionsOf: (id) => versionsByPlace.get(id) ?? [{ letter: 'A', screen: id }],
    view,
    decisionOf: (statuses, change) => {
      const entry = statusOf(statuses, change.id);

      if (entry.status !== 'approved' && entry.status !== 'changes') return 'review';
      // saved before this change was dated: it was the decision on an earlier change with the same key
      if (change.date && entry.updatedAt && entry.updatedAt < change.date) return 'review';

      return entry.status;
    },
    progressOf: (statuses, change, screen) => {
      const entry = statusOf(statuses, screenStatusId(change, screen));
      const fresh = !(change.date && entry.updatedAt && entry.updatedAt < change.date);
      const built = Math.max(
        stageRank(screen.stage),
        ...(screen.earlier ?? []).filter((e) => !e.missing).map((e) => stageRank(e.stage)),
      );
      const moved = fresh && isReviewStage(entry.stage) ? stageRank(entry.stage) : 0;
      const stage = REVIEW_STAGES[Math.max(1, built, moved) - 1]!;

      return {
        stage,
        approved: fresh && entry.status === 'approved',
        ...(fresh && entry.status === 'changes'
          ? { changes: true as const, ...(entry.note ? { note: entry.note } : {}) }
          : {}),
      };
    },
    onApproval: (change) => ({
      moves: change.screens.flatMap((s) => (s.replaces && !s.missing ? [{ from: s.id, into: s.replaces }] : [])),
      added: change.screens
        .filter((s) => !s.replaces && !s.missing)
        .map((s) => (s.after === undefined ? { id: s.id } : { id: s.id, after: s.after })),
      missing: change.screens.filter((s) => s.missing).map((s) => s.id),
      declared: change.declared,
      replaced: 'git-only',
      tag: `approve/${change.id.slice(CHANGE_ID_PREFIX.length)}`,
      retired: change.screens.flatMap((s) => (s.earlier ?? []).filter((e) => !e.missing).map((e) => e.id)),
      record: change.screens.filter((s) => !s.missing).map((s) => s.replaces ?? s.id),
    }),
    problems,
  };
};
