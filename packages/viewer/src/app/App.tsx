import { useEffect, useMemo, useRef, useState } from 'react';

import { findScreen } from '@uncool-pro/orbito-core';

import { Board } from '../board/Board';
import { Catalog } from '../ds/Catalog';
import { busiestPage } from '../perf/collect';
import { PerfView } from '../perf/PerfView';
import { FlowsPage } from '../flows/FlowsView';
import { Settings } from './Settings';
import { ReviewPage } from '../review/ReviewPage';
import { SatellitesPage } from '../satellites/SatellitesPage';
import { useT } from '../i18n';
import { useViewer } from './context';
import {
  awayFrom,
  canvasHash,
  lastCanvasHash,
  parseRoute,
  rememberCanvas,
  SATELLITES_HASH,
  screenHash,
} from './routes';

import { pageOfScreen, Shell } from './shell/Shell';
import { useShell } from './shell/state';
import { NoSuchScreen, PageAway } from './NoSuchScreen';
import { ScreenView } from './ScreenView';
import { resetProtoZoom } from './protoZoom';

/** The address after `#`, as state: a new one renders again. */
export const useHash = () => {
  const [hash, setHash] = useState(window.location.hash);

  useEffect(() => {
    const on = () => setHash(window.location.hash);

    window.addEventListener('hashchange', on);
    // a redirect made during the first render (location.replace) can fire its hashchange before this listener exists
    on();

    return () => window.removeEventListener('hashchange', on);
  }, []);

  return hash;
};

export const App = () => {
  const { project, changes } = useViewer();
  const t = useT();
  const hash = useHash();
  const route = parseRoute(hash);
  const { changeView, versionChoices } = useShell();
  // The prototype follows the view: in Latest a link to a screen a change replaces (or that a change puts a new screen
  // before) leads to the newer screen. This is navigation, not the link probe: the links stay as they are drawn.
  const requested = route.view === 'screen' ? findScreen(project.screens, route.screen)?.id : undefined;
  const shownBefore = useRef<string | undefined>(undefined);
  const inView = useMemo(() => changes.view(changeView, versionChoices), [changes, changeView, versionChoices]);
  const target = requested ? inView.screenFor(requested, shownBefore.current) : undefined;

  useEffect(() => {
    shownBefore.current = target;
  }, [target]);

  // the prototype's zoom stays while you click from screen to screen, and is Fit again when you leave it
  const inPrototype = route.view === 'screen';

  useEffect(() => {
    if (!inPrototype) resetProtoZoom();
  }, [inPrototype]);

  if (route.view === 'board' || route.view === 'flows') {
    // a page or a feature the project does not have at this moment (its flows file is being written, or has an error)
    // keeps its address: it is never rewritten to another page, so the view comes back by itself with the next update
    const away = awayFrom(project.pages, route);

    if (away === 'page' && route.page) {
      return (
        <Shell mode={route.view} nothingToZoom>
          <PageAway page={route.page} />
        </Shell>
      );
    }
    if (away === 'flow') {
      const page = project.pages.find((p) => p.key === route.page)!;

      return (
        <Shell mode={route.view} page={page}>
          {route.view === 'board' ? (
            <Board key={`away:${page.key}`} page={page} />
          ) : (
            <FlowsPage key={page.key} page={page} />
          )}
        </Shell>
      );
    }
  }

  if (route.view === 'board') {
    const page = project.pages.find((p) => p.key === route.page) ?? project.pages[0];

    if (!page) return <div className="pd-empty">{t.noFlows}</div>;
    const flow = page.flows.find((f) => f.key === route.flow);
    const canonical = canvasHash('board', page.key, flow?.key);

    if (canonical !== hash) {
      window.location.replace(canonical);

      return null;
    }
    rememberCanvas(canonical);

    return (
      <Shell mode="board" page={page} flowKey={flow?.key}>
        <Board key={canonical} page={page} flowKey={flow?.key} />
      </Shell>
    );
  }
  // ALPHA ONLY (ALPHA-ONLY.md): the measuring page, on the page asked for or the one with the most screens
  if (route.view === 'perf') {
    const page = project.pages.find((p) => p.key === route.pageKey) ?? busiestPage(project.pages);

    if (!page) return <div className="pd-empty">{t.noFlows}</div>;

    return (
      <Shell mode="board" page={page}>
        <PerfView page={page} />
      </Shell>
    );
  }
  if (route.view === 'flows') {
    const page = project.pages.find((p) => p.key === route.page) ?? project.pages[0];

    if (!page) return <div className="pd-empty">{t.noFlows}</div>;
    const flow = page.flows.find((f) => f.key === route.flow);

    rememberCanvas(canvasHash('flows', page.key, flow?.key));

    return (
      <Shell mode="flows" page={page} flowKey={flow?.key}>
        <FlowsPage key={`${page.key}/${flow?.key ?? ''}`} page={page} flowKey={flow?.key} />
      </Shell>
    );
  }
  if (route.view === 'ds') {
    return (
      <Shell mode="ds" dsSection={route.section}>
        <Catalog key={route.section ?? ''} section={route.section} />
      </Shell>
    );
  }
  if (route.view === 'settings') {
    // in the shell, on the page the person came from, so the left panel stays where they were
    const last = parseRoute(lastCanvasHash());
    const page = 'page' in last ? project.pages.find((p) => p.key === last.page) : undefined;

    return (
      <Shell mode="settings" page={page ?? project.pages[0]}>
        <Settings />
      </Shell>
    );
  }
  if (route.view === 'skills') {
    window.location.replace(SATELLITES_HASH);

    return null;
  }
  if (route.view === 'satellites') {
    // a screen of its own, not a panel of the board: no top bar, no drawers, no island; it has its own way back
    return <SatellitesPage id={route.id} />;
  }
  if (route.view === 'review')
    // one page per change: its tabs follow the address, and the way you look at them (mode, zoom) stays from tab to tab
    return <ReviewPage key={route.change} changeId={route.change} screenId={route.screen} />;
  if (route.view === 'screen') {
    const screen = findScreen(project.screens, route.screen);

    if (screen && target && target !== screen.id) {
      window.location.replace(screenHash(target));

      return null;
    }
    if (screen) {
      // keep the page the person came from when the screen is on it; otherwise the first page that lists it
      const last = parseRoute(lastCanvasHash());
      const lastPage = 'page' in last ? project.pages.find((p) => p.key === last.page) : undefined;
      const onLast = lastPage?.flows.some((f) => f.screens.includes(screen.id));
      const page = onLast ? lastPage : pageOfScreen(project, screen.id);
      const flow = page?.flows.find((f) => f.screens.includes(screen.id));

      return (
        <Shell mode="prototype" page={page} flowKey={flow?.key}>
          <ScreenView key={screen.id} screen={screen} />
        </Shell>
      );
    }

    // an address of a screen the project does not have: the shell stays, on the page the person was on
    const last = parseRoute(lastCanvasHash());
    const lastPage = 'page' in last ? project.pages.find((p) => p.key === last.page) : undefined;

    return (
      <Shell mode="prototype" page={lastPage} nothingToZoom>
        <NoSuchScreen id={route.screen} page={lastPage?.key} />
      </Shell>
    );
  }

  // the overview lives in the left panel now: start on the board
  window.location.replace(canvasHash('board'));

  return null;
};
