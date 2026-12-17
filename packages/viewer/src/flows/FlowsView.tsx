import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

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
import { canvasHash, openScreen } from '../app/routes';
import { setInspectorExtra, setZoom, useShell } from '../app/shell/state';
import { AiNotes } from '../app/shell/AiNotes';
import { notesText } from '../app/shell/notesText';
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
  const starts = useMemo(
    () =>
      project.pages.flatMap((p) =>
        flowsWithoutStates(p.flows)
          .filter((f) => (f.path ?? 'happy') === 'happy')
          .map((f) => f.screens[0])
          .filter((s): s is string => !!s),
      ),
    [project.pages],
  );
  const flowGraph = useMemo(() => {
    const flows = flowsWithoutStates(page.flows);

    return links
      ? computeFlowGraph({
          scope: [...new Set(flows.filter((f) => !flowKey || f.key === flowKey).flatMap((f) => f.screens))],
          flows,
          links,
          screens: byId,
          starts,
          viewports: project.viewports,
        })
      : null;
  }, [links, page, flowKey, byId, project.viewports, starts]);
  const code = useCallback((id: string) => byId.get(id)?.code ?? id, [byId]);
  /** A screen as the AI reads it: its code, name and id (the file name). */
  const plain = useCallback(
    (id: string) => (byId.has(id) ? `${code(id)} ${nameOf(id)} (${id})` : id),
    [byId, code, nameOf],
  );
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

  // a screen with no way in or out is both a dead end and unreachable: listed once, so counted once
  const findings = flowGraph
    ? flowGraph.deadEnds.length +
      flowGraph.unreachable.filter((id) => !flowGraph.deadEnds.includes(id)).length +
      flowGraph.missingSteps.length
    : 0;
  /** The click-through findings, one group per flow of this page (or of the feature shown), in page order. */
  const protoGroups = useMemo(() => {
    if (!flowGraph) return [];
    const flows = page.flows.filter((f) => !flowKey || f.key === flowKey);
    const flowOf = (id: string) =>
      flows.find((f) => f.screens.includes(id)) ?? flows.find((f) => f.states?.some((st) => st.screen === id));
    const groups = new Map<
      string,
      { key: string; name: string; items: { key: string; focus: string; node: ReactNode; text: string }[] }
    >();
    const add = (
      flow: { key: string; name: string } | undefined,
      key: string,
      focusOn: string,
      node: ReactNode,
      text: string,
    ) => {
      const k = flow?.key ?? '';
      const group = groups.get(k) ?? { key: k, name: flow?.name ?? t.otherScreens, items: [] };

      group.items.push({ key, focus: focusOn, node, text });
      groups.set(k, group);
    };

    flowGraph.deadEnds.forEach((id) =>
      add(flowOf(id), `d${id}`, id, [<b key="b">{code(id)}</b>, ' ', t.deadEnd], `${plain(id)} ${t.deadEnd}`),
    );
    flowGraph.unreachable
      .filter((id) => !flowGraph.deadEnds.includes(id))
      .forEach((id) =>
        add(flowOf(id), `u${id}`, id, [<b key="b">{code(id)}</b>, ' ', t.unreachable], `${plain(id)} ${t.unreachable}`),
      );
    flowGraph.missingSteps.forEach((m) =>
      // an alternative flow through this feature's screens is still named, even on the feature's own view
      add(
        page.flows.find((f) => f.key === m.flow),
        `m${m.flow}${m.from}`,
        m.from,
        [
          <b key="b">
            {code(m.from)} → {code(m.to)}
          </b>,
          ' ',
          t.missingStep,
        ],
        `${plain(m.from)} → ${plain(m.to)}: ${t.missingStep}`,
      ),
    );
    const order = new Map(flows.map((f, i) => [f.key, i]));

    return [...groups.values()].sort((a, b) => (order.get(a.key) ?? 1e9) - (order.get(b.key) ?? 1e9));
  }, [flowGraph, page.flows, flowKey, code, plain, t]);
  const notConnected = useMemo(
    () => (flowGraph?.notConnected ?? []).flatMap((k) => page.flows.filter((f) => f.key === k)),
    [flowGraph, page.flows],
  );

  useEffect(() => {
    const item = (i: { key: string; focus: string; node: ReactNode }) => (
      <button key={i.key} type="button" className="pd-finding" onClick={() => focus(i.focus)}>
        {i.node}
      </button>
    );

    const diagramLines = [
      ...warnings.map((w) => ({
        key: `${w.kind}${w.flow}${w.screen}${w.message}`,
        screen: w.screen && byId.has(w.screen) ? w.screen : undefined,
        node:
          w.screen && t.diagramLine[w.kind]
            ? [<b key="b">{nameOf(w.screen)}</b>, ' ', t.diagramLine[w.kind]]
            : w.message,
        text: w.screen && t.diagramLine[w.kind] ? `${plain(w.screen)} ${t.diagramLine[w.kind]}` : w.message,
      })),
      ...issues.map((i) => ({ key: `${i.kind}${i.ids.join()}`, screen: undefined, node: i.message, text: i.message })),
    ];
    const line = (l: { key: string; screen?: string; node: ReactNode }) =>
      l.screen ? (
        <button key={l.key} type="button" className="pd-finding" onClick={() => focus(l.screen as string)}>
          {l.node}
        </button>
      ) : (
        <p key={l.key} className="pd-finding">
          {l.node}
        </p>
      );
    const flowName = flowKey && page.flows.find((f) => f.key === flowKey)?.name;
    const where = flowName ? `${page.name} / ${flowName}` : page.name;
    const text = () =>
      notesText(t.aiNotesTitle(where), [
        { heading: t.aiNotesDiagram, lines: diagramLines.map((l) => l.text) },
        {
          heading: t.protoChecks,
          lines: [
            ...notConnected.map((f) => `${f.name} (${f.key}) ${t.notConnected}`),
            ...protoGroups.flatMap((g) => g.items.map((i) => (g.key ? `${g.name}: ${i.text}` : i.text))),
          ],
        },
        { heading: t.aiNotesNotDrawn, lines: notes.map((w) => w.message) },
      ]);

    // the person reads the diagram; what Orbito found in it is the AI's work: one folded line at the bottom
    setInspectorExtra(
      <section className="pd-insp pd-findings">
        <p className="pd-findings__note">{t.flowsNote}</p>
        {/* the number counts what the AI has to fix; the links the diagram does not draw are not wrong, so they ride
            along inside (with their own number) and never make the line appear on their own */}
        <AiNotes key={`${page.key}/${flowKey ?? ''}`} count={problems + findings + notConnected.length} text={text}>
          {diagramLines.length > 0 && (
            <details className="pd-findings__group" open>
              <summary>
                {t.aiNotesDiagram} <span className="pd-count">{diagramLines.length}</span>
              </summary>
              {diagramLines.map(line)}
            </details>
          )}
          {(findings > 0 || notConnected.length > 0) && (
            <details className="pd-findings__group" open>
              <summary>
                {t.protoChecks} <span className="pd-count">{findings + notConnected.length}</span>
              </summary>
              <p className="pd-muted">{t.protoNote}</p>
              {notConnected.map((f) => (
                <button
                  key={`n${f.key}`}
                  type="button"
                  className="pd-finding"
                  onClick={() => f.screens[0] && focus(f.screens[0])}
                >
                  <b>{f.name}</b> {t.notConnected}
                </button>
              ))}
              {protoGroups.map((g) =>
                protoGroups.length === 1 ? (
                  g.items.map(item)
                ) : (
                  <details key={`g${g.key}`} className="pd-findings__group">
                    <summary>
                      {g.name} <span className="pd-count">{g.items.length}</span>
                    </summary>
                    {g.items.map(item)}
                  </details>
                ),
              )}
            </details>
          )}
          {/* links the diagram leaves out on purpose (navigation no flow follows): nothing is wrong, so they stay folded */}
          {notes.length > 0 && (
            <details className="pd-findings__group">
              <summary>{t.diagramNotDrawn(notes.length)}</summary>
              {notes.map((w) =>
                line({
                  key: `${w.kind}${w.screen}${w.message}`,
                  screen: w.screen && byId.has(w.screen) ? w.screen : undefined,
                  node: w.message,
                }),
              )}
            </details>
          )}
        </AiNotes>
      </section>,
    );

    return () => setInspectorExtra(null);
  }, [
    warnings,
    notes,
    issues,
    problems,
    findings,
    protoGroups,
    notConnected,
    t,
    focus,
    byId,
    nameOf,
    plain,
    page.key,
    page.name,
    page.flows,
    flowKey,
  ]);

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
          </div>
          {diagram.fields.length === 0 && <div className="pd-empty">{t.noFlows}</div>}
        </>
      )}
    </div>
  );
};
