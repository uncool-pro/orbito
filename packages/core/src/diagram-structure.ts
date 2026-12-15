/**
 * The structure of a page's flows, before anything is placed: which flows make a feature, which feature draws each screen
 * live, which screens are a feature's steps, states and branches, and which arrows join them. Pure functions, in the
 * order `buildStructure` runs them; each can be tested on its own.
 */
import { pageNavigation } from './features.ts';
import type { PageNavigation } from './features.ts';
import { targetsOf } from './links.ts';
import type { LinkMap } from './links.ts';
import type { Flow, StateKind } from './model.ts';
import type { DiagramEdgeKind, DiagramInput, DiagramWarning, FilterGroup } from './diagram.ts';
import { MAX_LABEL } from './diagram-units.ts';

export type GNode = {
  id: string;
  screen: string;
  label: string;
  kind: 'step' | 'state' | 'exit';
  tone: 'normal' | 'error';
  tag?: string;
  group?: FilterGroup;
  flows: Set<string>;
  step?: { idx: number };
  of?: string;
  branch?: Branch;
  exit?: { flowKey: string; name: string };
  /** A screen another feature draws (its key and name): a small card in its place. */
  ref?: { key: string; name: string };
  from?: string;
  order: number;
};
export type GEdge = {
  id: string;
  from: string;
  to: string;
  /** The screen the link leads to: `to`, or for an exit card the screen of the other feature. */
  target: string;
  kind: DiagramEdgeKind;
  label?: string;
  full?: string;
  wait?: { after?: number };
  dashed: boolean;
  tone: 'normal' | 'error';
  group?: FilterGroup;
  flows: Set<string>;
  ord: number;
};
export type Branch = { flow: Flow; ids: string[]; from?: string; to?: string; tone: 'normal' | 'error' };
export type CrossLink = { from: string; to: string; label?: Label; target: number };
/** What an arrow says: the text drawn (shortened past MAX_LABEL), the whole of it, and the wait of a way taken by itself. */
type Label = { text: string; full?: string; wait?: { after?: number } };
/** A feature: a happy flow with the flows that branch off it, its cards and its arrows. */
export type Group = {
  index: number;
  key: string;
  name: string;
  flows: Flow[];
  main: Flow;
  nodes: Map<string, GNode>;
  steps: GNode[];
  branches: Branch[];
  edges: GEdge[];
  cross: CrossLink[];
  wrap: number;
  perRow: number;
  place: Record<string, { col?: number; row?: number }>;
};
export type Structure = {
  groups: Group[];
  /** The feature that draws each screen live (its index in `groups`). */
  owner: Map<string, number>;
  warnings: DiagramWarning[];
};

/** A flow with the screens it has as steps: screens that are gone and screens declared as states are left out. */
type LiveFlow = { flow: Flow; seq: string[] };
/** A screen declared as a state: the step it belongs to, its kind and the flow that declares it. */
type StateDecl = { of: string; kind: StateKind; flow: Flow };

/**
 * A label cut to fit an arrow: after its last whole word when that keeps at least half the room, without a comma or a
 * dash left hanging, and an ellipsis.
 */
const clip = (s: string) => {
  if (s.length <= MAX_LABEL) return s;
  const cut = s.slice(0, MAX_LABEL - 1);
  const space = cut.lastIndexOf(' ');

  return `${(space >= MAX_LABEL / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:·–—-]+$/, '')}…`;
};

const seconds = (ms: number) => `${Math.round(ms / 100) / 10} s`;

/**
 * What the first element that links from `a` to `b` says, with what triggers it when it is not a tap. A way the screen
 * takes by itself after a moment (`auto`) is not named by its trigger: it is drawn with a clock and starts with the
 * wait (`4 s · Back to the list`).
 */
export const labelOf = (links: LinkMap | null, a: string, b: string): Label | undefined => {
  const hits = [...(links?.[a] ?? [])].filter((h) => h.to === b).sort((p, q) => p.y - q.y || p.x - q.x);
  const hit = hits.find((h) => h.label) ?? hits[0];

  if (!hit) return undefined;
  const text = hit.label?.trim() ?? '';
  const wait = hit.trigger === 'auto' ? { after: hit.after } : undefined;
  const said = wait
    ? [hit.after ? seconds(hit.after) : '', text].filter(Boolean).join(' · ')
    : hit.trigger !== 'tap'
      ? text
        ? `${hit.trigger}: ${text}`
        : hit.trigger
      : text;

  if (!said && !wait) return undefined;

  return { text: clip(said || '…'), full: said.length > MAX_LABEL ? said : undefined, wait };
};

