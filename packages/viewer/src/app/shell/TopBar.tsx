import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentType } from 'react';

import type { Page, Screen } from '@uncool-pro/orbito-core';

import { OrbitoWordmark } from '../Logo';
import { modKeyName } from '../../dom';
import { ModelCapsule } from '../ModelPower';
import { useT } from '../../i18n';
import { canEditSettings } from '../../settings';
import { useViewer } from '../context';
import { canvasHash, canvasOf, dsHash, go, openScreen, parseRoute, SETTINGS_HASH } from '../routes';
import type { Mode } from '../routes';
import { useSeat, useShell } from './state';
import { isPage, pageOfScreen } from './common';
import { Icon } from '../icons';

export const TopBar = ({
  mode,
  page,
  flowKey,
  dsSection,
}: {
  mode: Mode;
  page?: Page;
  flowKey?: string;
  dsSection?: string;
}) => {
  const { project, problems, ds, team } = useViewer();
  const { togglePanel } = useShell();
  const seat = useSeat();
  const t = useT();
  const flow = page?.flows.find((f) => f.key === flowKey);
  const issues = problems.length + ds.report.counts.error + ds.report.counts.warning;
  const base = canvasOf(mode);

  return (
    <header className="pd-top" data-pd-ui>
      <button
        type="button"
        className="pd-iconbtn"
        onClick={() => togglePanel('drawer')}
        aria-label={t.toggleDrawer}
        title={t.panelsTip(t.toggleDrawer, modKeyName())}
      >
        <Icon name="panel-left" size={18} />
      </button>
      {/* the tool's logo, always the whole wordmark */}
      <a className="pd-brand" href={canvasHash('board')} title="Orbito">
        <OrbitoWordmark className="pd-wordmark" />
      </a>
      <nav className="pd-crumbs" aria-label={t.location}>
        <a className="pd-crumbs__project" href={canvasHash('board')}>
          {project.config.title}
        </a>
        {mode === 'ds' ? (
          <>
            <span>/</span>
            <a href={dsHash()}>{t.designSystem}</a>
          </>
        ) : mode === 'settings' ? (
          <>
            <span>/</span>
            <a href={SETTINGS_HASH}>{t.settings}</a>
          </>
        ) : (
          page && (
            <>
              <span>/</span>
              <a href={canvasHash(base, page.key)}>{page.name}</a>
              {flow && (
                <>
                  <span>/</span>
                  <a href={canvasHash(base, page.key, flow.key)}>
                    <b>{flow.key}</b> {flow.name}
                  </a>
                </>
              )}
            </>
          )
        )}
      </nav>
      {/* the satellites screen is a screen of its own: the link opens it, and it has its own way back; the switch next to it is the model mode, kept on this computer */}
      <ModelCapsule showSwitch={!!team || canEditSettings()} />
      <Search mode={mode} />
      <a className={`pd-health-pill${issues ? ' is-warn' : ''}`} href={dsHash('health')} title={t.health}>
        {issues ? `${issues} ${t.issuesShort}` : `✓ ${t.health}`}
      </a>
      {!isPage(mode, dsSection) && seat.inspector !== 'none' && (
        <button
          type="button"
          className="pd-iconbtn"
          onClick={() => togglePanel('inspector')}
          aria-label={t.toggleInspector}
          title={t.panelsTip(t.toggleInspector, modKeyName())}
        >
          <Icon name="panel-right" size={18} />
        </button>
      )}
    </header>
  );
};

const Search = ({ mode }: { mode: Mode }) => {
  const { project } = useViewer();
  const { select } = useShell();
  const t = useT();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const results = useMemo(() => {
    const k = q.trim().toLowerCase();

    if (!k) return [];

    return project.screens
      .filter((s) => s.id.includes(k) || (s.code ?? '').toLowerCase().includes(k) || s.title.toLowerCase().includes(k))
      .slice(0, 8);
  }, [q, project]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        input.current?.focus();
      }
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openResult = (s: Screen<ComponentType>) => {
    const p = pageOfScreen(project, s.id);

    setQ('');
    setOpen(false);
    input.current?.blur();
    if (mode === 'prototype' || !p) return openScreen(s.id);
    select(s.id, { focus: true });
    const route = parseRoute(window.location.hash);

    if (!('page' in route) || route.page !== p.key) go(canvasHash(canvasOf(mode), p.key));
  };

  return (
    <div className="pd-search">
      <input
        ref={input}
        className="pd-search__input"
        placeholder={t.search}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && results[0]) openResult(results[0]);
          if (e.key === 'Escape') {
            setQ('');
            input.current?.blur();
          }
        }}
      />
      <kbd>Ctrl K</kbd>
      {open && q.trim() && (
        <ul className="pd-search__results">
          {results.length === 0 && <li className="pd-muted">{t.noResults}</li>}
          {results.map((s) => (
            <li key={s.id}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => openResult(s)}>
                <b>{s.code ?? s.id}</b> {s.title}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
