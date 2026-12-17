import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';

import { STATUSES } from '@uncool-pro/orbito-core';
import type { Page, Status } from '@uncool-pro/orbito-core';

import { useT } from '../../i18n';
import { useSettings } from '../../settings';
import {
  canvasFromScreen,
  canvasHash,
  focusOnArrival,
  lastCanvasHash,
  parseRoute,
  SATELLITES_HASH,
  screenHash,
} from '../routes';
import type { Canvas } from '../routes';
import type { Mode } from '../routes';
import { useShell, useZoom } from './state';
import { Icon } from '../icons';

/**
 * View options of the canvas (status filter, wheel), in a small menu on the island. A press outside, or Esc, closes it (Esc
 * gives the focus back to its button), as in the Mode menu.
 */
const ViewMenu = ({ mode }: { mode: Mode }) => {
  const t = useT();
  const root = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (root.current?.open && !root.current.contains(e.target as Node)) root.current.open = false;
    };
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || !root.current?.open) return;
      e.stopPropagation();
      root.current.open = false;
      root.current.querySelector('summary')?.focus();
    };

    window.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key, true);

    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key, true);
    };
  }, []);

  return (
    <details className="pd-viewmenu" ref={root}>
      <summary>{t.view}</summary>
      <div className="pd-viewmenu__pop">
        <ViewOptionsPanel mode={mode} />
      </div>
    </details>
  );
};