/** A screen as people call it, with its id for Claude: `List (plant-list)`. */
const namer = (input: Pick<DiagramInput, 'nameOf'>) => (id: string) => {
  const name = input.nameOf(id);

  return name && name !== id ? `${name} (${id})` : `"${id}"`;
};

const isHappy = (f: Flow) => (f.path ?? 'happy') === 'happy';

/**
 * What the flows declare, checked against the project: the states, and each flow's steps. A screen that is gone is
 * left out and reported; a screen declared as a state is not a step (the first declaration of a state counts).
 */
export const readFlows = (
  input: Pick<DiagramInput, 'flows' | 'exists'>,
): { live: LiveFlow[]; states: Map<string, StateDecl>; warnings: DiagramWarning[] } => {
  const warnings: DiagramWarning[] = [];
  const flows = input.flows.filter((f) => Array.isArray(f.screens));
  const states = new Map<string, StateDecl>();
  const alive = (id: string, flow: Flow, what: string) => {
    if (input.exists(id)) return true;
    warnings.push({
      kind: 'missing-screen',
      severity: 'warning',
      flow: flow.key,
      screen: id,
      message: `${flow.key}: ${what} "${id}" is not a screen of the project any more`,
    });

    return false;
  };

  for (const f of flows)
    for (const s of f.states ?? []) {
      if (!alive(s.screen, f, 'the state') || !alive(s.of, f, 'the step of a state')) continue;
      if (!states.has(s.screen)) states.set(s.screen, { of: s.of, kind: s.kind ?? 'other', flow: f });
    }
  const live = flows.map((f) => ({
    flow: f,
    seq: f.screens.filter((id) => alive(id, f, 'the step') && !states.has(id)),
  }));

  return { live, states, warnings };
};

/** Every screen of each flow: its steps, then the states it declares. */
export const screensOfFlows = (live: readonly LiveFlow[], states: ReadonlyMap<string, StateDecl>): string[][] =>
  live.map((l) => [...l.seq, ...[...states].filter(([, d]) => d.flow === l.flow).map(([id]) => id)]);

/**
 * Which flows make each feature (indexes into `live`), in page order: one feature per happy flow, as the person declared
 * it; an alternative or negative flow joins the feature it first shares a screen with (a branch of it), and one that
 * shares none is a feature of its own.
 */
export const featuresOf = (live: readonly LiveFlow[], screens: readonly string[][]): number[][] => {
  const lists: number[][] = [];

  live.forEach((l, i) => {
    if (isHappy(l.flow)) lists.push([i]);
  });
  live.forEach((l, i) => {
    if (isHappy(l.flow)) return;
    let k = -1;

    for (const id of screens[i]!) {
      k = lists.findIndex((m) => m.some((j) => screens[j]!.includes(id)));
      if (k >= 0) break;
    }
    if (k < 0) lists.push([i]);
    else lists[k]!.push(i);
  });
  // in page order: the order of each feature's first flow
  lists.sort((p, q) => Math.min(...p) - Math.min(...q));

  return lists;
};

/** The main path of a feature: its happy flow, else its first flow. */
const mainFlowOf = (live: readonly LiveFlow[], members: readonly number[]): Flow =>
  live[members.find((i) => isHappy(live[i]!.flow)) ?? members[0]!]!.flow;

/**
 * The feature that draws each screen live (index into `lists`). A screen is a live card once: in the first feature (page
 * order; the drawn one first on a feature's own diagram, `prefer`) that has it on its main path, which no filter hides;
 * then in the first that has it anywhere (a branch, a state). Another feature that passes through it shows a small card
 * in its place, so that card never points at a screen a filter hides while it is shown on a main path elsewhere.
 */
export const ownersOf = (
  live: readonly LiveFlow[],
  lists: readonly number[][],
  screens: readonly string[][],
  prefer?: string,
): Map<string, number> => {
  const drawn = prefer ? lists.findIndex((m) => m.some((i) => live[i]!.flow.key === prefer)) : -1;
  const priority = [...(drawn >= 0 ? [drawn] : []), ...lists.map((_, k) => k).filter((k) => k !== drawn)];
  const ownerOf = new Map<string, number>();

  if (drawn >= 0) for (const i of lists[drawn]!) for (const id of screens[i]!) ownerOf.set(id, drawn);
  for (const k of priority) {
    const main = mainFlowOf(live, lists[k]!);

    for (const id of live.find((l) => l.flow === main)!.seq) if (!ownerOf.has(id)) ownerOf.set(id, k);
  }
  for (const k of priority)
    for (const i of lists[k]!) for (const id of screens[i]!) if (!ownerOf.has(id)) ownerOf.set(id, k);

  return ownerOf;
};

