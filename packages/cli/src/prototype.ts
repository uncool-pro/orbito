/**
 * `orbito export --prototype` and the board's Export button: the clickable prototype as a zip of static files, to host
 * anywhere or open in a browser. Only the app the mockups describe goes in: the screens of one view (Approved or Latest),
 * the design system they are built with and the links between them. Never Orbito itself (board, panels, island), nor
 * anything people wrote about the screens: comments, statuses and decisions, `.orbito/`, requirements, flows as data,
 * screen codes, titles and notes. Built and minified, no source maps.
 *
 * Two steps, both with the project's own Vite (its `vite.config` too, except in the container, as `orbito export`):
 *   1. the project is loaded in Node (screens, flows, config: the same globs as the board) and turned into a plan: which
 *      screens this view shows, in which frame, where each link leads (`planPrototype`, pure);
 *   2. a small entry is built from that plan (`prototype-app.tsx` and the module `virtual:orbito/prototype`, which
 *      carries only the plan's tables and imports only the planned screens), into a fresh folder in the system's
 *      temporary folder, never in the project; the folder is zipped and removed.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { changes, tokensToCss } from '@uncool-pro/orbito-core';
import type { ChangeView, Project, ProjectConfig, ProjectProblem, TokenFile } from '@uncool-pro/orbito-core';

import { readProjectJson, readProjectText, walkFiles } from './files.ts';
import { zipFiles } from './zip.ts';

/** The frame a screen is shown in: a device of this size, or a page that fills the window. */
export type PrototypeFrame = { key: string; width: number; height: number; kind: 'device' | 'page' };

/**
 * What the exported prototype knows, and nothing more. Screens are numbered (their place in `screens`, the address is
 * `#/<n + 1>`); ids appear only as the targets of links, because the screens' own code names them.
 */
export type PrototypePlan = {
  /** The screens this view shows, the first screen first: id (the link target), file and frame. */
  screens: { id: string; file: string; frame: PrototypeFrame; back?: string }[];
  /** Where a link to a screen id leads: a number in `screens`. An id this view does not show is not here. */
  to: Record<string, number>;
  /** Where a link leads when it depends on the screen it starts from (Latest: a new screen a change puts between two). */
  from: Record<number, Record<string, number>>;
};

/** The two views a prototype can be exported in, the board's Approved / Latest. */
export type PrototypeVersion = ChangeView;

/**
 * The plan for one view: the screens it shows, where each link leads, the first screen first (the first screen of the
 * first flow of the first page, as drawn in that view). Approved leaves out every screen of a change waiting for
 * approval; Latest shows each change's screen in the place of the one it replaces, as the board does, and leaves out the
 * screens nothing leads to any more (the replaced ones, and a change's version not drawn by default).
 */
export const planPrototype = <C>(project: Project<C>, view: PrototypeVersion): PrototypePlan => {
  const ids = new Set(project.screens.map((s) => s.id));
  const all = changes(project.pages, { exists: (id) => ids.has(id) });
  const inView = all.view(view);
  const shows = (id: string): boolean => {
    if (view === 'approved') return !all.of(id);

    return inView.shownIn(inView.placeOf(id) ?? id) === id;
  };
  const shown = project.screens.filter((s) => shows(s.id));
  const firstFlow = project.pages
    .flatMap((p) => inView.flows(p.flows))
    .find((f) => f.screens.some((id) => shown.some((s) => s.id === id)));
  const firstId = firstFlow?.screens.find((id) => shown.some((s) => s.id === id)) ?? shown[0]?.id;

  if (!firstId) throw new Error('the project has no screen to export');
  const ordered = [shown.find((s) => s.id === firstId)!, ...shown.filter((s) => s.id !== firstId)];
  const index = new Map(ordered.map((s, i) => [s.id, i]));
  const to: Record<string, number> = {};

  for (const id of ids) {
    const n = index.get(inView.screenFor(id));

    if (n !== undefined) to[id] = n;
  }
  const from: Record<number, Record<string, number>> = {};

  ordered.forEach((s, i) => {
    for (const id of ids) {
      const n = index.get(inView.screenFor(id, s.id));

      if (n !== undefined && n !== to[id]) from[i] = { ...from[i], [id]: n };
    }
  });

  return {
    screens: ordered.map((s) => {
      const vp = project.viewports[s.viewport!] ?? project.viewports[project.config.defaultViewport]!;

      return {
        id: s.id,
        file: s.file,
        frame: { key: vp.key, width: vp.width, height: vp.height, kind: vp.kind },
        ...(s.back && index.has(s.back) ? { back: s.back } : {}),
      };
    }),
    to,
    from,
  };
};

