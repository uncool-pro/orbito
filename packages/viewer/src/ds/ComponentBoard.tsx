import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';

import type { ComponentDocs, DsComponent, DsIssue } from '@uncool-pro/orbito-core';
import { FrameContext } from '@uncool-pro/orbito-runtime';

import { dsHash, go, lastCanvasHash } from '../app/routes';
import { ErrorBoundary } from '../app/ErrorBoundary';
import { useViewer } from '../app/context';
import { Icon } from '../app/icons';
import { deepestAt, MeasureLayer, useMeasureOn } from '../app/Measure';
import { popoverOwnsKeys } from '../app/shell/panels';
import { setInspectorExtra, useSeat } from '../app/shell/state';
import type { CanvasController } from '../canvas/controller';
import { isTextField } from '../dom';
import { useT } from '../i18n';
import { CatalogCanvas } from './CatalogCanvas';
import { InspectList } from './InspectList';
import { variantGrid } from './model';
import type { VariantGrid } from './model';

type Variant = ComponentDocs<ReactNode>['variants'][number];

/** The element a click picked, with the cell it is in: which variant and which state it belongs to. */
type Picked = { el: Element; variant: string; state?: string };

/**
 * A component of the design system as a designer lays it out on a canvas: a documentation card on the left (what it is,
 * its properties as pills, how to use it, what it is built from), and the component set on the right, every variant in
 * every state, live and at its real size. The board pans and zooms like the board of screens. A click on any element of
 * a component picks it: the right panel reads its size, padding, corners, colours and type, named by the tokens that
 * hold them, and hovering another element shows the distance between the two; Esc lets go. Measuring (Alt, or always in
 * the Dev mode) works with nothing picked too. The components are drawn inside `data-pd-content` and are inert: the
 * catalog never changes how they look, and a click inspects instead of pressing a button.
 */
export const ComponentBoard = ({
  c,
  docs,
  issues,
}: {
  c: DsComponent;
  docs?: ComponentDocs<ReactNode>;
  issues: DsIssue[];
}) => {
  const grid = useMemo(() => variantGrid(docs?.variants ?? []), [docs]);

  return (
    <CatalogCanvas layer={(parts) => <PickLayer {...parts} c={c} docs={docs} grid={grid} />}>
      <DocCard c={c} docs={docs} grid={grid} issues={issues} />
      {grid.rows.length > 0 && <ComponentSet name={c.name} grid={grid} />}
    </CatalogCanvas>
  );
};

/**
 * Picking and measuring on the board, apart from the board so that only this redraws: the pointer over a component
 * (the deepest element under it; the components are inert to the pointer), the element a click picked, the layer that
 * draws them and the right panel that reads the pick. The pointer is followed only while something is picked or
 * measuring is on (Alt, or the Dev mode). Esc lets go of the pick, and with nothing picked leads back to the board or
 * flows you came from, like every page of the catalog.
 */
const PickLayer = ({
  root,
  ctrl,
  moved,
  c,
  docs,
  grid,
}: {
  root: RefObject<HTMLDivElement | null>;
  ctrl: RefObject<CanvasController | null>;
  moved: RefObject<Set<() => void>>;
  c: DsComponent;
  docs?: ComponentDocs<ReactNode>;
  grid: VariantGrid<Variant>;
}) => {
  const measureOn = useMeasureOn();
  const [hovered, setHovered] = useState<Element | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [, redraw] = useState(0);
  const live = useRef({ follow: false, drawn: false, picked: false });

  live.current = { follow: !!picked || measureOn, drawn: !!picked || !!hovered, picked: !!picked };

  // the layer follows the camera only while it draws something
  useEffect(() => {
    const set = moved.current;
    const f = () => {
      if (live.current.drawn) redraw((n) => n + 1);
    };

    set.add(f);

    return () => {
      set.delete(f);
    };
  }, [moved]);

  useEffect(() => {
    const el = root.current;

    if (!el) return;
    const at = (x: number, y: number): Picked | null => {
      const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-pd-dscell]');
      const box = cell?.querySelector('.pd-dsb__live');
      const target = box ? (deepestAt(box, x, y) ?? box.firstElementChild) : null;

      return cell && target
        ? { el: target, variant: cell.dataset.variant ?? '', state: cell.dataset.state || undefined }
        : null;
    };
    const move = (e: PointerEvent) => {
      if (live.current.follow) setHovered(at(e.clientX, e.clientY)?.el ?? null);
    };
    const leave = () => setHovered(null);
    const click = (e: MouseEvent) => {
      if (ctrl.current?.consumeDrag()) return;
      if (e.target instanceof Element && e.target.closest('[data-pd-ui], a, button')) return;
      const hit = at(e.clientX, e.clientY);

      setPicked((p) => (hit && p?.el !== hit.el ? hit : null));
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || isTextField(e.target) || popoverOwnsKeys(e.target)) return;
      if (live.current.picked) setPicked(null);
      else go(lastCanvasHash());
    };

    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('click', click);
    window.addEventListener('keydown', key);

    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('click', click);
      window.removeEventListener('keydown', key);
    };
  }, [root, ctrl]);

  // nothing to follow: nothing hovered is drawn
  useEffect(() => {
    if (!picked && !measureOn) setHovered(null);
  }, [picked, measureOn]);

  // the right panel: what is picked, else the component and how to inspect it
  useEffect(() => {
    setInspectorExtra(<ComponentPanel c={c} docs={docs} grid={grid} picked={picked} />);

    return () => setInspectorExtra(null);
  }, [c, docs, grid, picked]);

  return <MeasureLayer hovered={hovered ?? picked?.el ?? null} picked={picked?.el ?? null} />;
};

