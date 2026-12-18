/**
 * A process drawn the way a designer draws a feature: the flows diagram (`diagram.ts`) does the layout, this module only
 * turns a process into its input. Pure: a graph in, a `DiagramInput` out.
 *
 * - The main row is the default road: from the first step, always the first road of a choice (what Orbito takes when it
 *   runs on its own).
 * - Every other road is a branch: it leaves where its choice is and runs on (first roads again) until it meets a step
 *   already drawn, where it rejoins, or until the process ends. Steps that run side by side (3a, 3b) are drawn the same
 *   way: the first in the row, the others as branches.
 * - A loop (a gate that sends work back) is a link to an earlier step: the diagram draws it in the channel above the row.
 * - The steps' names are their number and title; the roads' names are the arrows' labels.
 */
import type { DiagramInput } from './diagram.ts';
import type { Hotspot, LinkMap } from './links.ts';
import type { Flow } from './model.ts';
import type { ProcessEdge, ProcessGraph } from './process-graph.ts';

/** A road back's label: the name of its road when a choice names it, else its gate when short enough for an arrow, else a plain "if not passed". */
const loopLabel = (e: ProcessEdge) => {
  if (e.label) return `↺ ${e.label}`;
  const text = e.gate?.text ?? '';

  return text && text.length <= 28 ? `↺ ${text}` : '↺ if not passed';
};

const hotspot = (to: string, label: string, i: number): Hotspot => ({
  to,
  label,
  trigger: 'tap',
  x: 0,
  y: i * 10,
  w: 10,
  h: 10,
  belowFold: false,
});

export type ProcessDiagramInput = DiagramInput & {
  /** The steps of the main row, in order. */
  main: string[];
};

/** The flows-diagram input of a process. `name` names the main row (the process). */
export const processDiagramInput = (graph: ProcessGraph, name: string): ProcessDiagramInput => {
  const ids = graph.nodes.map((n) => n.id);
  const forward = (from: string) => graph.edges.filter((e) => e.from === from && e.kind !== 'loop');
  const flows: Flow[] = [];
  const drawn = new Set<string>();
  const onAFlow = new Set<string>();
  const pair = (a: string, b: string) => `${a}>${b}`;

  /** From `start`, the first roads until a step already drawn (kept, the rejoin) or the end. */
  const run = (start: string[]): string[] => {
    const path = [...start];
    let at = path[path.length - 1]!;

    while (true) {
      const next = forward(at)[0];

      if (!next) return path;
      path.push(next.to);
      if (drawn.has(next.to) || path.indexOf(next.to) < path.length - 1) return path;
      at = next.to;
    }
  };
  const add = (key: string, flowName: string, path: string[], kind: Flow['path']) => {
    flows.push({ key, name: flowName, screens: path, path: kind });
    for (const id of path) drawn.add(id);
    for (let i = 0; i + 1 < path.length; i++) onAFlow.add(pair(path[i]!, path[i + 1]!));
  };

  if (ids[0]) {
    drawn.add(ids[0]);
    add('main', name, run([ids[0]]), 'happy');
  }

  // branches, until every road that leaves a drawn step is on a flow
  for (let grew = true, k = 0; grew; ) {
    grew = false;
    for (const e of graph.edges) {
      if (e.kind === 'loop' || !drawn.has(e.from) || onAFlow.has(pair(e.from, e.to))) continue;
      const path = drawn.has(e.to) ? [e.from, e.to] : run([e.from, e.to]);

      add(`road-${++k}`, e.label ?? 'at the same time', path, 'alternative');
      grew = true;
    }
  }

  // a step nothing leads to (a broken table) still shows, as a feature of its own
  for (const id of ids) if (!drawn.has(id)) add(`alone-${id}`, id, run([id]), 'alternative');

  const links: LinkMap = {};

  graph.edges.forEach((e, i) => {
    const label = e.kind === 'loop' ? loopLabel(e) : (e.label ?? '');

    links[e.from] = [...(links[e.from] ?? []), hotspot(e.to, label, i)];
  });

  const names = new Map(graph.nodes.map((n) => [n.id, `${n.step.n}. ${n.step.title}`]));

  return {
    flows,
    links,
    exists: (id) => names.has(id),
    nameOf: (id) => names.get(id) ?? id,
    main: flows[0]?.screens ?? [],
  };
};
