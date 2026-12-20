import { StrictMode, useEffect, useMemo, useState } from 'react';
import type { ComponentType } from 'react';
import { createRoot } from 'react-dom/client';

import { changes, linkSources, screenName, sharedTargets } from '@uncool-pro/orbito-core';
import type {
  LinkMap,
  Project,
  ProjectProblem,
  Requirement,
  SatelliteView,
  StatusFile,
  Team,
} from '@uncool-pro/orbito-core';
import { registerParents } from '@uncool-pro/orbito-runtime';

import { App, useHash } from './app/App';
import { ErrorBoundary } from './app/ErrorBoundary';
import { setFavicon } from './app/Logo';
import { ViewerContext } from './app/context';
import { usePushedSatellites } from './app/satellitesLive';
import { ShellProvider } from './app/shell/state';
import { Tooltips } from './app/Tooltips';
import type { DsData, ViewerState } from './app/context';
import { parseRoute } from './app/routes';
import { probeLinks } from './board/probe';
import { pageScreens } from './board/probeOrder';
import { MESSAGES, MessagesContext } from './i18n';
import { initComments } from './comments';
import type { CommentsFile } from './comments';
import { initSettings } from './settings';
import { initStatuses } from './status';
import './viewer.css';

export type LoadedProject = {
  project: Project<ComponentType>;
  problems: ProjectProblem[];
  statuses: StatusFile;
  comments?: CommentsFile;
  dev: boolean;
  ds: DsData;
  team?: Team | null;
  requirements?: Requirement[];
  /** The satellites of this project and what each person has on (`.orbito/satellites*.json`); absent before 0.9.80. */
  satellites?: SatelliteView[];
  /** `.orbito/process.md` as text: the design process state and its progress; absent before 0.9.80, `null` without the file. */
  processState?: string | null;
  /** The notes next to the screens (`<id>.why.md`), by screen id; absent before 0.9.80. */
  notes?: Record<string, string>;
  /** The team's settings (`.orbito/settings.json`), read-only in a build; the person's own come from the dev server. Absent before 0.9.72. */
  settings?: { team?: unknown };
};

/** The app with the last line of defence: a message instead of an empty page, cleared when the person goes elsewhere. */
const GuardedApp = () => (
  <ErrorBoundary name="Orbito" resetKey={useHash()}>
    <App />
  </ErrorBoundary>
);

const Root = ({ loaded }: { loaded: LoadedProject }) => {
  const [links, setLinks] = useState<LinkMap | null>(null);

  useEffect(() => {
    let live = true;
    // a probe that is no longer wanted (the project changed, or React ran this effect twice in dev) stops at once
    const stop = new AbortController();

    // the page on screen first: its arrows show while the rest of the project is still being read
    const route = parseRoute(window.location.hash);
    const page =
      route.view === 'board' || route.view === 'flows'
        ? (loaded.project.pages.find((p) => p.key === route.page) ?? loaded.project.pages[0])
        : undefined;
    const first = page && {
      ids: pageScreens(page),
      done: (l: LinkMap) => {
        if (live) setLinks(l);
      },
    };

    probeLinks(loaded.project, stop.signal, first)
      .catch((err: unknown) => {
        // without links the board still shows every screen, only the arrows are missing
        console.error('[orbito] could not read the links of the screens', err);

        return {} as LinkMap;
      })
      .then((l) => {
        if (!live) return;
        setLinks(l);
        // read by agents (e.g. to check that every flow step is reachable)
        (window as unknown as Record<string, unknown>).__orbito = {
          screens: loaded.project.screens.map(({ component: _c, ...s }) => s),
          pages: loaded.project.pages,
          links: l,
          problems: loaded.problems,
        };
      });

    return () => {
      live = false;
      stop.abort();
    };
  }, [loaded]);

  // worked out once here, not in every view that asks: every screen by id, the changes waiting for approval (once per
  // project, not again when the links arrive), and the links read both ways
  const ofProject = useMemo(() => {
    const screens = new Map(loaded.project.screens.map((s) => [s.id, s]));

    return { screens, changes: changes(loaded.project.pages, { exists: (id) => screens.has(id) }) };
  }, [loaded]);
  // a satellite switched on or off arrives in place (no reload): its list and the team it brings
  const pushed = usePushedSatellites();
  const value = useMemo((): ViewerState => {
    const { screens } = ofProject;

    return {
      project: loaded.project,
      problems: loaded.problems,
      ds: loaded.ds,
      team: pushed ? pushed.team : (loaded.team ?? null),
      satellites: pushed ? pushed.satellites : (loaded.satellites ?? null),
      processState: loaded.processState ?? null,
      notes: loaded.notes ?? {},
      dev: loaded.dev,
      links,
      sources: links ? linkSources(links) : new Map(),
      shared: links ? sharedTargets(links) : new Set(),
      screens,
      changes: ofProject.changes,
      nameOf: (id) => {
        const s = screens.get(id);

        return s ? screenName(s) : id;
      },
    };
  }, [loaded, links, ofProject, pushed]);

  return (
    <ViewerContext.Provider value={value}>
      <MessagesContext.Provider value={MESSAGES}>
        <ShellProvider>
          <GuardedApp />
          <Tooltips />
        </ShellProvider>
      </MessagesContext.Provider>
    </ViewerContext.Provider>
  );
};

/** Mounts the viewer (overview, board, screens) for a project loaded by `@uncool-pro/orbito-vite-plugin`. */
export const mount = (loaded: LoadedProject, container: HTMLElement | null = document.getElementById('root')) => {
  if (!container) throw new Error('orbito: no #root element');
  registerParents(loaded.project.screens);
  // tokens.json -> CSS variables, so screens and the catalog read the same values
  const style =
    document.getElementById('pd-tokens') ??
    document.head.appendChild(Object.assign(document.createElement('style'), { id: 'pd-tokens' }));

  style.textContent = loaded.ds.css;
  // the typefaces the tokens name (design-system/fonts.css), shared with the static export
  const fonts =
    document.getElementById('pd-fonts') ??
    document.head.appendChild(Object.assign(document.createElement('style'), { id: 'pd-fonts' }));

  fonts.textContent = loaded.ds.fonts ?? '';
  initStatuses(loaded.statuses, loaded.dev);
  initComments(loaded.comments, loaded.dev);
  initSettings(loaded.settings, loaded.dev);
  setFavicon();
  loaded.problems.forEach((p) =>
    console[p.level === 'error' ? 'error' : 'warn'](`[orbito] ${p.file ? `${p.file}: ` : ''}${p.message}`),
  );
  const root = createRoot(container);

  root.render(
    <StrictMode>
      <Root loaded={loaded} />
    </StrictMode>,
  );

  return root;
};

export { parseFindings } from './board/findings';
export * from './canvas/camera';
