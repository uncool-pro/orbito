// The layout engine's whole output, saved as JSON to prove that a refactor changes nothing: every field, card, arrow
// (with every point), label and warning of `buildDiagram` (the Flows view) and `layoutBoard` (the board, Approved and
// Latest), for every page and every feature of the projects captured by `capture.ts`, and for the synthetic pages of the
// tests, under every combination of the Show filter. Byte for byte: a refactor must leave every file the same. The
// repository keeps a smaller version of this as a test, packages/viewer/test/layout-golden.test.ts.
//
//   node scripts/golden/snapshot.ts --out <folder> --label before [--fixtures <folder>/<label>/fixtures]
//   node scripts/golden/snapshot.ts --out <folder> --label after --compare before
//
// `--fixtures` is a folder of `<project>.json` saved by `capture.ts` (pages, screens, links). With `--compare` it prints
// the files that differ and where, and exits with 1.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import {
  BUILT_IN_VIEWPORTS,
  boardFeatures,
  buildDiagram,
  changes,
  checkDiagram,
  checkFlows,
  diagramFeatures,
  diagramInputFor,
  layoutBoard,
  screenName,
  SHOW_FEATURE,
  SHOW_PAGE,
  sharedTargets,
} from '../../packages/core/src/index.ts';
import type {
  BoardInput,
  ChangeView,
  DiagramInput,
  DiagramShow,
  LinkMap,
  Page,
  Screen,
} from '../../packages/core/src/index.ts';
import { featuresPage, oneFeature } from '../../packages/core/test/synthetic.ts';
import { cardUi } from '../../packages/viewer/src/board/view.ts';

const { values } = parseArgs({
  options: {
    out: { type: 'string' },
    label: { type: 'string', default: 'run' },
    fixtures: { type: 'string' },
    compare: { type: 'string' },
  },
});
if (!values.out) throw new Error('--out <folder> is required');
const base = resolve(values.out);
const fixtures = resolve(values.fixtures ?? join(base, 'fixtures'));
const ALL = { states: true, loops: true, errors: true, other: true };
/** Every combination of the Show filter: each group shown or hidden on its own. */
const EVERY_SHOW: DiagramShow[] = Array.from({ length: 16 }, (_, i) => ({
  states: !!(i & 1),
  loops: !!(i & 2),
  errors: !!(i & 4),
  other: !!(i & 8),
}));
const showName = (s: DiagramShow) =>
  (['states', 'loops', 'errors', 'other'] as const).map((k) => (s[k] ? k : `no-${k}`)).join('_');
const results = new Map<string, unknown>();
const save = (key: string, value: unknown) => results.set(key, value);

type Fixture = { pages: Page[]; screens: Omit<Screen, 'component'>[]; links: LinkMap };

/** The Flows view: the page as it opens and with everything shown, and each feature, as `FlowsPage` asks for them. */
const flowsOf = (name: string, pages: Page[], env: Pick<DiagramInput, 'exists' | 'nameOf' | 'links' | 'shared'>) => {
  for (const page of pages) {
    const input = diagramInputFor(pages, page, env);
    const at = `${name}/flows/${page.key}`;

    save(`${at}/page`, buildDiagram(input, { level: 'page', show: SHOW_PAGE }));
    save(`${at}/page-all`, buildDiagram(input, { level: 'page', show: ALL }));
    save(`${at}/page-checks`, checkDiagram(buildDiagram(input, { level: 'page', show: SHOW_PAGE })));
    save(`${at}/check-flows`, checkFlows(input));
    save(`${at}/check-flows-cli`, checkFlows({ ...input, links: null }));
    for (const f of diagramFeatures(input))
      for (const key of f.flows) {
        save(`${at}/${key}`, buildDiagram(input, { level: 'feature', flowKey: key, show: SHOW_FEATURE }));
        save(`${at}/${key}-all`, buildDiagram(input, { level: 'feature', flowKey: key, show: ALL }));
      }
    // every combination of the Show filter, at the page and for each feature (the Flows view toggles each group)
    for (const show of EVERY_SHOW) {
      save(`${at}/show/page-${showName(show)}`, buildDiagram(input, { level: 'page', show }));
      for (const f of diagramFeatures(input))
        save(
          `${at}/show/${f.key}-${showName(show)}`,
          buildDiagram(input, { level: 'feature', flowKey: f.flows[0]!, show }),
        );
    }
  }
};

/** The board, as `Board` asks for it: the flows and links of the view, and the interface each card carries in it. */
const boardOf = (name: string, pages: Page[], screens: Map<string, Screen>, links: LinkMap | null) => {
  const ch = changes(pages, { exists: (id) => screens.has(id) });
  const shared = links ? sharedTargets(links) : new Set<string>();

  for (const view of ['approved', 'latest'] as ChangeView[]) {
    const inView = ch.view(view, {});
    // the interface each card carries, as the board works it out
    const ui = cardUi(ch, view, inView);
    const room = (id: string) => ch.touching(id).length > 0;

    for (const page of pages) {
      const viewPage = { ...page, flows: inView.flows(page.flows) };
      const input: BoardInput = {
        pages,
        page: viewPage,
        screens,
        viewports: BUILT_IN_VIEWPORTS,
        links: links ? inView.links(links) : null,
        shared,
        ui,
        room,
      };
      const at = `${name}/board-${view}/${page.key}`;

      save(`${at}/page`, layoutBoard(input));
      save(`${at}/features`, boardFeatures(input));
      for (const f of viewPage.flows) save(`${at}/${f.key}`, layoutBoard({ ...input, flowKey: f.key }));
    }
  }
};

