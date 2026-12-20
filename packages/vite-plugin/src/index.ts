// Vite plugin of Orbito.
//
// 1. `virtual:orbito/project` — the project, assembled from the file convention (no hand-kept registry):
//      orbito.config.ts                      project settings
//      screens/**/<id>.screen.tsx        default export = screen component, `meta` = defineScreen({...})
//      flows/**/*.flow.ts                default export = definePage({...})
//      .orbito/status.json                   feature statuses and stages (inlined into the build, read-only there)
//      .orbito/settings.json                 the team's settings (inlined into the build); the person's own, `.orbito/local/settings.json`, is never in the build
//      .orbito/process.md                    the design process state, with its progress section (as text)
//      design-system/tokens.json         tokens -> CSS variables (injected by the viewer)
//      design-system/fonts.css           optional: @font-face / @import of the typefaces the tokens name (injected too)
//      design-system/**/*.docs.tsx       component docs and variants for the catalog
//      requirements/**/*.md              the stories, shown next to the screens that implement them
//      comments/<screen-id>/*.md         comments on screens
//      .claude/skills, .claude/agents    the team (Orbito → agents → skills) for the skills map; in the tool repo: skills/, agents/
//    plus the design-system report (`orbito check ds`), recomputed when design-system/ or screens/ change.
// 2. Dev endpoints: endpoints.ts. The team: team.ts. The status file: status.ts. The comments: comments.ts.
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { searchForWorkspaceRoot } from 'vite';
import type { HotPayload, Plugin, ViteDevServer } from 'vite';

import { analyzeProject } from '@uncool-pro/orbito-cli/analyze';
import { toolVersion } from '@uncool-pro/orbito-cli/install';
import { personalPlaces } from '@uncool-pro/orbito-cli/personal';
import {
  checkProjectVersion,
  MODEL_SETTINGS_PATH,
  PERSON_SETTINGS_PATH,
  PERSONAL_SATELLITES,
  PROJECT_FILE,
  parseRequirements,
  SCREEN_NOTE_MAX,
  screenNoteIdOf,
  TEAM_SETTINGS_PATH,
  tokensToCss,
} from '@uncool-pro/orbito-core';
import type { DsReport, ProjectProblem, Requirement, TokenFile } from '@uncool-pro/orbito-core';

import { readComments } from './comments.ts';
import { devEndpoints } from './endpoints.ts';
import { inside, readJson, readProjectText, walkFiles } from './files.ts';
import { failedReport } from './report.ts';
import { readSatelliteViews } from './satellites.ts';
import { sealedProblems } from './sealed.ts';
import { modeOf, mountProblems, readSettings } from './settings.ts';
import { readStatus, STATUS_PATH, statusProblems } from './status.ts';
import { readTeam, teamDirs } from './team.ts';

const VIRTUAL = 'virtual:orbito/project';
const RESOLVED = `\0${VIRTUAL}`;
/** The design process state: which process, and how far it got (`## Process progress`); read as text by the viewer. */
const PROCESS_FILE = '.orbito/process.md';
const COMMENTS_DIR = 'comments';
const FONTS_FILE = 'design-system/fonts.css';
/** The profiles behind the model mode, shown on the skills map: a change reloads the board (the person's own choice of mode is pushed instead, see `settingsChanged`). */
const SETTINGS_FILES = ['.orbito/models.json'];
/** The team's and the person's choice of satellites (in a project not updated yet, also the old place), and what was installed: a change is pushed to the board in place. */
const SATELLITE_FILES = [
  '.orbito/satellites.json',
  ...personalPlaces(PERSONAL_SATELLITES),
  '.orbito/managed.json',
  '.orbito/managed.local.json',
];
/** The person's model mode, also in its old place in a project not updated yet: it is pushed to the open board. */
const MODEL_FILES = personalPlaces(MODEL_SETTINGS_PATH);
// the tool's packages: linked from outside the project (file: dependencies), the dev server must be allowed to serve them
const PACKAGES_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
/**
 * What the dev server compiles as soon as it starts, before anyone asks: the board loads every screen when it opens,
 * and compiling a project of a hundred screens and more on that first request made the first open take seconds (more
 * in Docker, where every file is read through the container's mount). Files a project does not have are skipped.
 */