/**
 * A state is not a step in the feature that declares it. Another feature that lists the same screen as a step would
 * silently lose it, so say so: one screen cannot be a state in one feature and a step in another.
 */
const stateConflicts = (
  live: readonly LiveFlow[],
  lists: readonly number[][],
  states: ReadonlyMap<string, StateDecl>,
  named: (id: string) => string,
): DiagramWarning[] => {
  const warnings: DiagramWarning[] = [];
  const featureOf = new Map<number, number>();

  lists.forEach((m, k) => {
    for (const i of m) featureOf.set(i, k);
  });
  live.forEach((l, i) => {
    for (const id of l.flow.screens) {
      const decl = states.get(id);
      const declaredIn = decl ? live.findIndex((x) => x.flow === decl.flow) : -1;

      if (!decl || declaredIn < 0 || featureOf.get(declaredIn) === featureOf.get(i)) continue;
      warnings.push({
        kind: 'bad-state',
        severity: 'warning',
        flow: l.flow.key,
        screen: id,
        message: `${l.flow.key}: ${named(id)} is a step here, but ${decl.flow.key} declares it as a state of ${named(decl.of)}, so it is left out of this flow: make it a step in one place only`,
      });
    }
  });

  return warnings;
};

/**
 * One feature's cards: the main path, the branches the other flows add, the declared states, and the order of every card
 * (for telling a way back from a way on). A screen another feature owns is a small card (`ref`) in its place.
 */
const buildFeature = (
  index: number,
  members: readonly number[],
  live: readonly LiveFlow[],
  states: ReadonlyMap<string, StateDecl>,
  owner: { of: ReadonlyMap<string, number>; main: (k: number) => Flow },
  nameOf: (id: string) => string,
): { group: Group; warnings: DiagramWarning[] } => {
  const warnings: DiagramWarning[] = [];
  const fl = members.map((i) => live[i]!);
  const mainFlow = owner.main(index);
  const mainLive = fl.find((l) => l.flow === mainFlow)!;
  const g: Group = {
    index,
    key: mainLive.flow.key,
    name: mainLive.flow.name,
    flows: fl.map((l) => l.flow),
    main: mainLive.flow,
    nodes: new Map(),
    steps: [],
    branches: [],
    edges: [],
    cross: [],
    wrap: Math.max(2, Math.floor(mainLive.flow.layout?.wrap ?? 6)),
    perRow: Math.max(1, Math.floor(mainLive.flow.layout?.statesPerRow ?? 3)),
    place: Object.assign({}, ...fl.map((l) => l.flow.layout?.place ?? {})),
  };
  const nodeFor = (screen: string, init: Partial<GNode>, flow: Flow): GNode => {
    let n = g.nodes.get(screen);

    if (!n) {
      const o = owner.of.get(screen);
      const elsewhere = o !== undefined && o !== g.index ? owner.main(o) : undefined;

      n = {
        id: elsewhere ? `ref:${g.key}:${screen}` : screen,
        screen,
        label: nameOf(screen),
        kind: 'step',
        tone: 'normal',
        flows: new Set(),
        order: 0,
        ...init,
        ...(elsewhere ? { ref: { key: elsewhere.key, name: elsewhere.name } } : {}),
      };
      g.nodes.set(screen, n);
    }
    n.flows.add(flow.key);

    return n;
  };

  // the main path
  const main = [...new Set(mainLive.seq)];

  main.forEach((id, idx) => {
    const n = nodeFor(id, { step: { idx }, order: idx }, mainLive.flow);

    g.steps.push(n);
  });
  for (const l of fl)
    if (l !== mainLive) for (const id of l.seq) if (g.nodes.has(id)) g.nodes.get(id)!.flows.add(l.flow.key);
  for (const id of main) g.nodes.get(id)!.flows.add(mainLive.flow.key);

  // alternative and negative flows: the screens they add are branches
  for (const l of fl) {
    if (l === mainLive) continue;
    const tone = l.flow.path === 'negative' ? 'error' : 'normal';
    let i = 0;

    while (i < l.seq.length) {
      const id = l.seq[i]!;

      if (g.nodes.has(id)) {
        g.nodes.get(id)!.flows.add(l.flow.key);
        i++;
        continue;
      }
      const ids: string[] = [];
      let j = i;

      while (j < l.seq.length && !g.nodes.has(l.seq[j]!) && !ids.includes(l.seq[j]!)) ids.push(l.seq[j++]!);
      const next = l.seq[j];
      const branch: Branch = {
        flow: l.flow,
        ids,
        from: i > 0 ? l.seq[i - 1] : undefined,
        to: next !== undefined && g.nodes.has(next) ? next : undefined,
        tone,
      };

      g.branches.push(branch);
      for (const bid of ids)
        nodeFor(
          bid,
          {
            branch,
            tone,
            group: tone === 'error' ? 'errors' : undefined,
            tag: tone === 'error' ? 'Error' : undefined,
          },
          l.flow,
        );
      i = j;
    }
  }

  // states, declared
  for (const [screen, d] of states) {
    if (!fl.some((l) => l.flow === d.flow)) continue;
    const stepNode = g.nodes.get(d.of);

    if (!stepNode) {
      warnings.push({
        kind: 'bad-state',
        severity: 'warning',
        flow: d.flow.key,
        screen,
        message: `${d.flow.key}: the state "${screen}" belongs to "${d.of}", which is not a step of this feature`,
      });
      continue;
    }
    const tag = d.kind === 'empty' ? 'Empty' : d.kind === 'error' ? 'Error' : 'State';

    nodeFor(
      screen,
      {
        kind: 'state',
        of: d.of,
        tag,
        tone: d.kind === 'error' ? 'error' : 'normal',
        group: d.kind === 'error' ? 'errors' : 'states',
      },
      d.flow,
    );
  }

  // order, for telling a way back from a way on
  const orderOf = (n: GNode): number => {
    if (n.step) return n.step.idx;
    if (n.of) return orderOf(g.nodes.get(n.of)!) + 0.5;
    if (n.branch) {
      const at = n.branch.ids.indexOf(n.screen) * 0.01;
      const from = n.branch.from ? g.nodes.get(n.branch.from) : undefined;

      if (from && from !== n) return orderOf(from) + 0.25 + at;
      // a branch that only joins (its flow starts outside the main path) comes before the step it joins, so the arrow
      // into that step is a way on, not a way back
      const to = n.branch.to ? g.nodes.get(n.branch.to) : undefined;

      return to && to !== n ? orderOf(to) - 0.75 + at : at;
    }

    return 0;
  };

  for (const n of g.nodes.values()) n.order = orderOf(n);

  return { group: g, warnings };
};