const projects = existsSync(fixtures) ? readdirSync(fixtures).filter((f) => f.endsWith('.json')) : [];

for (const file of projects.sort()) {
  const name = file.replace(/\.json$/, '');
  const fx = JSON.parse(readFileSync(join(fixtures, file), 'utf8')) as Fixture;
  const screens = new Map(fx.screens.map((s) => [s.id, { ...s, component: null } as Screen]));
  const nameOf = (id: string) => {
    const s = screens.get(id);

    return s ? screenName(s) : id;
  };
  const exists = (id: string) => screens.has(id);

  flowsOf(name, fx.pages, { exists, nameOf, links: fx.links, shared: sharedTargets(fx.links) });
  flowsOf(`${name}-nolinks`, fx.pages, { exists, nameOf, links: null });
  boardOf(name, fx.pages, screens, fx.links);
  boardOf(`${name}-nolinks`, fx.pages, screens, null);
}

// the synthetic pages of the tests
for (const [key, s, flowKey] of [
  ['features-20', featuresPage(20), undefined],
  ['features-120', featuresPage(120), undefined],
  ['one-40', oneFeature(40), 'M'],
  ['one-120', oneFeature(120), 'M'],
] as const) {
  const page: Page = { key: 'p', name: 'P', flows: s.input.flows };
  const ids = new Set(s.input.flows.flatMap((f) => [...f.screens, ...(f.states ?? []).map((st) => st.screen)]));
  const screens = new Map(
    [...ids].map((id) => [
      id,
      { id, title: id, viewport: s.web(id) ? 'desktop' : 'mobile', file: `${id}.tsx`, component: null } as Screen,
    ]),
  );

  save(`synthetic/${key}/page`, buildDiagram(s.input, { level: 'page', show: SHOW_PAGE }));
  save(`synthetic/${key}/page-all`, buildDiagram(s.input, { level: 'page', show: ALL }));
  save(`synthetic/${key}/check-flows`, checkFlows(s.input));
  for (const f of diagramFeatures(s.input))
    save(`synthetic/${key}/${f.key}-all`, buildDiagram(s.input, { level: 'feature', flowKey: f.flows[0], show: ALL }));
  if (s.count <= 40)
    for (const show of EVERY_SHOW) {
      save(`synthetic/${key}/show/page-${showName(show)}`, buildDiagram(s.input, { level: 'page', show }));
      for (const f of diagramFeatures(s.input))
        save(
          `synthetic/${key}/show/${f.key}-${showName(show)}`,
          buildDiagram(s.input, { level: 'feature', flowKey: f.flows[0]!, show }),
        );
    }
  if (flowKey)
    save(`synthetic/${key}/feature`, buildDiagram(s.input, { level: 'feature', flowKey, show: SHOW_FEATURE }));
  const board = { pages: [page], page, screens, viewports: BUILT_IN_VIEWPORTS, links: s.links };

  save(`synthetic/${key}/board`, layoutBoard(board));
  save(`synthetic/${key}/board-ui`, layoutBoard({ ...board, ui: s.ui }));
  save(`synthetic/${key}/board-ui-room`, layoutBoard({ ...board, ui: s.ui, room: (id) => s.ui(id).below }));
}

const dir = join(base, values.label);

mkdirSync(dir, { recursive: true });
const written = new Map<string, string>();

for (const [key, value] of results) {
  const file = `${key.replace(/[^\w.-]+/g, '__')}.json`;

  written.set(file, JSON.stringify(value, null, 1));
  writeFileSync(join(dir, file), written.get(file)!);
}
console.log(`${results.size} outputs saved in ${dir}`);

if (values.compare) {
  const was = join(base, values.compare);
  const before = new Set(readdirSync(was).filter((f) => f.endsWith('.json')));
  let differ = 0;

  for (const [file, text] of written) {
    if (!before.has(file)) {
      console.log(`new: ${file}`);
      differ++;
      continue;
    }
    before.delete(file);
    const old = readFileSync(join(was, file), 'utf8');

    if (old === text) continue;
    differ++;
    const a = old.split('\n');
    const b = text.split('\n');
    const at = a.findIndex((line, i) => line !== b[i]);

    console.log(`differs: ${file} (line ${at + 1})\n  before: ${a[at]?.trim()}\n  after:  ${b[at]?.trim()}`);
  }
  for (const file of before) {
    console.log(`gone: ${file}`);
    differ++;
  }
  console.log(differ ? `${differ} of ${written.size} differ` : `all ${written.size} identical to ${values.compare}`);
  if (differ) process.exitCode = 1;
}