/** The project's files the virtual module loads, as globs from the project's root (the module and the warmup share them). */
const PROJECT_GLOBS = {
  screens: '/screens/**/*.screen.{tsx,jsx}',
  flows: '/flows/**/*.flow.{ts,tsx,js}',
  docs: '/design-system/**/*.docs.{tsx,jsx}',
} as const;
export const WARMUP = ['./src/main.{ts,tsx,js,jsx}', ...Object.values(PROJECT_GLOBS).map((g) => `.${g}`)];
// the version of the Orbito running this server, for comparing with the one that last updated the project
const ENGINE_VERSION = toolVersion(resolve(PACKAGES_ROOT, '..'));

/** What the project's `.orbito/project.json` says about its version, as problems for the board. Never throws. */
const projectVersionProblems = (root: string) => {
  const file = resolve(root, PROJECT_FILE);

  try {
    return checkProjectVersion(existsSync(file) ? readFileSync(file, 'utf8') : null, ENGINE_VERSION);
  } catch {
    return [];
  }
};

/** The stories in `requirements/**\/*.md` (the local mirror of the tracker), for the screen details. */
const readRequirements = (root: string): Requirement[] => {
  // the one walk of the project: a link that leads out of the project is not a requirements file of this project
  return walkFiles(root, resolve(root, 'requirements'), { match: /.md$/ })
    .map((f) => relative(root, f).split(sep).join('/'))
    .sort()
    .flatMap((rel) => parseRequirements(rel, readFileSync(resolve(root, rel), 'utf8')));
};

/**
 * The notes next to the screens (`screens/**\/<id>.why.md`), by screen id: why each screen is like this, for whoever
 * presents a rapid prototype. Read as text, cut at a size a person reads; never part of an exported prototype.
 */
const readScreenNotes = (root: string): { notes: Record<string, string>; problems: ProjectProblem[] } => {
  const screens = resolve(root, 'screens');
  const rel = (f: string) => relative(root, f).split(sep).join('/');
  const ids = new Set(walkFiles(root, screens, { match: /\.screen\.tsx$/ }).map((f) => basename(f, '.screen.tsx')));
  const notes: Record<string, string> = {};
  const from: Record<string, string> = {};
  const problems: ProjectProblem[] = [];

  for (const file of walkFiles(root, screens, { match: /\.why\.md$/ })
    .map(rel)
    .sort()) {
    const id = screenNoteIdOf(file);
    const text = id ? readProjectText(root, file) : null;

    if (!id || !text) continue;
    // a note left behind when its screen was renamed or removed, and two notes for one screen: both said, never guessed
    if (!ids.has(id))
      problems.push({
        level: 'warning',
        file,
        message: `a note for the screen "${id}", which does not exist: rename it after its screen, or remove it`,
      });
    else if (from[id])
      problems.push({
        level: 'warning',
        file,
        message: `a second note for the screen "${id}" (the first is ${from[id]}): keep one`,
      });
    else {
      notes[id] = text.slice(0, SCREEN_NOTE_MAX);
      from[id] = file;
    }
  }

  return { notes, problems };
};

export type OrbitoOptions = {
  /** The project config file, relative to the Vite root (default `orbito.config.ts`). */
  config?: string;
};