const ViewOptionsPanel = ({ mode }: { mode: Mode }) => {
  const { options, setOptions } = useShell();
  const { team } = useSettings();
  const t = useT();

  return (
    <section className="pd-insp pd-insp--options">
      {mode === 'prototype' ? (
        <p className="pd-muted">{t.prototypeHint}</p>
      ) : (
        <>
          {team.workStatus && (
            <label className="pd-formfield">
              <span>{t.status}</span>
              <select
                className="pd-select"
                value={options.statusFilter}
                onChange={(e) => setOptions({ statusFilter: e.target.value as Status | '' })}
              >
                <option value="">{t.any}</option>
                {STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {t.statusLabels[st]}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="pd-toggle">
            <input
              type="checkbox"
              checked={options.wheelZooms}
              onChange={(e) => setOptions({ wheelZooms: e.target.checked })}
            />{' '}
            {t.wheelZooms}
          </label>
        </>
      )}
    </section>
  );
};

/**
 * The Mode picker (a seat, to the code): how you work in the project, one at a time. A button that opens a small menu of
 * the modes the project offers; each is a radio item (arrow keys move, Enter or Space picks, Esc closes and returns to the
 * button). It shows only when there is more than one mode to choose from. The choice stays on this computer.
 */
const LINK = 'satellites-link';

const ModeMenu = () => {
  const { seat, seats, setSeat } = useShell();
  const t = useT();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const items = useRef<Record<string, HTMLElement | null>>({});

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
    items.current[seat.id]?.focus();

    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [open, seat.id]);

  if (seats.length < 2) return null;
  // the arrow keys cycle through the modes and then the link to the satellites, which is a menu item too
  const order = [...seats.map((s) => s.id), LINK];
  const move = (e: KeyboardEvent<HTMLElement>, from: number) => {
    const last = order.length - 1;
    const to =
      e.key === 'ArrowDown'
        ? (from + 1) % order.length
        : e.key === 'ArrowUp'
          ? (from - 1 + order.length) % order.length
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? last
              : -1;

    if (to < 0) return;
    e.preventDefault();
    const next = order[to];

    if (next) items.current[next]?.focus();
  };

  return (
    <div className="pd-island__mode" ref={root}>
      <button
        ref={button}
        type="button"
        className={`pd-island__modebtn${open ? ' is-open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name={seat.icon} size={14} />
        <span className="pd-island__modelabel">{t.seats}</span>
        <b>{t[seat.label]}</b>
        <Icon name="chevron-down" size={14} />
      </button>
      {open && (
        <div className="pd-modemenu" role="menu" aria-label={t.seats}>
          <h4 role="presentation">{t.modeMenuTitle}</h4>
          {seats.map((s, i) => (
            <button
              key={s.id}
              tabIndex={s.id === seat.id ? 0 : -1}
              ref={(el) => {
                items.current[s.id] = el;
              }}
              type="button"
              role="menuitemradio"
              aria-checked={s.id === seat.id}
              className={`pd-modemenu__item${s.id === seat.id ? ' is-on' : ''}`}
              onClick={() => {
                setSeat(s.id);
                setOpen(false);
                button.current?.focus();
              }}
              onKeyDown={(e) => move(e, i)}
            >
              <Icon name={s.icon} size={16} />
              <span>
                <b>{t[s.label]}</b>
                <small>{t[s.hint]}</small>
              </span>
              {s.id === seat.id && <Icon name="check" size={16} />}
            </button>
          ))}
          <p role="presentation">{t.modeMenuFoot}</p>
          <a
            href={SATELLITES_HASH}
            role="menuitem"
            tabIndex={-1}
            ref={(el) => {
              items.current[LINK] = el;
            }}
            onKeyDown={(e) => move(e, seats.length)}
            onClick={() => setOpen(false)}
          >
            {t.satellites} <Icon name="arrow-right" size={14} />
          </a>
        </div>
      )}
    </div>
  );
};

export const Island = ({
  mode,
  page,
  flowKey,
  canZoom: zoomable = true,
}: {
  mode: Mode;
  page?: Page;
  flowKey?: string;
  canZoom?: boolean;
}) => {
  const { canvas, selected, select } = useShell();
  const zoom = useZoom();
  const t = useT();
  const flow = page?.flows.find((f) => f.key === flowKey);
  const firstScreen = selected ?? flow?.screens[0] ?? page?.flows[0]?.screens[0];
  // the view options are the board's and the diagram's; the prototype zooms too (its screen, from the same buttons)
  const canZoom = zoomable && (mode === 'board' || mode === 'flows' || mode === 'prototype' || mode === 'ds');
  // from the prototype, a canvas opens on the screen shown: its whole page, the screen selected and in view
  const shown = mode === 'prototype' ? selected : null;
  const back = parseRoute(lastCanvasHash());
  const toCanvas = (to: Canvas) =>
    // from the catalog, back to the page and feature you left, in the view you pick
    mode === 'ds'
      ? { href: canvasHash(to, 'page' in back ? back.page : undefined, 'flow' in back ? back.flow : undefined) }
      : shown
        ? {
            href: canvasFromScreen(to, page, shown, parseRoute(lastCanvasHash())),
            onClick: () => focusOnArrival(shown, select),
          }
        : { href: canvasHash(to, page?.key, flow?.key) };

  return (
    <div className="pd-island" data-pd-ui role="toolbar" aria-label={t.views}>
      <ModeMenu />
      <div className="pd-island__modes">
        <a className={mode === 'board' ? 'is-on' : ''} {...toCanvas('board')}>
          {t.board}
        </a>
        <a className={mode === 'flows' ? 'is-on' : ''} {...toCanvas('flows')}>
          {t.flows}
        </a>
        <a className={mode === 'prototype' ? 'is-on' : ''} href={firstScreen ? screenHash(firstScreen) : '#/'}>
          {t.prototype}
        </a>
      </div>
      {mode !== 'prototype' && mode !== 'ds' && <ViewMenu mode={mode} />}
      {canZoom && (
        <div className="pd-island__zoom">
          <button type="button" onClick={() => canvas.current?.zoomBy(0.8)} aria-label={t.zoomOut}>
            <Icon name="minus" size={14} />
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => canvas.current?.zoomBy(1.25)} aria-label={t.zoomIn}>
            <Icon name="plus" size={14} />
          </button>
          <button type="button" onClick={() => canvas.current?.fit()}>
            {t.fit}
          </button>
        </div>
      )}
    </div>
  );
};