const PLAN_MODULE = 'virtual:orbito/prototype';
const LOAD_MODULE = 'virtual:orbito/prototype-load';
const APP = join(dirname(fileURLToPath(import.meta.url)), 'prototype-app.tsx');

/**
 * The slim module the exported app imports: the planned screens' components and the tables, nothing else. Not the
 * board's `virtual:orbito/project`, which carries requirements, comments, statuses, the team and the design-system report.
 */
export const planModule = (plan: PrototypePlan): string => {
  const json = (v: unknown) => JSON.stringify(v);

  return [
    ...plan.screens.map((s, i) => `import S${i} from ${json(`/${s.file.split(sep).join('/')}`)};`),
    `export const components = [${plan.screens.map((_, i) => `S${i}`).join(', ')}];`,
    `export const screens = ${json(plan.screens.map((s) => ({ id: s.id, frame: s.frame, ...(s.back ? { back: s.back } : {}) })))};`,
    `export const to = ${json(plan.to)};`,
    `export const from = ${json(plan.from)};`,
  ].join('\n');
};

/** The project as the board loads it (the same globs and `loadProject`), run in Node by Vite: only to make the plan. */
const loadModule = (hasConfig: boolean) =>
  [
    `import { loadProject } from '@uncool-pro/orbito-core';`,
    hasConfig ? `import config from '/orbito.config.ts';` : `const config = { title: 'Prototype' };`,
    // one by one: a file that does not load is left out of the prototype, as the board leaves it out
    `const settle = async (files) => Object.fromEntries(await Promise.all(Object.entries(files).map(([file, load]) => load().then((m) => [file, m], (e) => [file, { loadError: String(e) }]))));`,
    `export const load = async () => loadProject(config, await settle(import.meta.glob('/screens/**/*.screen.{tsx,jsx}')), await settle(import.meta.glob('/flows/**/*.flow.{ts,tsx,js}')));`,
  ].join('\n');

/** What a browser needs around the app: the screen starts from plain text, as on the board (`[data-pd-content]` there). */
const PAGE_CSS = `html, body { margin: 0; height: 100%; }
body { background: #e9e9ee; }
#app { position: fixed; inset: 0; overflow: hidden; }
.app { position: absolute; inset: 0; display: grid; place-items: center; overflow: hidden; }
.app__screen { flex: none; isolation: isolate; overflow: hidden; color: #0f1222; font: 400 16px / normal system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
.app__screen--framed { border-radius: 44px; box-shadow: 0 0 0 10px #0f1222, 0 24px 64px rgba(15, 18, 34, 0.28); }
.app__error { font: 14px / 1.5 system-ui, sans-serif; color: #5a6072; padding: 24px; }
`;

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The project's title as a file name: `Leafy — plant care` → `leafy-plant-care`. */
const slug = (title: string) =>
  title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'prototype';

export type PrototypeOptions = { root: string; version: PrototypeVersion };
export type PrototypeZip = {
  /** The archive. */
  zip: Buffer;
  /** A name for it: the project's title and the view, `leafy-plant-care-prototype-latest.zip`. */
  name: string;
  /** How many screens are in it, the id of the one it opens on, and the files of the archive. */
  screens: number;
  first: string;
  files: string[];
  /** Files of the project that did not load: their screens are not in the prototype. */
  problems: ProjectProblem[];
};

/** The project's own Vite config, as `orbito export` uses it: never in the container, where it is not run. */
const configFileOf = (root: string): string | false =>
  process.env.ORBITO_CONTAINER
    ? false
    : (['vite.config.ts', 'vite.config.mts', 'vite.config.js', 'vite.config.mjs']
        .map((f) => join(root, f))
        .find(existsSync) ?? false);

