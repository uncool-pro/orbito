// The layout engine's output, kept in the repository so that any move fails a test: where every field, card, arrow
// and label of the Flows view (`buildDiagram`) and the board (`layoutBoard`, Approved and Latest, with the interface
// each card carries, `cardUi`) stands, for the demo project and the synthetic pages of the tests. The other tests of
// the engine are relational (no overlaps, A left of B) and stay green when everything moves by a few pixels; this one
// does not.
//
// Two kinds of file in `__golden__/`:
// - `*.layout.txt`: readable, one line per field, card and arrow (numbers to 0.01), for the views people open first:
//   the demo's pages as they open in Flows, and each page of the demo's board in Approved and Latest; a synthetic page
//   with everything shown and its board with the room for the cards' interface.
// - `fingerprints.txt`: one line per case, a short hash of the whole output (every field, numbers to 0.01): every page
//   and feature of the demo and of two synthetic pages under all 16 combinations of the Show filter, and the board of
//   every page and feature, with and without links.
//
// A layout change you mean (a new spacing, a new rule in a phase) changes these files. Update them with
//   npx vitest run packages/viewer/test/layout-golden.test.ts -u
// and read the diff of the `.layout.txt` files in the pull request: it shows what moved. A refactor must leave them
// as they are. The demo's input is frozen in `__golden__/demo-input.json` (its links come from the board's probe, in a
// browser); refresh it only on purpose, with `scripts/golden/capture.ts`.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import {
  BUILT_IN_VIEWPORTS,
  boardFeatures,
  buildDiagram,
  changes,
  checkFlows,
  diagramFeatures,
  diagramInputFor,
  layoutBoard,
  SHOW_FEATURE,
  SHOW_PAGE,
  screenName,
  sharedTargets,
} from '@uncool-pro/orbito-core';
import type {
  BoardInput,
  BoardLayout,
  ChangeView,
  Diagram,
  DiagramEdge,
  DiagramInput,
  DiagramNode,
  DiagramShow,
  LinkMap,
  Page,
  Screen,
} from '@uncool-pro/orbito-core';
import { describe, expect, it } from 'vitest';

import { featuresPage, oneFeature } from '../../core/test/synthetic';
import { cardUi } from '../src/board/view';

const GOLDEN = new URL('./__golden__/', import.meta.url);

type Fixture = { pages: Page[]; screens: Omit<Screen, 'component'>[]; links: LinkMap };

/** A number to 0.01: what a person could ever see move, and the same on every machine. */
const n = (v: number) => {
  const r = Math.round(v * 100) / 100;

  return Object.is(r, -0) ? 0 : r;
};
const box = (r: { x: number; y: number; w: number; h: number }) => `${n(r.x)} ${n(r.y)} ${n(r.w)}x${n(r.h)}`;
const fingerprint = (value: unknown) =>
  createHash('sha256')
    .update(JSON.stringify(value, (_, v) => (typeof v === 'number' ? n(v) : v)))
    .digest('hex')
    .slice(0, 16);

const nodeLine = (x: DiagramNode) => `  ${x.ref ? `ref ${x.id} -> ${x.ref.field}` : `${x.kind} ${x.id}`} ${box(x)}`;
const edgeLine = (e: DiagramEdge) =>
  `  ${e.dashed ? 'dashed ' : ''}${e.kind} ${e.id}: ${e.pts.map((p) => `${n(p.x)},${n(p.y)}`).join(' ')}${
    e.labelRect ? ` | "${e.label}" ${box(e.labelRect)}` : ''
  }`;
const fieldLines = (fields: Diagram['fields']) => fields.map((f) => `  field ${f.key} ${box(f)} name ${box(f.head)}`);

const readDiagram = (title: string, d: Diagram) =>
  [
    `${title}: ${n(d.w)}x${n(d.h)}`,
    ...fieldLines(d.fields),
    ...d.nodes.map(nodeLine),
    ...d.edges.map(edgeLine),
    ...d.warnings.map((w) => `  warning ${JSON.stringify(w)}`),
  ].join('\n');
const readBoard = (title: string, b: BoardLayout) =>
  [
    `${title}: ${n(b.w)}x${n(b.h)}`,
    ...fieldLines(b.fields),
    ...b.cards.map((c) => `  ${c.kind} ${c.key} ${box(c)} screen ${box(c.frame)} x${n(c.frame.scale)}`),
    ...b.refs.map(nodeLine),
    ...b.exits.map(nodeLine),
    ...b.edges.map(edgeLine),
  ].join('\n');

/** Every combination of the Show filter: each group shown or hidden on its own. */
const EVERY_SHOW: DiagramShow[] = Array.from({ length: 16 }, (_, i) => ({
  states: !!(i & 1),
  loops: !!(i & 2),
  errors: !!(i & 4),
  other: !!(i & 8),
}));
const showName = (s: DiagramShow) =>
  (['states', 'loops', 'errors', 'other'] as const).map((k) => (s[k] ? k : `-${k}`)).join(',');

const prints: string[] = [];
const print = (name: string, value: unknown) => prints.push(`${name}  ${fingerprint(value)}`);

/** The Flows view of a page and of each of its features, under every Show filter. */
const flowsPrints = (name: string, input: DiagramInput) => {
  for (const show of EVERY_SHOW)
    print(`${name} flows page ${showName(show)}`, buildDiagram(input, { level: 'page', show }));
  for (const f of diagramFeatures(input))
    for (const show of EVERY_SHOW)
      print(
        `${name} flows ${f.key} ${showName(show)}`,
        buildDiagram(input, { level: 'feature', flowKey: f.flows[0]!, show }),
      );
  print(`${name} check-flows`, checkFlows(input));
};

