import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import {
  buildDiagram,
  checkDiagram,
  computeFlowGraph,
  diagramInputFor,
  flowsWithoutStates,
  SHOW_FEATURE,
  SHOW_PAGE,
} from '@uncool-pro/orbito-core';
import type { DiagramShow, FilterGroup, Page } from '@uncool-pro/orbito-core';

import { useViewer } from '../app/context';
import { Icon } from '../app/icons';
import { canvasHash, openScreen } from '../app/routes';
import { setInspectorExtra, setZoom, useShell } from '../app/shell/state';
import { centerOn, fitRect, zoomAt } from '../canvas/camera';
import type { Camera } from '../canvas/camera';
import { CanvasController } from '../canvas/controller';
import { placeWorld } from '../canvas/place';
import { useT } from '../i18n';
import { placeDots } from '../board/dots';
import { FilterBar } from './Controls';
import { useLight } from '../notation/light';
import { standingFor } from '../board/view';
import { DiagramDrawing } from './Diagram';
import { makeMeasure } from './measure';

// the camera of the Flows view
/** The Show bar over the diagram: the fit leaves its height free. */
const FLOWS_BAR = 64;
/** Room at the top of the fitted diagram, and around it. */
const FLOWS_INSET = 8;
const FLOWS_PAD = 16;
/** A small diagram is fitted no closer than this. */
const FLOWS_MAX_K = 1.4;
/** A jump to a step comes at least this close. */
const FLOWS_JUMP_K = 0.9;

/**
 * The flows view: a page as features laid out like a product designer would draw them (the flows that share screens are
 * one feature), or one feature in full. The structure comes from the flows files and the links the probe found in the
 * screens; the engine in `core/src/diagram.ts` lays it out, `checkDiagram` says whether it reads cleanly. It never goes
 * stale as long as the structure is kept (a screen that is gone, or a link the diagram does not show, is flagged).
 */
