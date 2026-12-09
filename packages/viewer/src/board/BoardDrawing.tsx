import { memo } from 'react';

import { flowStatusId } from '@uncool-pro/orbito-core';
import type { BoardLayout, StatusEntry } from '@uncool-pro/orbito-core';

import { canvasHash } from '../app/routes';
import { FeaturePills } from '../app/StatusChip';
import { useT } from '../i18n';
import { Arrows, edgeClass, ExitCard, FeatureHead, Fields, huesOf, Labels, RefCard } from '../notation/Notation';

/**
 * The board's drawing around its live screens, in the diagram's notation (`notation/Notation.tsx`). Two layers, each
 * drawn again only when the layout changes, not while the board pans and cards get their live screens: under the cards,
 * the fields and the arrows; over them, the labels, the features' name cards with their pills, the small cards of
 * screens other features draw and the cards that lead into another feature.
 */
export const BoardUnder = memo(({ layout }: { layout: BoardLayout }) => {
  const hue = huesOf(layout.fields);

  return (
    <>
      <Fields fields={layout.fields} classOf={() => 'pd-field'} />
      <Arrows
        w={layout.w}
        h={layout.h}
        edges={layout.edges}
        classOf={(e) => `pd-edge ${edgeClass(e, hue(e.field), false)}`}
      />
    </>
  );
});

export const BoardOver = memo(
  ({
    layout,
    pageKey,
    flowStatus,
  }: {
    layout: BoardLayout;
    pageKey: string;
    /** The work status and handover stage of a flow. */
    flowStatus: (flowKey: string) => StatusEntry;
  }) => {
    const t = useT();
    const hue = huesOf(layout.fields);

    return (
      <>
        <Labels edges={layout.edges} classOf={(e) => edgeClass(e, hue(e.field), false)} />
        {layout.fields.map((f) => (
          <FeatureHead
            key={`h${f.key}`}
            field={f}
            live
            href={canvasHash('board', pageKey, f.key)}
            title={t.openFeature}
          >
            {/* the feature's own (its main flow's); the flows that branch off it carry theirs in the left panel */}
            <FeaturePills id={flowStatusId(pageKey, f.flows[0]!)} entry={flowStatus(f.flows[0]!)} />
          </FeatureHead>
        ))}
        {layout.refs.map((n) => (
          <RefCard key={n.id} node={n} hue={hue(n.ref?.field ?? n.field)} />
        ))}
        {layout.exits.map((n) =>
          n.exit ? <ExitCard key={n.id} node={n} href={canvasHash('board', pageKey, n.exit.flowKey)} /> : null,
        )}
      </>
    );
  },
);
