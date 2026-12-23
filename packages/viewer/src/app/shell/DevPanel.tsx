import { useMemo } from 'react';
import type { ComponentType, ReactNode } from 'react';

import { screenName } from '@uncool-pro/orbito-core';
import type { Screen } from '@uncool-pro/orbito-core';

import { dsComponentOfElement } from '../../ds/componentOf';
import { InspectList } from '../../ds/InspectList';
import { CodePanel } from '../CodePanel';
import { usePinned } from '../pinned';
import { openInEditor, pathOnComputer, revealFile, useDevEnv, vscodeLink } from '../../dev';
import { useT } from '../../i18n';
import { useViewer } from '../context';
import { Icon } from '../icons';
import { dsHash, pickScreen } from '../routes';
import type { Mode } from '../routes';
import { useCopy } from '../useCopy';
import { ChangedNote } from './ChangedNote';
import { builtWith, issuesOnScreen, stateScreens } from './devModel';
import { useShell } from './state';

/**
 * The right panel of the Dev seat for the selected screen, top to bottom: where the screen lives in code (the file, open
 * it in the editor), what it is built with (chips to the component's page in the catalog), what `check:ds` says about it,
 * its states when the project names them, and its code, which takes the rest of the panel.
 */
export const DevPanel = ({
  screen: s,
  mode,
  feature,
}: {
  screen: Screen<ComponentType>;
  mode: Mode;
  /** The feature the screen is in, with its pills to read (what is ready), as the right panel draws it. */
  feature?: ReactNode;
}) => (
  <>
    <div className="pd-insp pd-insp--devhead">
      <div className="pd-insp__head">
        <b>{screenName(s)}</b>
        <small className="pd-insp__key">{s.code}</small>
      </div>
      {mode === 'board' && <PinnedInspect screen={s.id} />}
      {feature}
      <FileSection screen={s} />
      <BuiltWith screen={s} />
      <ChangedNote screen={s.id} />
      <ScreenStates screen={s} mode={mode} />
    </div>
    <CodePanel screen={s} />
  </>
);

/**
 * The element pinned on this screen on the board, read with its tokens: what a developer checks (is the right token
 * used). Without a pin, one line saying how to get one.
 */
const PinnedInspect = ({ screen }: { screen: string }) => {
  const t = useT();
  const pinned = usePinned();
  const here = pinned?.isConnected && pinned.closest<HTMLElement>('[data-pd-card]')?.dataset.screen === screen;

  if (!pinned || !here) return <p className="pd-insp__fine">{t.pinToInspect}</p>;

  return (
    <section className="pd-dsb-panel" aria-label={t.dsbInspect}>
      <h4>{t.dsbInspect}</h4>
      <PinnedComponent el={pinned} />
      <InspectList el={pinned} />
      <p className="pd-insp__fine">{t.pinnedHint}</p>
    </section>
  );
};

/**
 * The design-system component the pinned element belongs to, with its variant when the screen names one, and a link to
 * its page in the catalog; the components it sits in under it. Says so when the element is part of none: that is the
 * answer a designer checks for. Nothing when React keeps no trace of the element (the question cannot be answered).
 */
const PinnedComponent = ({ el }: { el: Element }) => {
  const t = useT();
  const { ds } = useViewer();
  const levels = useMemo(
    () => new Map<string, string>(ds.report.components.map((c) => [c.name, c.level])),
    [ds.report.components],
  );
  const match = useMemo(() => dsComponentOfElement(el, levels), [el, levels]);

  if (match === undefined) return null;
  if (match === null) return <p className="pd-dev__dsof is-none">{t.notDsComponent}</p>;

  return (
    <div className="pd-dev__dsof">
      <p className="pd-dev__dsname" title={t.pinnedComponent}>
        <b>{match.name}</b>
        {match.variant && <span> · {match.variant}</span>}
      </p>
      <a className="pd-dev__dslink" href={dsHash(match.name)}>
        {t.openInDs}
        <Icon name="arrow-right" size={12} />
      </a>
      {match.inside.length > 0 && (
        <p className="pd-dev__dsinside">
          {t.insideComponents}{' '}
          {match.inside.map((name, i) => (
            <span key={name}>
              {i > 0 && ' › '}
              <a href={dsHash(name)} title={t.openComponentPage(name)}>
                {name}
              </a>
            </span>
          ))}
        </p>
      )}
    </div>
  );
};

