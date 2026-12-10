import { useCallback, useEffect, useMemo, useRef } from 'react';

import { flowStatusId, layoutBoard, linkSources, statusOf, STATUSES } from '@uncool-pro/orbito-core';
import type { BoardLayout, Card, Page, Status } from '@uncool-pro/orbito-core';

import { setInspectorExtra, useShell } from '../app/shell/state';

import { useViewer } from '../app/context';
import { useT } from '../i18n';
import { useStatuses } from '../status';
import { Measure, useMeasureOn } from '../app/Measure';
import { FeaturePills } from '../app/StatusChip';
import { useSettings } from '../settings';
import { canvasHash } from '../app/routes';
import { makeMeasure } from '../flows/measure';
import { BoardCard } from './BoardCard';
import { useCardFocus } from './cardFocus';
import { BoardOver, BoardUnder } from './BoardDrawing';
import { ChangesBar } from './ChangesBar';
import { useBoardHover } from './hover';
import { useBoardCamera } from './useBoardCamera';
import { useBoardSelection } from './useBoardSelection';
import { cardUi } from './view';

/**
 * The board: a page (or one feature) drawn as the flows diagram with live screens. Its parts: the view's flows and
 * links laid out by the engine (`layoutBoard`), the camera and the cards that get their live screen
 * (`useBoardCamera`), selection, clicks and keys (`useBoardSelection`), the highlight under the pointer (`useBoardHover`)
 * and the drawing in the diagram's notation (`BoardDrawing.tsx`, `notation/`).
 */
