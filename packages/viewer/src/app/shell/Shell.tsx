import { useEffect } from 'react';
import type { CSSProperties, ReactNode } from 'react';

import type { Page } from '@uncool-pro/orbito-core';

import { isTextField } from '../../dom';
import { useT } from '../../i18n';
import { go, lastCanvasHash, parseRoute } from '../routes';
import type { Mode } from '../routes';
import { useSeat, useShell } from './state';
import { dsBoard, isPage } from './common';
import { TopBar } from './TopBar';
import { Drawer } from './Drawer';
import { Inspector } from './Inspector';
import { Island } from './Island';
import { Welcome } from '../Welcome';
import { CommentBubble } from '../Comments';
import { Icon } from '../icons';
import { useViewer } from '../context';
import { isHideUiKey, popoverOwnsKeys } from './panels';

/** `nothingToZoom`: the view has no canvas or screen to zoom (an address of a screen that does not exist). */
type ShellProps = {
  mode: Mode;
  page?: Page;
  flowKey?: string;
  dsSection?: string;
  nothingToZoom?: boolean;
  children: ReactNode;
};

/**
 * App shell, after Figma: a thin top bar (where am I, search, health), a left panel with the hierarchy
 * (project: pages → flows → screens; design system: tokens and components), the canvas in the middle,
 * an inspector on the right (the selected screen, or view options), and an island at the bottom to switch modes and zoom.
 */
export const Shell = ({ mode, page, flowKey, dsSection, nothingToZoom, children }: ShellProps) => {
  const { drawerOpen, inspectorOpen, selected, codeWidth, toggleBothPanels } = useShell();
  const seat = useSeat();
  const { ds } = useViewer();
  // only a component or a token group the design system has is a board: a stale address is the catalog's "not found"
  // page, with its way back
  const board = dsBoard(ds.report, dsSection);

  // Ctrl+\ (Cmd+\) hides and shows both side panels in the board, the flows and the prototype, like Figma's Show/Hide UI.
  // Not while typing, and not while a dialog or a menu has the keyboard. No delay, no animation: the classes change at once.
  useEffect(() => {
    if (isPage(mode, board)) return;
    const onKey = (e: KeyboardEvent) => {
      if (!isHideUiKey(e) || isTextField(e.target) || popoverOwnsKeys(e.target)) return;
      e.preventDefault();
      if (!e.repeat) toggleBothPanels();
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [mode, board, toggleBothPanels]);
  // when the seat puts code in the right panel, it is as wide as the person dragged it
  const wide = seat.inspector === 'code' && selected && !isPage(mode, board) && mode !== 'ds';
  // a seat without a right panel (the rapid mode) gives its room to the screens
  const inspector = inspectorOpen && !isPage(mode, board) && seat.inspector !== 'none';
  const width = wide ? ({ '--pd-insp-w': `${codeWidth}px` } as CSSProperties) : undefined;

  return (
    <div className={`pd-shell${drawerOpen ? '' : ' no-drawer'}${inspector ? '' : ' no-inspector'}`} style={width}>
      <TopBar mode={mode} page={page} flowKey={flowKey} dsSection={board} />
      <Welcome />
      <CommentBubble />
      {drawerOpen && <Drawer mode={mode} page={page} flowKey={flowKey} dsSection={dsSection} />}
      <main className="pd-main">
        {isPage(mode, board) && mode !== 'settings' && <BackBar />}
        {children}
        {!isPage(mode, board) && <Island mode={mode} page={page} flowKey={flowKey} canZoom={!nothingToZoom} />}
      </main>
      {inspector && <Inspector mode={mode} page={page} flowKey={flowKey} />}
    </div>
  );
};

/**
 * The design-system catalog is a place you visit from the board: a way back where people look for it (top left, under the
 * bar) and Esc, so it is not a dead end with only the breadcrumbs to leave by. (The satellites screen is not in the shell
 * at all: it is a screen of its own with its own way back.)
 */
const BackBar = () => {
  const t = useT();
  const back = lastCanvasHash();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || isTextField(e.target)) return;
      go(lastCanvasHash());
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="pd-backbar" data-pd-ui>
      <a href={back} className="pd-backbar__link">
        <Icon name="chevron-left" size={16} />
        {parseRoute(back).view === 'flows' ? t.backToFlows : t.backToBoard}
      </a>
    </div>
  );
};

export { pageOfScreen } from './common';