export const FlowsPage = ({ page, flowKey }: { page: Page; flowKey?: string }) => {
  const { project, links, shared, screens: byId, nameOf, changes } = useViewer();
  const t = useT();
  const level = flowKey ? 'feature' : 'page';
  const [pick, setPick] = useState<Partial<DiagramShow>>({});
  const show = useMemo<DiagramShow>(
    () => ({ ...(level === 'page' ? SHOW_PAGE : SHOW_FEATURE), ...pick }),
    [level, pick],
  );
  const measure = useMemo(() => makeMeasure(), []);
  const { selected, select, focusTick, canvas, changeView, versionChoices } = useShell();
  const inView = useMemo(() => changes.view(changeView, versionChoices), [changes, changeView, versionChoices]);
  const root = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const dots = useRef<HTMLDivElement>(null);
  const ctrl = useRef<CanvasController | null>(null);
  const sizeRef = useRef({ w: 0, h: 0 });
  const touched = useRef(false);
  const wheelRef = useRef(false);
  const { options } = useShell();

  wheelRef.current = options.wheelZooms;

  const diagram = useMemo(() => {
    if (!links) return null;
    return buildDiagram(
      diagramInputFor(project.pages, page, { links, shared, exists: (id) => byId.has(id), nameOf, measure }),
      { level, flowKey, show },
    );
  }, [links, page, shared, byId, nameOf, project.pages, measure, level, flowKey, show]);
  const issues = useMemo(() => (diagram ? checkDiagram(diagram) : []), [diagram]);
  const warnings = useMemo(() => diagram?.warnings.filter((w) => w.severity === 'warning') ?? [], [diagram]);
  const notes = useMemo(() => diagram?.warnings.filter((w) => w.severity === 'info') ?? [], [diagram]);
  const problems = warnings.length + issues.length;
  // dead ends and unreachable screens: the declared states are not steps, so they are left out of the flows the graph reads
  const flowGraph = useMemo(() => {
    const flows = flowsWithoutStates(page.flows);

    return links
      ? computeFlowGraph({
          scope: [...new Set(flows.filter((f) => !flowKey || f.key === flowKey).flatMap((f) => f.screens))],
          flows,
          links,
          screens: byId,
          viewports: project.viewports,
        })
      : null;
  }, [links, page, flowKey, byId, project.viewports]);
  const code = useCallback((id: string) => byId.get(id)?.code ?? id, [byId]);
  const focus = useCallback((id: string) => select(id, { focus: true }), [select]);

  useLayoutEffect(() => {
    if (diagram) sizeRef.current = { w: diagram.w, h: diagram.h };
  }, [diagram]);

  // the camera: made once, refitted while the person has not moved the diagram
  const ready = !!diagram;
  /** The whole diagram in the view, under the Show bar (`FLOWS_BAR`), never closer than `FLOWS_MAX_K`. */
  const fitFlows = useCallback(
    (el: HTMLElement, size: { w: number; h: number }) =>
      fitRect(
        { x: 0, y: 0, w: size.w, h: size.h },
        { w: el.clientWidth, h: el.clientHeight - FLOWS_BAR },
        { inset: FLOWS_INSET, pad: FLOWS_PAD, maxK: FLOWS_MAX_K },
      ),
    [],
  );

  useLayoutEffect(() => {
    const el = root.current;

    if (!el || !ready) return;
    const fit = () => fitFlows(el, sizeRef.current);
    const placer = world.current ? placeWorld(world.current) : null;
    const grid = dots.current ? placeDots(dots.current) : null;
    const place = (c: Camera) => {
      placer?.place(c);
      grid?.place(c);
    };
    const controller = new CanvasController(el, {
      initial: fit(),
      onChange: (c) => {
        place(c);
        setZoom(c.k);
      },
      scrollerAt: () => null,
      isUi: (target) => !!target.closest('[data-pd-ui]'),
      prefs: () => ({ wheelZooms: wheelRef.current }),
    });

    ctrl.current = controller;
    controller.set(controller.camera);
    canvas.current = {
      zoomBy: (f) => controller.set(zoomAt(controller.camera, f, el.clientWidth / 2, el.clientHeight / 2)),
      fit: () => controller.set(fit()),
    };
    touched.current = false;
    const touch = () => (touched.current = true);
    const ro = new ResizeObserver(() => {
      if (!touched.current && el.clientWidth && el.clientHeight) controller.set(fit());
    });

    ro.observe(el);
    el.addEventListener('pointerdown', touch);
    el.addEventListener('wheel', touch);

    return () => {
      ro.disconnect();
      el.removeEventListener('pointerdown', touch);
      el.removeEventListener('wheel', touch);
      controller.destroy();
      placer?.release();
      grid?.release();
      ctrl.current = null;
      canvas.current = null;
    };
  }, [ready, canvas, fitFlows]);

  // the diagram changes size when a filter is toggled: fit again unless the person has moved it
  useEffect(() => {
    const el = root.current;

    if (diagram && el && ctrl.current && !touched.current) ctrl.current.set(fitFlows(el, diagram));
  }, [diagram, fitFlows]);

  // a step picked in the left panel, the search or the findings, or opened from the prototype: selected and in view (the
  // diagram draws the approved screens, so a version of a change lands on the screen it replaces). A jump is the person's
  // choice of view: the diagram is not fitted again over it
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a focus request moves the camera, a plain selection does not
  useEffect(() => {
    const live = diagram?.nodes.filter((x) => x.kind !== 'exit' && !x.ref) ?? [];
    const id = selected
      ? standingFor(
          live.map((x) => x.screen),
          selected,
          inView,
        )
      : undefined;
    const n = id === undefined ? undefined : live.find((x) => x.screen === id);
    const el = root.current;

    if (!n || !el || !ctrl.current || !focusTick) return;
    if (n.screen !== selected) select(n.screen);
    touched.current = true;
    ctrl.current.set(centerOn(ctrl.current.camera, n, { w: el.clientWidth, h: el.clientHeight }, FLOWS_JUMP_K));
  }, [focusTick, diagram]);

  // hover: the arrow under the pointer (or the arrows of the card under it) thickens, the others fade. Set on the
  // elements directly (`notation/light.ts`, as on the board), so it answers at once and costs no render. Every hover
  // lights again, and a render leaves the light until the pointer moves (`'wait'`)
  const { show: showLight } = useLight(world, { afterRender: 'wait' });
  const light = useCallback(
    (ids: Set<string> | null) => showLight(ids && { edges: ids, screens: new Set<string>() }),
    [showLight],
  );
  const hover = useCallback(
    (target: Element | null) => {
      const edge = target?.closest<HTMLElement | SVGElement>('[data-pd-edge]');
      const node = target?.closest<HTMLElement>('[data-pd-node]');

      if (edge?.dataset.pdEdge) return light(new Set([edge.dataset.pdEdge]));
      if (node?.dataset.pdNode && diagram) {
        const id = node.dataset.pdNode;

        return light(new Set(diagram.edges.filter((e) => e.from === id || e.to === id).map((e) => e.id)));
      }
      light(null);
    },
    [diagram, light],
  );

  const toggle = useCallback(
    (g: FilterGroup) => setPick((p) => ({ ...p, [g]: !{ ...(level === 'page' ? SHOW_PAGE : SHOW_FEATURE), ...p }[g] })),
    [level],
  );
  const open = useCallback(
    (key: string) => {
      window.location.hash = canvasHash('flows', page.key, key);
    },
    [page.key],
  );

  const findings = flowGraph
    ? flowGraph.deadEnds.length + flowGraph.unreachable.length + flowGraph.missingSteps.length
    : 0;

  useEffect(() => {
    setInspectorExtra(
      <section className="pd-insp pd-findings">
        <h3>
          {t.diagramChecks} <span className={`pd-count${problems ? '' : ' is-ok'}`}>{problems || '✓'}</span>
        </h3>
        {diagram && problems === 0 && (
          <p className="pd-check-ok">
            <Icon name="check" size={14} />
            {t.diagramClear}
          </p>
        )}
        {warnings.map((w) => {
          const line =
            w.screen && t.diagramLine[w.kind]
              ? [<b key="b">{nameOf(w.screen)}</b>, ' ', t.diagramLine[w.kind]]
              : w.message;
          const key = `${w.kind}${w.flow}${w.screen}${w.message}`;

          return w.screen && byId.has(w.screen) ? (
            <button key={key} type="button" className="pd-finding" onClick={() => focus(w.screen as string)}>
              {line}
            </button>
          ) : (
            <p key={key} className="pd-finding">
              {line}
            </p>
          );
        })}
        {issues.map((i) => (
          <p key={`${i.kind}${i.ids.join()}`} className="pd-finding">
            {i.message}
          </p>
        ))}
        {/* the notes about links the diagram does not draw are for Claude (npm run check:flows), only their number is here */}
        {notes.length > 0 && <p className="pd-muted">{t.diagramNotDrawn(notes.length)}</p>}
        <h3>
          {t.findings} {flowGraph && <span className={`pd-count${findings ? '' : ' is-ok'}`}>{findings || '✓'}</span>}
        </h3>
        {flowGraph && findings === 0 && <p className="pd-muted">{t.noFindings}</p>}
        {flowGraph?.deadEnds.map((id) => (
          <button key={`d${id}`} type="button" className="pd-finding" onClick={() => focus(id)}>
            <b>{code(id)}</b> {t.deadEnd}
          </button>
        ))}
        {flowGraph?.unreachable
          .filter((id) => !flowGraph.deadEnds.includes(id))
          .map((id) => (
            <button key={`u${id}`} type="button" className="pd-finding" onClick={() => focus(id)}>
              <b>{code(id)}</b> {t.unreachable}
            </button>
          ))}
        {flowGraph?.missingSteps.map((m) => (
          <button key={`m${m.flow}${m.from}`} type="button" className="pd-finding" onClick={() => focus(m.from)}>
            <b>
              {m.flow}: {code(m.from)} → {code(m.to)}
            </b>{' '}
            {t.missingStep}
          </button>
        ))}
        <p className="pd-findings__note">{t.flowsNote}</p>
      </section>,
    );

    return () => setInspectorExtra(null);
  }, [diagram, warnings, notes, issues, problems, flowGraph, findings, t, code, focus, byId, nameOf]);

  const field = diagram?.fields[0];
  const focusFlow = level === 'feature' && field && field.flows.length > 1 ? flowKey : undefined;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the diagram is a canvas the pointer works on; its keys are listened to on the window
    // biome-ignore lint/a11y/useKeyWithClickEvents: the left panel and the search select steps from the keyboard
    <div
      ref={root}
      className="pd-board pd-flows pd-dg"
      data-diagram={level}
      data-problems={problems}
      onPointerOver={(e) => hover(e.target as Element)}
      onPointerLeave={() => light(null)}
      onClick={(e) => {
        if (ctrl.current?.consumeDrag()) return;
        // the element under the cursor, whatever the browser picked as the click's target (see Board)
        const target = (document.elementFromPoint(e.clientX, e.clientY) ?? e.target) as Element;

        if (!target.closest('[data-pd-ui],[data-step],[data-pd-exit],[data-pd-feature],[data-pd-ref]')) select(null);
      }}
    >
      <div ref={dots} className="pd-dots" aria-hidden="true" />
      {!diagram ? (
        <div className="pd-empty">{t.detecting}</div>
      ) : (
        <>
          <div ref={world} className="pd-world" style={{ width: diagram.w, height: diagram.h }}>
            <DiagramDrawing
              diagram={diagram}
              selected={selected}
              focusFlow={focusFlow}
              onSelect={(id) => select(id)}
              onOpenScreen={(id) => openScreen(id)}
              onOpenFeature={open}
              onGoTo={(id) => select(id, { focus: true })}
              pageKey={page.key}
            />
          </div>
          <div className="pd-dg-bar" data-pd-ui>
            <FilterBar show={show} counts={diagram.counts} onToggle={toggle} legend={level === 'page'} />
            {problems > 0 && (
              <span
                className="pd-dg-problems"
                title={[...warnings.map((w) => w.message), ...issues.map((i) => i.message)].join('\n')}
              >
                {t.diagramToCheck(problems)}
              </span>
            )}
          </div>
          {diagram.fields.length === 0 && <div className="pd-empty">{t.noFlows}</div>}
        </>
      )}
    </div>
  );
};