// the demo project
const demo = JSON.parse(readFileSync(new URL('demo-input.json', GOLDEN), 'utf8')) as Fixture;
const demoScreens = new Map(demo.screens.map((s) => [s.id, { ...s, component: null } as Screen]));
const demoEnv = (links: LinkMap | null) => ({
  exists: (id: string) => demoScreens.has(id),
  nameOf: (id: string) => {
    const s = demoScreens.get(id);

    return s ? screenName(s) : id;
  },
  links,
  shared: links ? sharedTargets(links) : undefined,
});
/** The board of a page as `Board` asks for it: the flows and links of the view, and the interface each card carries. */
const demoBoards = (links: LinkMap | null) => {
  const ch = changes(demo.pages, { exists: (id) => demoScreens.has(id) });

  return (['approved', 'latest'] as ChangeView[]).flatMap((view) => {
    const inView = ch.view(view, {});

    return demo.pages.map((page) => {
      const viewPage = { ...page, flows: inView.flows(page.flows) };
      const input: BoardInput = {
        pages: demo.pages,
        page: viewPage,
        screens: demoScreens,
        viewports: BUILT_IN_VIEWPORTS,
        links: links ? inView.links(links) : null,
        shared: links ? sharedTargets(links) : new Set(),
        ui: cardUi(ch, view, inView),
        room: (id) => ch.touching(id).length > 0,
      };

      return { view, page: viewPage, input };
    });
  });
};

describe('the layout does not move', () => {
  it('draws the demo as before (readable)', async () => {
    const flows = demo.pages.map((p) =>
      readDiagram(
        `flows ${p.key}`,
        buildDiagram(diagramInputFor(demo.pages, p, demoEnv(demo.links)), { level: 'page', show: SHOW_PAGE }),
      ),
    );
    const boards = demoBoards(demo.links).map((b) => readBoard(`board ${b.view} ${b.page.key}`, layoutBoard(b.input)));

    await expect(`${flows.join('\n\n')}\n`).toMatchFileSnapshot('./__golden__/demo-flows.layout.txt');
    await expect(`${boards.join('\n\n')}\n`).toMatchFileSnapshot('./__golden__/demo-board.layout.txt');
  });

  it('draws a synthetic page as before (readable)', async () => {
    const s = featuresPage(20);
    const page: Page = { key: 'p', name: 'P', flows: s.input.flows };
    const ids = new Set(s.input.flows.flatMap((f) => [...f.screens, ...(f.states ?? []).map((st) => st.screen)]));
    const screens = new Map(
      [...ids].map((id) => [
        id,
        { id, title: id, viewport: s.web(id) ? 'desktop' : 'mobile', file: `${id}.tsx`, component: null } as Screen,
      ]),
    );
    const all = { states: true, loops: true, errors: true, other: true };
    const text = [
      readDiagram('flows', buildDiagram(s.input, { level: 'page', show: all })),
      readBoard(
        'board',
        layoutBoard({
          pages: [page],
          page,
          screens,
          viewports: BUILT_IN_VIEWPORTS,
          links: s.links,
          ui: s.ui,
          room: (id) => s.ui(id).below,
        }),
      ),
    ];

    await expect(`${text.join('\n\n')}\n`).toMatchFileSnapshot('./__golden__/synthetic.layout.txt');
  });

  it('gives every view, feature and Show filter the same output as before (fingerprints)', async () => {
    prints.length = 0;
    for (const links of [demo.links, null]) {
      const name = links ? 'demo' : 'demo-nolinks';

      for (const p of demo.pages) flowsPrints(`${name} ${p.key}`, diagramInputFor(demo.pages, p, demoEnv(links)));
      for (const b of demoBoards(links)) {
        const at = `${name} board ${b.view} ${b.page.key}`;

        print(`${at} page`, layoutBoard(b.input));
        print(`${at} features`, boardFeatures(b.input));
        for (const f of b.page.flows) print(`${at} ${f.key}`, layoutBoard({ ...b.input, flowKey: f.key }));
      }
    }
    for (const [key, s] of [
      ['features-20', featuresPage(20)],
      ['one-40', oneFeature(40)],
    ] as const) {
      flowsPrints(key, s.input);
      const page: Page = { key: 'p', name: 'P', flows: s.input.flows };
      const ids = new Set(s.input.flows.flatMap((f) => [...f.screens, ...(f.states ?? []).map((st) => st.screen)]));
      const screens = new Map(
        [...ids].map((id) => [
          id,
          { id, title: id, viewport: s.web(id) ? 'desktop' : 'mobile', file: `${id}.tsx`, component: null } as Screen,
        ]),
      );
      const board = { pages: [page], page, screens, viewports: BUILT_IN_VIEWPORTS, links: s.links };

      print(`${key} board`, layoutBoard(board));
      print(`${key} board ui`, layoutBoard({ ...board, ui: s.ui }));
      print(`${key} board ui room`, layoutBoard({ ...board, ui: s.ui, room: (id) => s.ui(id).below }));
      print(`${key} board nolinks`, layoutBoard({ ...board, links: null }));
    }
    print('features-120 flows page', buildDiagram(featuresPage(120).input, { level: 'page', show: SHOW_PAGE }));
    print(
      'one-120 flows feature',
      buildDiagram(oneFeature(120).input, { level: 'feature', flowKey: 'M', show: SHOW_FEATURE }),
    );

    await expect(`${prints.join('\n')}\n`).toMatchFileSnapshot('./__golden__/fingerprints.txt');
  });
});
