import { chevron, roundedPath } from '@uncool-pro/orbito-core';
import type { Diagram, DiagramEdge, DiagramNode } from '@uncool-pro/orbito-core';

import { Icon } from '../app/icons';
import { canvasHash } from '../app/routes';
import { useT } from '../i18n';

export const hueClass = (hue: string) => `pd-dg-hue--${hue}`;

/**
 * One arrow, drawn as the diagram's notation says: 1.5 px in the feature's colour, right angles with rounded corners, a
 * dot at the start, an open chevron at the end (fixed size, never scaled with the line). The wide transparent path is
 * the hit area, so a thin line is easy to point at. Hover and fading are classes the view sets directly.
 */
export const Arrow = ({
  pts,
  dashed = false,
  id,
  className = '',
}: {
  pts: { x: number; y: number }[];
  dashed?: boolean;
  id?: string;
  className?: string;
}) => {
  const d = roundedPath(pts, 10);
  const [armA, tip, armB] = chevron(pts);
  const first = pts[0]!;

  return (
    <g className={`pd-dg-edge${dashed ? ' is-dashed' : ''} ${className}`} data-pd-edge={id}>
      <path className="pd-dg-halo" d={d} />
      <path className="pd-dg-line" d={d} />
      <circle className="pd-dg-dot" cx={first.x} cy={first.y} r={4} />
      <polyline className="pd-dg-tip" points={`${armA.x},${armA.y} ${tip.x},${tip.y} ${armB.x},${armB.y}`} />
      {id && <path className="pd-dg-hit" d={d} />}
    </g>
  );
};

/**
 * The small card of a screen another feature draws (`node.ref`): it keeps the screen's place in this feature's row, so
 * the row and its arrows read as if the screen were there, and says where the live one is (`List · P1`, in that
 * feature's colour). A click goes to the live card; the view says how.
 */
export const RefCard = ({
  node,
  hue,
  onGo,
  className = '',
}: {
  node: DiagramNode;
  hue: string;
  onGo?: (screen: string) => void;
  className?: string;
}) => {
  const t = useT();

  return (
    <button
      type="button"
      className={`pd-dg-ref ${hueClass(hue)} ${className}`}
      style={{ left: node.x, top: node.y, width: node.w, height: node.h }}
      data-pd-node={node.id}
      data-pd-ref={node.screen}
      title={t.drawnIn(node.label, node.ref?.name ?? '')}
      onClick={onGo && (() => onGo(node.screen))}
    >
      <b>{node.label}</b>
      <small>· {node.ref?.field}</small>
      <Icon name="arrow-up-right" size={14} />
    </button>
  );
};

export const edgeClass = (e: DiagramEdge, hue: string, off: boolean) =>
  `${hueClass(hue)} is-${e.kind}${e.tone === 'error' ? ' is-error' : ''}${off ? ' is-off' : ''}`;

/**
 * An arrow's label: a capsule with its text, a clock first on a way the screen takes by itself, and the whole text as
 * its tooltip when it is shortened. The board and the Flows view both draw it.
 */
export const EdgeLabel = ({ edge, className }: { edge: DiagramEdge; className: string }) => {
  const t = useT();
  const r = edge.labelRect!;
  const wait = edge.wait ? t.byItself(edge.wait.after ? Math.round(edge.wait.after / 100) / 10 : undefined) : undefined;
  const title = [wait, edge.title].filter(Boolean).join(': ') || undefined;

  return (
    <span
      className={className}
      data-pd-edge={edge.id}
      title={title}
      style={{ left: r.x, top: r.y, width: r.w, height: r.h }}
    >
      {edge.wait && <Icon name="clock" size={12} />}
      {edge.label}
    </span>
  );
};

/** The cards, the field behind them, the arrows and their labels, from a laid-out diagram. Presentation only. */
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
  const hueOf = new Map(diagram.fields.map((f) => [f.key, f.hue]));
  const fade = (flows: string[]) => !!focusFlow && flows.length > 0 && !flows.includes(focusFlow);

  return (
    <>
      {diagram.fields.map((f) => (
        <div
          key={f.key}
          className={`pd-dg-field ${hueClass(f.hue)}`}
          style={{ left: f.x, top: f.y, width: f.w, height: f.h }}
        />
      ))}
      <svg aria-hidden="true" className="pd-svg" width={diagram.w} height={diagram.h}>
        {diagram.edges.map((e) => (
          <Arrow
            key={e.id}
            id={e.id}
            pts={e.pts}
            dashed={e.dashed}
            className={edgeClass(e, hueOf.get(e.field) ?? 'teal', fade(e.flows))}
          />
        ))}
      </svg>
      {diagram.fields.map((f) =>
        diagram.level === 'page' ? (
          <a
            key={`h${f.key}`}
            className="pd-dg-head"
            style={{ left: f.head.x, top: f.head.y, width: f.head.w, height: f.head.h }}
            href={canvasHash('flows', pageKey, f.key)}
            data-pd-feature={f.key}
            title={t.openFeature}
            onClick={(ev) => {
              ev.preventDefault();
              onOpenFeature(f.key);
            }}
          >
            <i className={hueClass(f.hue)} />
            <b>{f.name}</b>
            <span>{f.meta}</span>
          </a>
        ) : (
          <div
            key={`h${f.key}`}
            className="pd-dg-head"
            style={{ left: f.head.x, top: f.head.y, width: f.head.w, height: f.head.h }}
            data-pd-feature={f.key}
          >
            <i className={hueClass(f.hue)} />
            <b>{f.name}</b>
            <span>{f.meta}</span>
          </div>
        ),
      )}
      {diagram.nodes.map((n) => {
        const style = { left: n.x, top: n.y, width: n.w, height: n.h };

        if (n.ref)
          return (
            <RefCard
              key={n.id}
              node={n}
              hue={hueOf.get(n.ref.field) ?? 'teal'}
              onGo={onGoTo}
              className={fade(n.flows) ? 'is-off' : ''}
            />
          );
        if (n.kind === 'exit')
          return (
            <button
              key={n.id}
              type="button"
              className="pd-dg-exit"
              style={style}
              data-pd-node={n.id}
              data-pd-exit={n.exit?.flowKey}
              onClick={() => n.exit && onOpenFeature(n.exit.flowKey)}
            >
              <span>
                <small>{t.anotherFeature}</small>
                <b>{n.label}</b>
              </span>
              <Icon name="arrow-up-right" size={14} />
            </button>
          );

        return (
          // biome-ignore lint/a11y/noStaticElementInteractions: a double click opens the prototype; the left panel does it from the keyboard
          // biome-ignore lint/a11y/useKeyWithClickEvents: selecting a screen from the keyboard is the left panel's job
          <div
            key={n.id}
            className={`pd-dg-card ${hueClass(hueOf.get(n.field) ?? 'teal')} is-${n.kind}${n.tone === 'error' ? ' is-error' : ''}${selected === n.screen ? ' is-selected' : ''}${fade(n.flows) ? ' is-off' : ''}`}
            style={style}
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
      {diagram.edges
        .filter((e) => e.label && e.labelRect)
        .map((e) => (
          <EdgeLabel
            key={`l${e.id}`}
            edge={e}
            className={`pd-dg-label ${edgeClass(e, hueOf.get(e.field) ?? 'teal', fade(e.flows))}`}
          />
        ))}
    </>
  );
};
