import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';

import type { ChangeView } from '@uncool-pro/orbito-core';

import { useT } from '../i18n';
import { useViewer } from './context';
import { Icon } from './icons';
import { useShell } from './shell/state';

/** Asks the dev server for the prototype in this view (`/__orbito/export`) and saves the zip it answers with. */
const download = async (view: ChangeView) => {
  const r = await fetch(`/__orbito/export?version=${view}`);

  if (!r.ok) {
    const body = (await r.json().catch(() => ({}))) as { error?: string };

    throw new Error(body.error ?? `${r.status} ${r.statusText}`);
  }
  const name = /filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') ?? '')?.[1] ?? `prototype-${view}.zip`;
  const url = URL.createObjectURL(await r.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: name });

  document.body.append(a);
  a.click();
  a.remove();
  // the browser has taken the file once the click is handled; the address is freed after it
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const VIEWS: readonly ChangeView[] = ['latest', 'approved'];

/**
 * The top bar's Export, right of the search: a small button with the download icon that opens a menu, Latest or
 * Approved, and each gives the clickable prototype of that view as a zip of static files. The view the board shows is
 * marked and takes the focus when the menu opens (arrow keys move, Enter or Space picks, Esc closes and returns to the
 * button). Only with the dev server, which builds it: a static build of the board has no button.
 */
export const ExportButton = () => {
  const { dev } = useViewer();
  const { changeView } = useShell();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const items = useRef<Partial<Record<ChangeView, HTMLButtonElement | null>>>({});

  // a press outside, or Esc, closes it; Esc gives the focus back to the button
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
      button.current?.focus();
    };

    window.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key, true);
    items.current[changeView]?.focus();

    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [open, changeView]);

  if (!dev) return null;

  const pick = (view: ChangeView) => {
    setOpen(false);
    button.current?.focus();
    setBusy(true);
    setError(null);
    download(view)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };
  const move = (e: KeyboardEvent<HTMLElement>, from: number) => {
    const to =
      e.key === 'ArrowDown' || e.key === 'ArrowUp'
        ? (from + 1) % VIEWS.length
        : e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? VIEWS.length - 1
            : -1;

    if (to < 0) return;
    e.preventDefault();
    const next = VIEWS[to];

    if (next) items.current[next]?.focus();
  };

  return (
    <div className="pd-export" ref={root}>
      <button
        ref={button}
        type="button"
        className={`pd-export__btn${open ? ' is-open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={busy ? t.exporting : t.exportMenu}
        title={busy ? t.exporting : t.exportMenu}
        disabled={busy}
        aria-busy={busy || undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name="download" size={16} />
        <span className="pd-export__label">{t.exportButton}</span>
        <Icon name="chevron-down" size={14} />
      </button>
      {open && (
        <div className="pd-exportmenu" role="menu" aria-label={t.exportMenu}>
          <h4 role="presentation">{t.exportMenu}</h4>
          {VIEWS.map((view, i) => (
            <button
              key={view}
              ref={(el) => {
                items.current[view] = el;
              }}
              type="button"
              role="menuitem"
              tabIndex={view === changeView ? 0 : -1}
              className={`pd-exportmenu__item${view === changeView ? ' is-on' : ''}`}
              onClick={() => pick(view)}
              onKeyDown={(e) => move(e, i)}
            >
              <span>
                <b>{view === 'latest' ? t.viewLatest : t.viewApproved}</b>
                <small>{view === 'latest' ? t.exportLatestHint : t.exportApprovedHint}</small>
              </span>
              {view === changeView && <small className="pd-exportmenu__now">{t.exportOnBoard}</small>}
            </button>
          ))}
          <p role="presentation">{t.exportHint}</p>
        </div>
      )}
      {error && (
        <p className="pd-export__error" role="alert">
          <b>{t.exportFailed}</b> {error}
          <button
            type="button"
            className="pd-export__close"
            aria-label={t.exportDismiss}
            onClick={() => setError(null)}
          >
            <Icon name="x" size={14} />
          </button>
        </p>
      )}
    </div>
  );
};