/** Builds the prototype of the project in `root`, in the view `version`, and returns it zipped. Writes nothing into the project. */
export const buildPrototype = async ({ root: given, version }: PrototypeOptions): Promise<PrototypeZip> => {
  const root = resolve(given);
  const vite = await import('vite');

  // the build below is Vite 8's (Rolldown): an older Vite would ignore it and build something else
  if (Number.parseInt(vite.version, 10) < 8)
    throw new Error(
      `Exporting the prototype needs Vite 8 or newer; this project has Vite ${vite.version}. Update vite in package.json.`,
    );
  // one fresh folder for everything this export writes: Vite's cache, the build, nothing in the project (read-only in a container)
  const work = mkdtempSync(join(tmpdir(), 'orbito-prototype-'));
  const configFile = configFileOf(root);
  // a production build, whatever the process runs as: a dev server (the board's endpoint) runs as development, and Vite
  // reads the mode of the JSX and of React from here. Put back when the export ends.
  const nodeEnv = process.env.NODE_ENV;

  process.env.NODE_ENV = 'production';
  try {
    const server = await vite.createServer({
      root,
      configFile,
      cacheDir: join(work, 'cache-load'),
      logLevel: 'error',
      appType: 'custom',
      server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      plugins: [
        {
          name: 'orbito-prototype-load',
          resolveId: (id: string) => (id === LOAD_MODULE ? `\0${LOAD_MODULE}` : undefined),
          load: (id: string) =>
            id === `\0${LOAD_MODULE}` ? loadModule(existsSync(join(root, 'orbito.config.ts'))) : undefined,
        },
      ],
    });
    let project: Project<unknown>;
    let problems: ProjectProblem[];

    try {
      ({ project, problems } = await (
        (await server.ssrLoadModule(LOAD_MODULE)) as {
          load: () => Promise<{ project: Project<unknown>; problems: ProjectProblem[] }>;
        }
      ).load());
    } finally {
      await server.close();
    }
    const plan = planPrototype(project, version);
    const out = join(work, 'out');

    await vite.build({
      root,
      configFile,
      cacheDir: join(work, 'cache-build'),
      logLevel: 'error',
      mode: 'production',
      base: './',
      // one React and one runtime for the screens and the app around them: the runtime keeps where links lead
      resolve: { dedupe: ['react', 'react-dom', '@uncool-pro/orbito-runtime'] },
      plugins: [
        {
          name: 'orbito-prototype',
          resolveId: (id: string) => (id === PLAN_MODULE ? `\0${PLAN_MODULE}` : undefined),
          load: (id: string) => (id === `\0${PLAN_MODULE}` ? planModule(plan) : undefined),
        },
      ],
      build: {
        outDir: out,
        emptyOutDir: true,
        sourcemap: false,
        minify: true,
        copyPublicDir: true,
        manifest: false,
        cssCodeSplit: false,
        modulePreload: false,
        reportCompressedSize: false,
        rolldownOptions: {
          input: { app: APP },
          // one classic script, no modules: a page opened from the disk (file://) may not load modules
          output: {
            format: 'iife',
            codeSplitting: false,
            entryFileNames: 'assets/app-[hash].js',
            assetFileNames: 'assets/[name]-[hash][extname]',
          },
        },
      },
    });
    const config = project.config as ProjectConfig;
    const built = walkFiles(out, out, { skip: new Set() })
      .map((f) => relative(out, f).split(sep).join('/'))
      .filter((f) => f !== 'index.html')
      .sort();
    const script = built.find((f) => /^assets\/app-[^/]+\.js$/.test(f));

    if (!script) throw new Error('the build made no script');
    const styles = built.filter((f) => /^assets\/[^/]+\.css$/.test(f));
    const tokens = tokensToCss(readProjectJson<TokenFile>(root, 'design-system/tokens.json', {}));
    const fonts = readProjectText(root, 'design-system/fonts.css') ?? '';
    const html = [
      '<!doctype html>',
      `<html lang="${escapeHtml(config.locale ?? 'en')}">`,
      '<head>',
      '<meta charset="utf-8" />',
      '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />',
      `<title>${escapeHtml(config.title)}</title>`,
      fonts.trim() ? `<style>\n${fonts.trim()}\n</style>` : '',
      `<style>\n${tokens}${PAGE_CSS}</style>`,
      ...styles.map((f) => `<link rel="stylesheet" href="./${f}" />`),
      `<script src="./${script}" defer></script>`,
      '</head>',
      '<body>',
      '<div id="app"></div>',
      '</body>',
      '</html>',
      '',
    ]
      .filter(Boolean)
      .join('\n');
    const files = ['index.html', ...built];
    const zip = zipFiles(
      files.map((name) => ({ name, data: name === 'index.html' ? html : readFileSync(join(out, name)) })),
    );

    return {
      zip,
      name: `${slug(config.title)}-prototype-${version}.zip`,
      screens: plan.screens.length,
      first: plan.screens[0]!.id,
      files,
      problems: problems.filter((p) => p.level === 'error' && p.file),
    };
  } finally {
    if (nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = nodeEnv;
    rmSync(work, { recursive: true, force: true });
  }
};