/** The file, to copy or open in the editor; outside a container also in the file manager. */
const FileSection = ({ screen: s }: { screen: Screen<ComponentType> }) => {
  const dev = useDevEnv();
  const t = useT();
  const { copied, copy } = useCopy();
  const full = pathOnComputer(dev, s.file);

  return (
    <section className="pd-insp__dev">
      <h4>{t.devFile}</h4>
      <div className="pd-insp__path">
        <code title={full ?? s.file}>{s.file}</code>
      </div>
      <div className="pd-insp__devbtns">
        {dev && !dev.container && (
          <button type="button" className="pd-btn pd-btn--sm" onClick={() => void openInEditor(dev, s.file)}>
            {t.openEditor}
          </button>
        )}
        <button type="button" className="pd-btn pd-btn--sm" onClick={() => copy('path', full ?? s.file)}>
          {copied === 'path' ? `✓ ${t.copied}` : t.copyPath}
        </button>
        {full && (
          <a className="pd-btn pd-btn--sm" href={vscodeLink(full)}>
            {t.openVsCode}
          </a>
        )}
        {dev && !dev.container && (
          <button type="button" className="pd-btn pd-btn--sm" onClick={() => void revealFile(s.file)}>
            {t.reveal(dev.platform)}
          </button>
        )}
        <button
          type="button"
          className="pd-btn pd-btn--sm"
          title={t.copyForClaudeTip}
          onClick={() => copy('claude', t.claudeRef(screenName(s), s.code ?? '', s.file))}
        >
          {copied === 'claude' ? `✓ ${t.copied}` : t.copyForClaude}
        </button>
      </div>
    </section>
  );
};

/**
 * The components the screen uses, by name, as chips that lead to their pages in the catalog; and the check of the design
 * system for this screen. One list, no atomic levels: those are how the system is built, not how people look it up.
 */
const BuiltWith = ({ screen: s }: { screen: Screen<ComponentType> }) => {
  const dev = useDevEnv();
  const t = useT();
  const { ds } = useViewer();
  const used = builtWith(ds.report.screens[s.id] ?? [], ds.report.components);
  const found = issuesOnScreen(ds.report.issues, s.id);

  return (
    <section>
      <h4>{t.builtWith}</h4>
      {used.length > 0 && (
        <div className="pd-insp__chips pd-dev__built">
          {used.map((c) => (
            <span key={c.name} className="pd-chipgroup">
              <a className="pd-mini-chip" href={dsHash(c.name)} title={t.openComponentPage(c.name)}>
                {c.name}
                <Icon name="arrow-up-right" size={12} />
              </a>
              {dev && !dev.container && (
                <button
                  type="button"
                  className="pd-chipgroup__file"
                  aria-label={t.openFileOf(c.name)}
                  title={t.openFileOf(c.name)}
                  onClick={() => void openInEditor(dev, c.file)}
                >
                  <Icon name="code" size={12} />
                </button>
              )}
            </span>
          ))}
        </div>
      )}
      <a
        className={`pd-checkchip ${found.errors ? 'is-error' : found.warnings ? 'is-warning' : 'is-ok'}`}
        href={dsHash('health')}
        title={t.devIssuesTip}
      >
        <Icon name={found.count ? 'triangle-alert' : 'circle-check'} size={14} />
        <b>{t.devCheck}</b> · {t.devIssuesOnScreen(found.count)}
      </a>
    </section>
  );
};

/** Other screens that are states of this one (declared in the flows, or by code: `PL-01`, `PL-01-E`); nothing when there are none. */
const ScreenStates = ({ screen: s, mode }: { screen: Screen<ComponentType>; mode: Mode }) => {
  const t = useT();
  const { screens, project } = useViewer();
  const { select } = useShell();
  const declared = project.pages.flatMap((p) => p.flows.flatMap((f) => f.states ?? []));
  const states = stateScreens(s, screens.values(), declared);

  if (states.length === 0) return null;

  return (
    <section>
      <h4>
        {t.devStates} <span className="pd-dev__count">{t.devStatesCount(states.length)}</span>
      </h4>
      <ul className="pd-dev__states">
        {states.map((x) => (
          <li key={x.id}>
            <button
              type="button"
              className={`pd-dev__state${x.id === s.id ? ' is-on' : ''}`}
              aria-current={x.id === s.id ? 'true' : undefined}
              onClick={() => pickScreen(mode, x.id, select)}
            >
              <i aria-hidden="true" />
              <span>{screenName(x)}</span>
              <small>{x.code}</small>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};