export const Board = ({ page, flowKey }: { page: Page; flowKey?: string }) => {
  const { project, links, shared, sources, screens: byId, changes } = useViewer();
  const t = useT();
  const statuses = useStatuses();
  const { team } = useSettings();
  const { options, selected, changeView, versionChoices } = useShell();
  // No lanes of versions in either view. Approved: the approved screens. Latest: a changed screen is drawn in the place
  // of the screen it replaces (the version chosen on its card, else the first change's), a new one where its flow says
  const inView = useMemo(() => changes.view(changeView, versionChoices), [changes, changeView, versionChoices]);
  const viewPage = useMemo(() => ({ ...page, flows: inView.flows(page.flows) }), [page, inView]);
  // arrows lead to the card that shows the screen they lead to
  const viewLinks = useMemo(() => (links ? inView.links(links) : null), [links, inView]);
  const viewSources = useMemo(() => (viewLinks ? linkSources(viewLinks) : sources), [viewLinks, sources]);
  const measuring = useMeasureOn();
  const measure = useMemo(() => makeMeasure(), []);
  // the interface a card carries around its screen in this view (see BoardCard): an arrow ends on a card without it
  const ui = useMemo(() => cardUi(changes, changeView, inView), [changes, changeView, inView]);
  // a feature a change touches keeps the room for its interface in Approved too: the switch never moves a field
  const room = useCallback((id: string) => changes.touching(id).length > 0, [changes]);
  // the board is the flows diagram drawn with live screens: one field per feature, the same engine as the Flows view.
  // Until the probe has found the links the cards stand in their places without arrows
  const layout: BoardLayout = useMemo(
    () =>
      layoutBoard({
        pages: project.pages,
        page: viewPage,
        flowKey,
        screens: byId,
        viewports: project.viewports,
        defaultViewport: project.config.defaultViewport,
        links: viewLinks,
        shared,
        measure,
        ui,
        room,
      }),
    [project, viewPage, flowKey, byId, viewLinks, shared, measure, ui, room],
  );

  const root = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const dots = useRef<HTMLDivElement>(null);
  // the active card and the flashing one: owned by useCardFocus, read by the camera and the drawing, set by the selection
  const { active, activeRef, setActive, flash, flashCard } = useCardFocus(layout.cards);
  const { mounted, camera } = useBoardCamera({
    root,
    world,
    dots,
    layout,
    links,
    viewKey: `pd.view.${page.key}.${flowKey ?? '*'}`,
    active: activeRef,
    wheelZooms: options.wheelZooms,
  });
  const { jumpToChange, onClick, onDoubleClick } = useBoardSelection({
    camera,
    layout,
    inView,
    setActive,
    flashCard,
  });
  // the screen under the pointer, the screens it leads to and comes from, and the arrows of the feature that touch it;
  // or the arrow under the pointer and its two ends
  const { overAt, movedAt, unlight } = useBoardHover(world, layout, viewLinks, viewSources);

  const statusFilter = options.statusFilter;
  const flowStatus = useCallback(
    (key: string) => statusOf(statuses, flowStatusId(page.key, key)),
    [statuses, page.key],
  );
  // statuses belong to features (flows): a card shows when one of the flows it is in has the status asked for
  const cardState = (c: Card): 'idle' | 'hl' | 'dim' => {
    if (team.workStatus && statusFilter && !c.flows.some((f) => flowStatus(f).status === statusFilter)) return 'dim';
    if (selected) return selected === c.screenId ? 'hl' : 'idle';

    return 'idle';
  };

  const counts = useMemo(() => {
    const n = new Map<Status, number>();

    page.flows.forEach((f) => {
      const st = statusOf(statuses, flowStatusId(page.key, f.key)).status;

      if (st) n.set(st, (n.get(st) ?? 0) + 1);
    });

    return n;
  }, [page, statuses]);

  // the inspector shows the page summary when nothing is selected
  const screensCount = new Set(layout.cards.map((c) => c.screenId)).size;

  useEffect(() => {
    setInspectorExtra(
      <section className="pd-insp">
        <h4>{t.summary}</h4>
        <p className="pd-muted">{links ? t.featuresSummary(layout.fields.length, screensCount) : t.detecting}</p>
        <ul className="pd-insp__features">
          {/* the features as the board draws them (as declared): each with the flows that branch off it */}
          {layout.fields.flatMap((field) =>
            field.flows.map((key, i) => {
              const f = page.flows.find((q) => q.key === key);

              return f ? (
                <li key={f.key} className={i ? 'is-branch' : undefined}>
                  <a href={canvasHash('board', page.key, f.key)}>
                    {f.name} <small className="pd-insp__key">{f.key}</small>
                  </a>
                  <span className="pd-insp__pills">
                    <FeaturePills id={flowStatusId(page.key, f.key)} entry={flowStatus(f.key)} />
                  </span>
                </li>
              ) : null;
            }),
          )}
        </ul>
        {team.workStatus && (
          <ul className="pd-insp__counts">
            {STATUSES.filter((st) => counts.get(st)).map((st: Status) => (
              <li key={st}>
                <i className={`pd-dot pd-status--${st}`} /> {t.statusLabels[st]} <b>{counts.get(st)}</b>
              </li>
            ))}
          </ul>
        )}
      </section>,
    );

    return () => setInspectorExtra(null);
  }, [counts, screensCount, layout.fields, links, t, page, flowStatus, team.workStatus]);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the board is a canvas the pointer works on; its keys are listened to on the window
    // biome-ignore lint/a11y/useKeyWithClickEvents: the left panel and the search select screens from the keyboard
    <div
      ref={root}
      className="pd-board pd-board--live"
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onPointerOver={(e) => overAt(e.target as Element, e.clientX, e.clientY)}
      onPointerMove={(e) => movedAt(e.target as Element, e.clientX, e.clientY)}
      onPointerLeave={unlight}
    >
      <div ref={dots} className="pd-dots" aria-hidden="true" />
      {page.flows.length === 0 && <div className="pd-empty">{t.noFlows}</div>}
      {measuring && <Measure host={root} on="board" />}
      <ChangesBar page={page} onJump={jumpToChange} />

      <div ref={world} className="pd-world" style={{ width: layout.w, height: layout.h }}>
        <BoardUnder layout={layout} />
        {layout.cards.map((c) => {
          const s = byId.get(c.screenId)!;
          const place = inView.placeOf(c.screenId);

          return (
            <BoardCard
              key={c.key}
              card={c}
              screen={s}
              viewport={project.viewports[s.viewport ?? project.config.defaultViewport]!}
              live={mounted.has(c.key)}
              state={cardState(c)}
              active={active === c.key}
              place={place}
              versions={place ? changes.versionsOf(place) : undefined}
              entry={changes.of(c.screenId)}
              view={changeView}
              flash={flash === c.key}
            />
          );
        })}
        <BoardOver layout={layout} pageKey={page.key} flowStatus={flowStatus} />
      </div>
    </div>
  );
};
