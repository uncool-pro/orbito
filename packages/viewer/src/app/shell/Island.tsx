import { useRef } from 'react';
import type { KeyboardEvent } from 'react';

import { STATUSES } from '@uncool-pro/orbito-core';
import type { Page, Status } from '@uncool-pro/orbito-core';

import { useT } from '../../i18n';
import { canvasHash, screenHash } from '../routes';
import type { Mode } from '../routes';
import { useShell, useZoom } from './state';
import { Icon } from '../icons';
import type { SeatId } from './seats';

/** View options of the canvas (filter, versions, other links, wheel), in a small menu on the island. */
const ViewMenu = ({ mode }: { mode: Mode }) => {
  const t = useT();

  return (
    <details className="pd-viewmenu">
      <summary>{t.view}</summary>
      <div className="pd-viewmenu__pop">
        <ViewOptionsPanel mode={mode} />
      </div>
    </details>
  );
};

const ViewOptionsPanel = ({ mode }: { mode: Mode }) => {
  const { options, setOptions } = useShell();
  const t = useT();

  return (
    <section className="pd-insp pd-insp--options">
      {mode === 'prototype' ? (
        <p className="pd-muted">{t.prototypeHint}</p>
      ) : (
        <>
          <label className="pd-field">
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
          {mode === 'board' && (
            <label className="pd-toggle">
              <input
                type="checkbox"
                checked={options.showClosed}
                onChange={(e) => setOptions({ showClosed: e.target.checked })}
              />{' '}
              {t.versions}
            </label>
          )}
          {mode === 'flows' && (
            <label className="pd-toggle">
              <input
                type="checkbox"
                checked={options.showOther}
                onChange={(e) => setOptions({ showOther: e.target.checked })}
              />{' '}
              {t.showOther}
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
 * The seat switch: a point of view on the same project. A group of radio buttons (arrow keys move between them, Tab
 * leaves the group); it shows only when the project offers more than one seat.
 */
const SeatSwitch = () => {
  const { seat, seats, setSeat } = useShell();
  const t = useT();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  if (seats.length < 2) return null;
  const move = (e: KeyboardEvent<HTMLButtonElement>, from: number) => {
    const forward = e.key === 'ArrowRight' || e.key === 'ArrowDown';
    const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
    const step = forward ? 1 : back ? -1 : 0;

    if (!step) return;
    e.preventDefault();
    const next = seats[(from + step + seats.length) % seats.length];

    if (!next) return;
    setSeat(next.id as SeatId);
    refs.current[next.id]?.focus();
  };

  return (
    <div className="pd-island__seats" role="radiogroup" aria-label={t.seats}>
      {seats.map((s, i) => (
        // biome-ignore lint/a11y/useSemanticElements: a segmented switch; the buttons follow the ARIA radio group pattern (arrow keys, one tab stop)
        <button
          key={s.id}
          ref={(el) => {
            refs.current[s.id] = el;
          }}
          type="button"
          role="radio"
          aria-checked={s.id === seat.id}
          tabIndex={s.id === seat.id ? 0 : -1}
          className={s.id === seat.id ? 'is-on' : ''}
          title={t[s.hint]}
          onClick={() => setSeat(s.id)}
          onKeyDown={(e) => move(e, i)}
        >
          <Icon name={s.icon} size={14} />
          {t[s.label]}
        </button>
      ))}
    </div>
  );
};

export const Island = ({ mode, page, flowKey }: { mode: Mode; page?: Page; flowKey?: string }) => {
  const { canvas, selected } = useShell();
  const zoom = useZoom();
  const t = useT();
  const flow = page?.flows.find((f) => f.key === flowKey);
  const firstScreen = selected ?? flow?.screens[0] ?? page?.flows[0]?.screens[0];
  const canZoom = mode === 'board' || mode === 'flows';

  return (
    <div className="pd-island" data-pd-ui role="toolbar" aria-label={t.modes}>
      <div className="pd-island__modes">
        <a className={mode === 'board' ? 'is-on' : ''} href={canvasHash('board', page?.key, flow?.key)}>
          {t.board}
        </a>
        <a className={mode === 'flows' ? 'is-on' : ''} href={canvasHash('flows', page?.key, flow?.key)}>
          {t.flows}
        </a>
        <a className={mode === 'prototype' ? 'is-on' : ''} href={firstScreen ? screenHash(firstScreen) : '#/'}>
          {t.prototype}
        </a>
      </div>
      {canZoom && <ViewMenu mode={mode} />}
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
      <SeatSwitch />
    </div>
  );
};
