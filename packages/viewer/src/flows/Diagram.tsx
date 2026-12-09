import type { Diagram, DiagramEdge } from '@uncool-pro/orbito-core';

import { canvasHash } from '../app/routes';
import { useT } from '../i18n';
import {
  Arrows,
  edgeClass,
  ExitCard,
  FeatureHead,
  Fields,
  hueClass,
  huesOf,
  Labels,
  RefCard,
} from '../notation/Notation';

/**
 * The Flows view's drawing of a laid-out diagram, in the notation the board shares (`notation/Notation.tsx`): each card a
 * box with the screen's name. Presentation only.
 */
export const DiagramDrawing = ({
  diagram,
  selected,
  focusFlow,
  onSelect,
  onOpenScreen,
  onOpenFeature,
  onGoTo,
  pageKey,
}: {
  diagram: Diagram;
  /** The screen id selected on the board. */
  selected: string | null;
  /** A flow of the feature to bring forward: what is not part of it fades. */
  focusFlow?: string;
  onSelect: (screen: string) => void;
  onOpenScreen: (screen: string) => void;
  onOpenFeature: (flowKey: string) => void;
  /** A screen another feature draws, from its small card: bring the live one into view. */
  onGoTo: (screen: string) => void;
  /** The page the diagram shows: the feature heads link to its flows. */
  pageKey: string;
}) => {
  const t = useT();
  const hue = huesOf(diagram.fields);
  const fade = (flows: string[]) => !!focusFlow && flows.length > 0 && !flows.includes(focusFlow);
  const edgeOf = (e: DiagramEdge) => edgeClass(e, hue(e.field), fade(e.flows));
  const page = diagram.level === 'page';

  return (
    <>
      <Fields fields={diagram.fields} classOf={(f) => `pd-dg-field ${hueClass(f.hue)}`} />
      <Arrows w={diagram.w} h={diagram.h} edges={diagram.edges} classOf={edgeOf} />
      {diagram.fields.map((f) => (
        <FeatureHead
          key={`h${f.key}`}
          field={f}
          // on a page a feature's name opens its own diagram; there it only names it
          href={page ? canvasHash('flows', pageKey, f.key) : undefined}
          title={page ? t.openFeature : undefined}
          onOpen={onOpenFeature}
        />
      ))}
      {diagram.nodes.map((n) => {
        if (n.ref)
          return (
            <RefCard
              key={n.id}
              node={n}
              hue={hue(n.ref.field)}
              onGo={onGoTo}
              className={fade(n.flows) ? 'is-off' : ''}
            />
          );
        if (n.kind === 'exit') return <ExitCard key={n.id} node={n} onOpen={onOpenFeature} icon={14} />;

        return (
          // biome-ignore lint/a11y/noStaticElementInteractions: a double click opens the prototype; the left panel does it from the keyboard
          // biome-ignore lint/a11y/useKeyWithClickEvents: selecting a screen from the keyboard is the left panel's job
          <div
            key={n.id}
            className={`pd-dg-card ${hueClass(hue(n.field))} is-${n.kind}${n.tone === 'error' ? ' is-error' : ''}${selected === n.screen ? ' is-selected' : ''}${fade(n.flows) ? ' is-off' : ''}`}
            style={{ left: n.x, top: n.y, width: n.w, height: n.h }}
            data-step={n.screen}
            data-pd-node={n.id}
            title={n.label}
            onClick={() => onSelect(n.screen)}
            onDoubleClick={() => onOpenScreen(n.screen)}
          >
            <span>{n.label}</span>
            {n.tag && <em>{n.tag}</em>}
          </div>
        );
      })}
      <Labels edges={diagram.edges} classOf={edgeOf} />
    </>
  );
};
