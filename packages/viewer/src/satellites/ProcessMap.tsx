import { buildDiagram, processDiagramInput, processGraph } from '@uncool-pro/orbito-core';
import type { DiagramEdge, ProcessProgress } from '@uncool-pro/orbito-core';
import { useEffect, useMemo, useRef, useState } from 'react';

import { Icon } from '../app/icons';

import { useT } from '../i18n';
import { makeMeasure } from '../flows/measure';
import { Arrows, edgeClass, Fields, hueClass, huesOf, Labels } from '../notation/Notation';
import { graphStepsOf, humanName } from './model';
import type { ProfileProcess } from './model';

const SHOW_ALL = { states: true, loops: true, errors: true, other: true } as const;
let measured: ((text: string) => number) | undefined;
/** One canvas for every map's labels, made on first use. */
const measure = (text: string) => {
  measured ??= makeMeasure();

  return measured(text);
};

/**
 * A process drawn as a map, in the notation of the Flows view: the default road in a row, the other roads of a choice
 * as branches that rejoin, loops in a channel above. With the project's progress the steps done get a tick, the current
 * one stands out, and after a choice the road not taken fades. Read-only: it shows how the process runs, for the curious
 * and for debugging; the agent reads the same table.
 */
const Drawing = ({
  process,
  progress,
  fit = false,
}: {
  process: ProfileProcess;
  progress: ProcessProgress | null;
  /** Scaled down to the width of its box (never up): the shape of the process at a glance. */
  fit?: boolean;
}) => {
  const t = useT();
  const { diagram, roles } = useMemo(() => {
    const steps = graphStepsOf(process);
    const input = processDiagramInput(processGraph(steps), humanName(process.name));

    return {
      diagram: buildDiagram({ ...input, measure }, { level: 'feature', show: SHOW_ALL }),
      roles: new Map(process.steps.map((s) => [s.n.toLowerCase(), s])),
    };
  }, [process]);
  const hue = huesOf(diagram.fields);
  const status = (id: string) => progress?.steps[id]?.status;
  // a road of a choice that was not taken: the step chose another one
  const notTaken = (e: DiagramEdge) => {
    const took = progress?.steps[e.from]?.took;

    return !!took && e.kind !== 'loop' && e.to !== took;
  };
  const edgeOf = (e: DiagramEdge) => edgeClass(e, hue(e.field), notTaken(e));
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = box.current;

    if (!fit || !el) return;
    const watch = new ResizeObserver(() => setWidth(el.clientWidth));

    watch.observe(el);

    return () => watch.disconnect();
  }, [fit]);
  const scale = fit && width ? Math.min(1, width / diagram.w) : 1;

  return (
    <div ref={box} className={`pd-procmap${fit ? ' is-fit' : ''}`} data-pd-procmap={process.name}>
      <div className="pd-procmap__world" style={{ width: diagram.w, height: diagram.h, zoom: scale }}>
        <Fields fields={diagram.fields} classOf={(f) => `pd-dg-field ${hueClass(f.hue)}`} />
        <Arrows w={diagram.w} h={diagram.h} edges={diagram.edges} classOf={edgeOf} />
        {diagram.nodes
          .filter((n) => !n.ref && n.kind !== 'exit')
          .map((n) => {
            const s = status(n.screen);
            const step = roles.get(n.screen);

            return (
              <div
                key={n.id}
                className={`pd-dg-card pd-procmap__step ${hueClass(hue(n.field))}${s ? ` is-${s}` : ''}`}
                style={{ left: n.x, top: n.y, width: n.w, height: n.h }}
                data-pd-step={n.screen}
                aria-current={s === 'current' ? 'step' : undefined}
                title={step ? `${humanName(step.role)}${step.skill ? ` · ${step.skill}` : ''}` : undefined}
              >
                <span>{n.label}</span>
                {s === 'current' && <em>{t.processHere}</em>}
              </div>
            );
          })}
        <Labels edges={diagram.edges} classOf={edgeOf} />
      </div>
    </div>
  );
};

/**
 * The map of one process on a satellite's profile: scaled to the column, the whole of it at a glance; a click opens it
 * at full size in a dialog (Esc closes it), where it can be read and scrolled.
 */
export const ProcessMap = ({ process, progress }: { process: ProfileProcess; progress: ProcessProgress | null }) => {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="pd-procmap__open"
        title={t.openProcessMap}
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <Drawing process={process} progress={progress} fit />
      </button>
      <dialog
        ref={dialog}
        className="pd-procmap__dialog"
        aria-label={humanName(process.name)}
        onClose={() => setOpen(false)}
      >
        <header>
          <b>{humanName(process.name)}</b>
          <code>{process.name}</code>
          <button
            type="button"
            className="pd-iconbtn"
            aria-label={t.closeProcessMap}
            onClick={() => dialog.current?.close()}
          >
            <Icon name="x" size={16} />
          </button>
        </header>
        {open && <Drawing process={process} progress={progress} />}
      </dialog>
    </>
  );
};