/** The documentation card: what a designer reads before using the component. */
const DocCard = memo(function DocCard({
  c,
  docs,
  grid,
  issues,
}: {
  c: DsComponent;
  docs?: ComponentDocs<ReactNode>;
  grid: VariantGrid<Variant>;
  issues: DsIssue[];
}) {
  const t = useT();
  const { overlays } = useSeat();
  const guide: { do?: string[]; dont?: string[] } = docs?.guidelines ?? {};
  const notes = issues.filter((i) => i.severity !== 'info').length;

  return (
    <article className="pd-dsb__doc">
      <header className="pd-dsb__dochead">
        <span className="pd-eyebrow">{t.level[c.level]}</span>
        <h1 className="pd-dsb__title">{c.name}</h1>
        <p className="pd-dsb__lead">{docs ? docs.description : t.noDocs(c.name)}</p>
        {overlays.paths && <code className="pd-ds-file">{c.file}</code>}
      </header>
      <section className="pd-dsb__block">
        <h2 className="pd-dsb__label">{t.dsbProperties}</h2>
        <dl className="pd-dsb__props">
          {grid.rows.length > 0 && (
            <>
              <dt>{t.dsbVariant}</dt>
              <dd>
                {grid.rows.map((r) => (
                  <span key={r.name} className="pd-dsb__pill">
                    {r.name}
                  </span>
                ))}
              </dd>
            </>
          )}
          {grid.hasStates && (
            <>
              <dt>{t.dsbState}</dt>
              <dd>
                {grid.states.map((s) => (
                  <span key={s} className="pd-dsb__pill">
                    {s}
                  </span>
                ))}
              </dd>
            </>
          )}
          <dt>{t.builtFrom}</dt>
          <dd>
            {c.uses.length ? (
              c.uses.map((n) => (
                <a key={n} className="pd-dsb__pill is-link" href={dsHash(n)}>
                  {n}
                </a>
              ))
            ) : (
              <span className="pd-muted">{t.onlyTokens}</span>
            )}
          </dd>
          <dt>{t.usedByComponents}</dt>
          <dd>
            {c.usedBy.length ? (
              c.usedBy.map((n) => (
                <a key={n} className="pd-dsb__pill is-link" href={dsHash(n)}>
                  {n}
                </a>
              ))
            ) : (
              <span className="pd-muted">—</span>
            )}
          </dd>
        </dl>
      </section>
      {(guide.do?.length ?? 0) + (guide.dont?.length ?? 0) > 0 && (
        <section className="pd-dsb__block">
          <h2 className="pd-dsb__label">{t.dsbHowToUse}</h2>
          <div className="pd-dsb__guides">
            {guide.do?.map((x) => (
              <p key={`do${x}`} className="pd-dsb__guide is-do">
                <Icon name="check" size={14} />
                {x}
              </p>
            ))}
            {guide.dont?.map((x) => (
              <p key={`dont${x}`} className="pd-dsb__guide is-dont">
                <Icon name="x" size={14} />
                {x}
              </p>
            ))}
          </div>
        </section>
      )}
      {notes > 0 && (
        <a className="pd-dsb__health" href={dsHash('health')}>
          <Icon name="triangle-alert" size={14} />
          {t.dsbNotes(notes)}
        </a>
      )}
    </article>
  );
});

/** The background a variant is shown on: the one its docs name, else the project's `color-bg`. */
const stage = (v?: Variant) => `var(--${v?.background ?? 'color-bg'}, #fff)`;

/** A component with no states: its variants side by side, this many to a row, each with its name above it. */
const TILES_PER_ROW = 3;