/**
 * A feature's arrows: from the order of its flows first, then from the links the probe found; the ways into other
 * features (`cross`), and the states that link back to their step (`loops`: they are drawn as loops). Never changes the
 * feature it is given.
 */
const wireFeature = (
  g: Group,
  live: readonly LiveFlow[],
  input: Pick<DiagramInput, 'links' | 'shared' | 'elsewhere' | 'exists'>,
  owner: ReadonlyMap<string, number>,
  named: (id: string) => string,
  tabs?: PageNavigation['tabs'],
): { edges: GEdge[]; cross: CrossLink[]; loops: Set<string>; warnings: DiagramWarning[] } => {
  const warnings: DiagramWarning[] = [];
  const edges: GEdge[] = [];
  const cross: CrossLink[] = [];
  let ord = 0;
  const seen = new Map<string, GEdge>();
  const add = (from: string, to: string, flow: Flow | undefined, label?: Label, fromLink = false) => {
    if (from === to) return;
    const a = g.nodes.get(from);
    const b = g.nodes.get(to);

    if (!a || !b) return;
    const k = `${from}\u0000${to}`;
    const hit = seen.get(k);

    if (hit) {
      if (flow) hit.flows.add(flow.key);
      if (!hit.label && label) Object.assign(hit, { label: label.text, full: label.full, wait: label.wait });

      return;
    }
    let kind: DiagramEdgeKind;

    if (a.step && b.step) kind = b.step.idx === a.step.idx + 1 ? 'next' : b.step.idx < a.step.idx ? 'loop' : 'branch';
    else if (b.of === a.screen || a.of === b.screen) kind = 'state';
    else if (a.tone === 'error' || b.tone === 'error') kind = 'error';
    else kind = b.order < a.order ? 'loop' : 'branch';
    // a link no flow connects: navigation most of the time (a tab bar, an edit button), so it is drawn only when it is a
    // state and its step, or a way back to an earlier step of the main path
    if (fromLink && !(kind === 'state' || (kind === 'loop' && a.step && b.step))) {
      warnings.push({
        kind: 'undrawn-link',
        severity: 'info',
        screen: from,
        message: `${named(from)} links to ${named(to)}, but no flow goes from one to the other, so the diagram does not draw it`,
      });

      return;
    }
    const e: GEdge = {
      id: `${a.id}>${b.id}`,
      from: a.id,
      to: b.id,
      target: to,
      kind,
      label: label?.text,
      full: label?.full,
      wait: label?.wait,
      dashed: false,
      tone: kind === 'error' ? 'error' : 'normal',
      group: kind === 'loop' ? 'loops' : kind === 'error' ? 'errors' : undefined,
      flows: new Set(flow ? [flow.key] : []),
      ord: ord++,
    };

    seen.set(k, e);
    edges.push(e);
  };
  const members = live.filter((l) => g.flows.includes(l.flow));

  for (const l of [...members].sort((p, q) => (p.flow === g.main ? -1 : 0) - (q.flow === g.main ? -1 : 0)))
    l.seq.forEach((id, i) => {
      const next = l.seq[i + 1];

      if (next !== undefined) add(id, next, l.flow, labelOf(input.links, id, next));
    });
  for (const n of g.nodes.values()) if (n.of) add(n.of, n.screen, undefined, labelOf(input.links, n.of, n.screen));
  for (const n of [...g.nodes.values()]) {
    if (!input.links) break;
    for (const t of targetsOf(input.links, n.screen)) {
      // a tab of a row the page repeats is navigation, not a way of this screen: no arrow from every screen that shows
      // the row (a way to it that a flow declares was drawn above)
      if (t === n.screen || tabs?.get(n.screen)?.has(t)) continue;
      if (g.nodes.has(t)) add(n.screen, t, undefined, labelOf(input.links, n.screen, t), true);
      // a small card of a screen another feature draws: its ways out are drawn from the live card
      else if (n.ref || input.shared?.has(t)) continue;
      else if (owner.has(t)) {
        cross.push({ from: n.id, to: t, label: labelOf(input.links, n.screen, t), target: owner.get(t)! });
      } else if (!input.elsewhere?.(t) && input.exists(t))
        warnings.push({
          kind: 'unshown-link',
          severity: 'warning',
          screen: n.screen,
          message: `${named(n.screen)} links to ${named(t)}, which no feature on this page shows`,
        });
    }
  }
  // a state that links back to its step is a loop
  const loops = new Set<string>();

  for (const n of g.nodes.values())
    if (n.kind === 'state' && n.group === 'states' && n.of && seen.has(`${n.screen}\u0000${n.of}`)) loops.add(n.screen);
  // the hints must name screens that are drawn
  for (const id of Object.keys(g.place))
    if (!g.nodes.has(id))
      warnings.push({
        kind: 'unknown-hint',
        severity: 'warning',
        screen: id,
        message: `${g.key}: the layout hint for "${id}" names a screen this feature does not draw`,
      });

  return { edges, cross, loops, warnings };
};

