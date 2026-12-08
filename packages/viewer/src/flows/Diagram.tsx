import { chevron, roundedPath } from '@uncool-pro/orbito-core';
import type { Diagram, DiagramEdge } from '@uncool-pro/orbito-core';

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
    <g className={`pd-dg-edge${dashed ? ' is-dashed' : ''} ${className}`} data-edge={id}>
      <path className="pd-dg-halo" d={d} />
      <path className="pd-dg-line" d={d} />
      <circle className="pd-dg-dot" cx={first.x} cy={first.y} r={4} />
      <polyline className="pd-dg-tip" points={`${armA.x},${armA.y} ${tip.x},${tip.y} ${armB.x},${armB.y}`} />
      {id && <path className="pd-dg-hit" d={d} />}
    </g>
  );
};

export const edgeClass = (e: DiagramEdge, hue: string, off: boolean) =>
  `${hueClass(hue)} is-${e.kind}${e.tone === 'error' ? ' is-error' : ''}${off ? ' is-off' : ''}`;

/** The cards, the field behind them, the arrows and their labels, from a laid-out diagram. Presentation only. */
export const DiagramDrawing = ({
  diagram,
  selected,
  focusFlow,
  onSelect,
  onOpenScreen,
  onOpenFeature,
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
            data-feature={f.key}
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
            data-feature={f.key}
          >
            <i className={hueClass(f.hue)} />
            <b>{f.name}</b>
            <span>{f.meta}</span>
          </div>
        ),
      )}
      {diagram.nodes.map((n) => {
        const style = { left: n.x, top: n.y, width: n.w, height: n.h };

        if (n.kind === 'exit')
          return (
            <button
              key={n.id}
              type="button"
              className="pd-dg-exit"
              style={style}
              data-node={n.id}
              data-exit={n.exit?.flowKey}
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
            data-node={n.id}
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
          <span
            key={`l${e.id}`}
            className={`pd-dg-label ${edgeClass(e, hueOf.get(e.field) ?? 'teal', fade(e.flows))}`}
            data-edge={e.id}
            style={{ left: e.labelRect!.x, top: e.labelRect!.y, width: e.labelRect!.w, height: e.labelRect!.h }}
          >
            {e.label}
          </span>
        ))}
    </>
  );
};