/**
 * Every variant in every state, live, at its real size: rows are the variants, columns the states. A component with no
 * states lays its variants out as tiles, a few to a row, so the set stays compact instead of one long column.
 */
const ComponentSet = memo(function ComponentSet({ name, grid }: { name: string; grid: VariantGrid<Variant> }) {
  const t = useT();

  return (
    <section className="pd-dsb__set" aria-label={t.dsbSet(name)}>
      <h2 className="pd-dsb__setname">{name}</h2>
      {grid.hasStates ? (
        <div className="pd-dsb__grid" style={{ gridTemplateColumns: `auto repeat(${grid.states.length}, auto)` }}>
          <span />
          {grid.states.map((s) => (
            <span key={s} className="pd-dsb__col">
              {s}
            </span>
          ))}
          {grid.rows.map((r) => (
            <Row key={r.name} name={name} row={r} states={grid.states} />
          ))}
        </div>
      ) : (
        <div
          className="pd-dsb__grid is-tiles"
          style={{ gridTemplateColumns: `repeat(${Math.min(TILES_PER_ROW, grid.rows.length)}, auto)` }}
        >
          {grid.rows.map((r) => (
            <div key={r.name} className="pd-dsb__tile">
              <span className="pd-dsb__row">
                <b>{r.name}</b>
                {r.note && <small>{r.note}</small>}
              </span>
              <Cell name={name} variant={r.name} v={r.cells[0]} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
});

/** One variant in one state, on its background: what a click inspects. */
const Cell = ({ name, variant, state, v }: { name: string; variant: string; state?: string; v?: Variant }) => (
  <div
    className={`pd-dsb__cell${v ? '' : ' is-empty'}`}
    data-pd-dscell
    data-variant={variant}
    data-state={state}
    style={v ? { background: stage(v) } : undefined}
  >
    {v ? <Live c={name} v={v} /> : <span className="pd-muted">—</span>}
  </div>
);

const Row = ({ name, row, states }: { name: string; row: VariantGrid<Variant>['rows'][number]; states: string[] }) => (
  <>
    <span className="pd-dsb__row">
      <b>{row.name}</b>
      {row.note && <small>{row.note}</small>}
    </span>
    {row.cells.map((v, i) => (
      <Cell key={states[i]} name={name} variant={row.name} state={states[i]} v={v} />
    ))}
  </>
);

/** The widest a component with no width of its own is drawn: about a column of a layout. */
const LIVE_MAX_W = 480;

/** One variant, live, in the project's default viewport; inert, so the pointer inspects it instead of using it. */
const Live = ({ c, v }: { c: string; v: Variant }) => {
  const { project } = useViewer();
  const viewport = project.viewports[project.config.defaultViewport]!;
  const frame = useMemo(() => ({ mode: 'catalog' as const, viewport }), [viewport]);

  // a component the docs give no width to is held to a column's width, as a fluid one would be in a layout
  return (
    <div
      className="pd-dsb__live"
      data-pd-content
      inert
      style={v.width !== undefined ? { width: v.width } : { maxWidth: LIVE_MAX_W }}
    >
      <FrameContext.Provider value={frame}>
        <ErrorBoundary name={`${c} / ${v.name}`}>{v.render()}</ErrorBoundary>
      </FrameContext.Provider>
    </div>
  );
};

/** The right panel: the picked element read like a design tool's Inspect tab, or the component and how to inspect it. */
const ComponentPanel = ({
  c,
  docs,
  grid,
  picked,
}: {
  c: DsComponent;
  docs?: ComponentDocs<ReactNode>;
  grid: VariantGrid<Variant>;
  picked: Picked | null;
}) => {
  const t = useT();

  if (!picked)
    return (
      <section className="pd-insp pd-dsb-panel" aria-label={c.name}>
        <h4>{t.level[c.level]}</h4>
        <p className="pd-insp__featurename">{c.name}</p>
        {docs && <p className="pd-insp__fine">{docs.description}</p>}
        <p className="pd-insp__fine">{grid.rows.length > 0 ? t.dsbPanelHint : t.noDocs(c.name)}</p>
      </section>
    );
  return (
    <section className="pd-insp pd-dsb-panel" aria-label={t.dsbInspect}>
      <h4>{t.dsbInspect}</h4>
      <p className="pd-insp__featurename">
        {c.name} <small className="pd-tree__code">{[picked.variant, picked.state].filter(Boolean).join(' · ')}</small>
      </p>
      <InspectList el={picked.el} />
      <p className="pd-insp__fine">{t.dsbPickedHint}</p>
    </section>
  );
};