/**
 * The structure of a page: its features with their cards and arrows, which feature draws each screen live, and what no
 * longer matches the project. `prefer`: a flow of the feature drawn on its own diagram, whose screens are then live there.
 */
export const buildStructure = (input: DiagramInput, prefer?: string): Structure => {
  const named = namer(input);
  const read = readFlows(input);
  const { live, states } = read;
  const screens = screensOfFlows(live, states);
  const lists = featuresOf(live, screens);
  const main = (k: number) => mainFlowOf(live, lists[k]!);
  const ownerOf = ownersOf(live, lists, screens, prefer);
  const warnings = [...read.warnings, ...stateConflicts(live, lists, states, named)];
  const groups: Group[] = [];

  for (const members of lists) {
    const built = buildFeature(groups.length, members, live, states, { of: ownerOf, main }, input.nameOf);

    groups.push(built.group);
    warnings.push(...built.warnings);
  }
  // who draws a screen live was decided once, by ownersOf (each feature drew it live there and a small card elsewhere);
  // `owner` is that decision for the screens that are drawn
  const drawn = new Set(groups.flatMap((g) => [...g.nodes.values()].filter((n) => !n.ref).map((n) => n.screen)));
  const owner = new Map([...ownerOf].filter(([screen]) => drawn.has(screen)));
  // the navigation this page repeats, besides the project's: what most of its screens link to, and its rows of tabs
  const nav = input.links ? pageNavigation(screens.flat(), input.links) : undefined;
  const shared = nav?.shared.size ? new Set([...(input.shared ?? []), ...nav.shared]) : input.shared;
  for (const g of groups) {
    const wired = wireFeature(g, live, { ...input, shared }, owner, named, nav?.tabs);

    g.edges.push(...wired.edges);
    g.cross.push(...wired.cross);
    for (const n of g.nodes.values())
      if (wired.loops.has(n.screen)) {
        n.group = 'loops';
        n.tag = 'Loop';
      }
    warnings.push(...wired.warnings);
  }

  return { groups, owner, warnings };
};