export default function orbito(options: OrbitoOptions = {}): Plugin {
  let root = process.cwd();
  let dev = false;
  /** The team's model mode as last read: a change of it reloads the board (it is read once), a change of the switches does not. */
  let models: string | undefined;
  /** The model mode in use as last read: the skills map shows each role's model in it, so a move of it sends the team again. */
  let mode: string | undefined;

  /**
   * The project module carries everything read from files (statuses, comments, tokens, the report, the team): after a
   * change it is forgotten, so the next load reads the files again. `message` is what the open board gets: its new data
   * without a reload, or a full reload when the change is not something the board can take in place.
   */
  const refresh = (server: ViteDevServer, message?: HotPayload) => {
    const mod = server.moduleGraph.getModuleById(RESOLVED);

    if (mod) server.moduleGraph.invalidateModule(mod);
    if (message) server.ws.send(message);
  };
  const reload = (server: ViteDevServer) => refresh(server, { type: 'full-reload' });
  /** The settings files changed (from the board or by hand): the open board gets both, without a reload unless the model mode moved. */
  const settingsChanged = (server: ViteDevServer, rel: string): boolean => {
    if (rel !== TEAM_SETTINGS_PATH && rel !== PERSON_SETTINGS_PATH && !MODEL_FILES.includes(rel)) return false;
    const now = readSettings(root);
    const moved = rel === TEAM_SETTINGS_PATH && now.team.models !== models;

    models = now.team.models;
    if (moved) {
      reload(server);

      return true;
    }
    // the person's own mode: flipped on the board or by `orbito models`; the board takes it in place, with the team as it
    // works in the new mode (each role's model), so nothing reloads and the switch answers at once
    const inUse = modeOf(root).mode;
    const team = MODEL_FILES.includes(rel) && inUse !== mode ? readTeam(root) : null;

    mode = inUse;
    refresh(server, {
      type: 'custom',
      event: 'orbito:settings',
      data: { ...now, ...(team ? { teamInfo: team } : {}) },
    });

    return true;
  };
  /** The satellites' problems the board was loaded with: a push that would change them reloads instead, so no warning goes stale. */
  let shownSatelliteProblems = '[]';
  /** The satellites and the team they bring, as the board reads them, pushed to the open board (no reload). */
  const pushSatellites = (server: ViteDevServer) => {
    const { satellites, problems } = readSatelliteViews(root, resolve(PACKAGES_ROOT, '..'));

    if (JSON.stringify(problems) !== shownSatelliteProblems) return reload(server);
    refresh(server, { type: 'custom', event: 'orbito:satellites', data: { satellites, team: readTeam(root) } });
  };
  const pushComments = (server: ViteDevServer) =>
    refresh(server, { type: 'custom', event: 'orbito:comments', data: readComments(root) });

  return {
    name: 'orbito',
    configResolved(c) {
      root = c.root;
      dev = c.command === 'serve';
    },
    config(userConfig, { command }) {
      const projectRoot = resolve(userConfig.root ?? process.cwd());
      // only a dev server that people open warms up: not a build, not `orbito export` (a server in middleware mode)
      const warm = command === 'serve' && !userConfig.server?.middlewareMode;

      return {
        // one React for the project and the linked tool packages
        resolve: { dedupe: ['react', 'react-dom'] },
        server: {
          fs: { allow: [searchForWorkspaceRoot(projectRoot), PACKAGES_ROOT] },
          ...(warm ? { warmup: { clientFiles: WARMUP } } : {}),
        },
      };
    },
    resolveId(id) {
      return id === VIRTUAL ? RESOLVED : undefined;
    },
    load(id) {
      if (id !== RESOLVED) return undefined;
      const configPath = `/${(options.config ?? 'orbito.config.ts').replace(/^\/+/, '')}`;
      const statusPath = resolve(root, STATUS_PATH);
      const tokensPath = resolve(root, 'design-system/tokens.json');
      const fontsPath = resolve(root, FONTS_FILE);

      this.addWatchFile(statusPath);
      this.addWatchFile(tokensPath);
      // watching a missing file makes Vite resolve it as an import; a new fonts.css is picked up in configureServer
      if (existsSync(fontsPath)) this.addWatchFile(fontsPath);
      let report: DsReport;

      try {
        report = analyzeProject({ root });
      } catch (e) {
        this.warn(`design-system check failed: ${String(e)}`);
        report = failedReport(readJson<TokenFile>(tokensPath, {}), e);
      }
      const json = (value: unknown) => JSON.stringify(value);
      const { satellites, problems: satelliteProblems } = readSatelliteViews(root, resolve(PACKAGES_ROOT, '..'));

      shownSatelliteProblems = JSON.stringify(satelliteProblems);
      const screenNotes = readScreenNotes(root);
      const processState = readProjectText(root, PROCESS_FILE);
      const settings = readSettings(root);

      models = settings.team.models;
      mode = modeOf(root).mode;

      return [
        `import config from ${json(configPath)};`,
        `import { loadProject } from '@uncool-pro/orbito-core';`,
        // loaded one by one: a file that throws while loading becomes a problem on the board, not an empty page
        `const settle = async (files) => Object.fromEntries(await Promise.all(Object.entries(files).map(([file, load]) => load().then((m) => [file, m], (e) => [file, { loadError: String(e) }]))));`,
        `const screens = await settle(import.meta.glob(${json(PROJECT_GLOBS.screens)}));`,
        `const pages = await settle(import.meta.glob(${json(PROJECT_GLOBS.flows)}));`,
        `const docs = Object.values(await settle(import.meta.glob(${json(PROJECT_GLOBS.docs)}))).map((m) => m.default).filter(Boolean);`,
        `const { project, problems } = loadProject(config, screens, pages);`,
        // the project's version against this engine, first among the problems
        `problems.unshift(...${json([...projectVersionProblems(root), ...statusProblems(root), ...mountProblems(root), ...sealedProblems(root), ...satelliteProblems, ...screenNotes.problems])});`,
        `const ds = { tokens: ${json(report.tokens)}, css: ${json(tokensToCss(report.tokens))}, report: ${json(report)}, fonts: ${json(readProjectText(root, FONTS_FILE) ?? '')}, docs };`,
        `const team = ${json(readTeam(root))};`,
        `const requirements = ${json(readRequirements(root))};`,
        `const notes = ${json(screenNotes.notes)};`,
        `export default { project, problems, statuses: ${json(readStatus(root))}, comments: ${json(readComments(root))}, dev: ${dev}, ds, team, requirements, notes, satellites: ${json(satellites)}, processState: ${json(processState)}, settings: { team: ${json(settings.team)} } };`,
      ].join('\n');
    },
    configureServer(server) {
      // skills and agents (the skills map) may live outside the Vite root (the tool repository): watch them too
      const team = teamDirs(root);

      if (team) {
        server.watcher.add(team.watch);
        server.watcher.on('all', (_event, file) => {
          const changed = resolve(file);

          if (team.watch.some((dir) => inside(dir, changed))) reload(server);
        });
      }
      // a fonts.css or a settings file created while the server runs
      // (the settings files are answered first, by `settingsChanged`)
      const createdLater = [FONTS_FILE, PROJECT_FILE, PROCESS_FILE, ...SATELLITE_FILES].map((f) => resolve(root, f));

      const settingFile = (file: string) => relative(root, resolve(file)).split(sep).join('/');

      server.watcher.on('add', (file) => {
        if (settingsChanged(server, settingFile(file))) return;
        if (SATELLITE_FILES.includes(settingFile(file))) pushSatellites(server);
        else if (createdLater.includes(resolve(file))) reload(server);
      });
      // the personal file is removed when nothing is left in it: the board must see that too
      server.watcher.on('unlink', (file) => {
        if (settingsChanged(server, settingFile(file))) return;
        if (SATELLITE_FILES.includes(settingFile(file))) pushSatellites(server);
        else if (createdLater.includes(resolve(file))) reload(server);
      });
      // a comments file added or removed (the first comment on a screen, the last one gone, or Claude): push them all
      const commentsDir = resolve(root, COMMENTS_DIR);
      const commentsChanged = (file: string) => {
        if (inside(commentsDir, resolve(file))) pushComments(server);
      };

      server.watcher.add(commentsDir);
      server.watcher.on('add', commentsChanged);
      server.watcher.on('unlink', commentsChanged);
      server.middlewares.use(devEndpoints(root, resolve(PACKAGES_ROOT, '..')));
    },
    handleHotUpdate({ file, server }) {
      const rel = relative(root, resolve(file)).split(sep).join('/');

      // a status change, from the board or from Claude editing the file: send the file to the browser, no reload
      // (the board that made the change already shows the new value)
      if (rel === STATUS_PATH) {
        refresh(server, { type: 'custom', event: 'orbito:status', data: readStatus(root) });

        return [];
      }
      // the settings, the same way: the switches of the team and the name and role of this person
      if (settingsChanged(server, rel)) return [];
      // comments, the same way: added on the board or written by Claude
      if (rel.startsWith(`${COMMENTS_DIR}/`)) {
        pushComments(server);

        return [];
      }
      // a satellite switched on or off, or its description changed: the open board takes the list and the team in place
      if (SATELLITE_FILES.includes(rel) || /^satellites\/.*\/satellite\.json$/.test(rel)) {
        pushSatellites(server);

        return [];
      }
      // text and values the board cannot take in place: the model mode, the stories, the tokens and the typefaces
      if (
        SETTINGS_FILES.includes(rel) ||
        rel === PROJECT_FILE ||
        rel === PROCESS_FILE ||
        /^requirements\/.*\.md$/.test(rel) ||
        /^screens\/.*\.why\.md$/.test(rel) ||
        rel === 'design-system/tokens.json' ||
        rel === FONTS_FILE
      ) {
        reload(server);

        return [];
      }
      // code: Vite updates the modules itself; the project module carries the design-system report, so it is rebuilt too
      if (/^(design-system|screens|flows)\//.test(rel)) refresh(server);

      return undefined;
    },
  };
}
