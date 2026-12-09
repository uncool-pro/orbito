import { chevron, roundedPath } from '@uncool-pro/orbito-core';
import type { DiagramEdge, DiagramField, DiagramNode } from '@uncool-pro/orbito-core';
import type { ReactNode } from 'react';

import { Icon } from '../app/icons';
import { useT } from '../i18n';

/**
 * The notation of a diagram, drawn once for the two views that show one: the Flows view (each card a name box) and the
 * board (each card a live screen). The fields behind the features, their dark name cards, the cards that lead into
 * another feature, the small cards of screens another feature draws, the arrows and their labels. Styles in
 * `styles/diagram.css`; the board's bigger type in `styles/board.css` under `.pd-board--live`. What lights up under the
 * pointer is `light.ts`, which reads only the world's direct children and the children of its arrow layer (`.pd-svg`):
 * every part here renders as a fragment straight into the world, never inside a wrapper of its own, or the pointer
 * lights nothing in it, without an error (`e2e/board-diagram.spec.ts` checks it on the board and in Flows).
 */

export const hueClass = (hue: string) => `pd-dg-hue--${hue}`;

export const edgeClass = (e: DiagramEdge, hue: string, off: boolean) =>
  `${hueClass(hue)} is-${e.kind}${e.tone === 'error' ? ' is-error' : ''}${off ? ' is-off' : ''}`;

/** The colour of each feature, by its key: an arrow and a card take the colour of the field they are in. */
export const huesOf = (fields: readonly DiagramField[]) => {
  const hueOf = new Map(fields.map((f) => [f.key, f.hue]));

  return (field: string) => hueOf.get(field) ?? 'teal';
};

/** The field behind each feature's cards; the class is the view's (the board's is a plain translucent colour). */
export const Fields = ({
  fields,
  classOf,
}: {
  fields: readonly DiagramField[];
  classOf: (f: DiagramField) => string;
}) => (
  <>
    {fields.map((f) => (
      <div key={f.key} className={classOf(f)} style={{ left: f.x, top: f.y, width: f.w, height: f.h }} />
    ))}
  </>
);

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

/** Every arrow of a diagram, in one layer of the diagram's size. */
export const Arrows = ({
  w,
  h,
  edges,
  classOf,
}: {
  w: number;
  h: number;
  edges: readonly DiagramEdge[];
  classOf: (e: DiagramEdge) => string;
}) => (
  <svg aria-hidden="true" className="pd-svg" width={w} height={h}>
    {edges.map((e) => (
      <Arrow key={e.id} id={e.id} pts={e.pts} dashed={e.dashed} className={classOf(e)} />
    ))}
  </svg>
);

/**
 * An arrow's label: a capsule with its text, a clock first on a way the screen takes by itself, and the whole text as
 * its tooltip when it is shortened.
 */
const EdgeLabel = ({ edge, className }: { edge: DiagramEdge; className: string }) => {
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

/** The labels of every arrow that carries one. */
export const Labels = ({ edges, classOf }: { edges: readonly DiagramEdge[]; classOf: (e: DiagramEdge) => string }) => (
  <>
    {edges
      .filter((e) => e.label && e.labelRect)
      .map((e) => (
        <EdgeLabel key={`l${e.id}`} edge={e} className={`pd-dg-label ${classOf(e)}`} />
      ))}
  </>
);

const HeadText = ({ field }: { field: DiagramField }) => (
  <>
    <i className={hueClass(field.hue)} />
    <b>{field.name}</b>
    <span>{field.meta}</span>
  </>
);

/**
 * The dark card with a feature's name and how much it holds. A link opens the feature (`href`, followed by `onOpen` when
 * the view handles it); without one it only names it. On the board (`live`) it stands in a row with what `children`
 * puts beside it (the feature's pills), within its field.
 */
export const FeatureHead = ({
  field: f,
  href,
  onOpen,
  title,
  live = false,
  children,
}: {
  field: DiagramField;
  href?: string;
  onOpen?: (key: string) => void;
  title?: string;
  live?: boolean;
  children?: ReactNode;
}) =>
  live ? (
    <div
      className="pd-field__head"
      // within its field, the same distance from the right edge as from the left: the pills shrink, never spill
      style={{
        left: f.head.x,
        top: f.head.y,
        height: f.head.h,
        maxWidth: f.x + f.w - f.head.x - (f.head.x - f.x),
      }}
    >
      <a
        className="pd-dg-head"
        style={{ width: f.head.w, height: f.head.h }}
        href={href}
        data-pd-feature={f.key}
        title={title}
      >
        <HeadText field={f} />
      </a>
      {children}
    </div>
  ) : href ? (
    <a
      className="pd-dg-head"
      style={{ left: f.head.x, top: f.head.y, width: f.head.w, height: f.head.h }}
      href={href}
      data-pd-feature={f.key}
      title={title}
      onClick={(ev) => {
        ev.preventDefault();
        onOpen?.(f.key);
      }}
    >
      <HeadText field={f} />
    </a>
  ) : (
    <div
      className="pd-dg-head"
      style={{ left: f.head.x, top: f.head.y, width: f.head.w, height: f.head.h }}
      data-pd-feature={f.key}
    >
      <HeadText field={f} />
    </div>
  );

/**
 * A card that leads into another feature: on the board a link to that feature's board (the board follows it on a click,
 * so a drag that starts on it still moves the board), in the Flows view a button that opens it.
 */
export const ExitCard = ({
  node: n,
  href,
  onOpen,
}: {
  node: DiagramNode;
  href?: string;
  onOpen?: (flowKey: string) => void;
}) => {
  const t = useT();
  const text = (
    <span>
      <small>{t.anotherFeature}</small>
      <b>{n.label}</b>
    </span>
  );

  return href ? (
    <a
      className="pd-dg-exit"
      style={{ left: n.x, top: n.y, width: n.w, height: n.h }}
      href={href}
      data-pd-node={n.id}
      data-pd-exit={n.exit?.flowKey}
    >
      {text}
      <Icon name="arrow-up-right" size={16} />
    </a>
  ) : (
    <button
      type="button"
      className="pd-dg-exit"
      style={{ left: n.x, top: n.y, width: n.w, height: n.h }}
      data-pd-node={n.id}
      data-pd-exit={n.exit?.flowKey}
      onClick={() => n.exit && onOpen?.(n.exit.flowKey)}
    >
      {text}
      <Icon name="arrow-up-right" size={14} />
    </button>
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
