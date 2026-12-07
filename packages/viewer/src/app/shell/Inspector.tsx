import type { ComponentType } from 'react';

import { screenName } from '@uncool-pro/orbito-core';
import type { Screen } from '@uncool-pro/orbito-core';

import { LiveScreen } from '../../board/BoardCard';
import { CommentsLine } from '../Comments';
import { useT } from '../../i18n';
import { useViewer } from '../context';
import { canvasHash, canvasOf, screenHash } from '../routes';
import type { Mode } from '../routes';
import { useCopy } from '../useCopy';
import { DevPanel } from './DevPanel';
import { useInspectorExtra, useSeat, useShell } from './state';

/** The right panel answers by seat: the product seat shows what the screen is and what was agreed on it; the dev seat, its code. */
export const Inspector = ({ mode }: { mode: Mode }) => {
  const { selected } = useShell();
  const seat = useSeat();
  const t = useT();
  const { screens } = useViewer();
  const extra = useInspectorExtra();
  const s = selected ? screens.get(selected) : undefined;

  if (s && seat.inspector === 'code')
    return (
      <aside className="pd-inspector pd-inspector--code" data-pd-ui aria-label={t.code}>
        <DevPanel screen={s} />
      </aside>
    );

  return (
    <aside className="pd-inspector" data-pd-ui aria-label={t.details}>
      {s ? (
        <ScreenInspector key={s.id} screen={s} mode={mode} />
      ) : (
        <>
          {mode !== 'prototype' && extra}
          <p className="pd-muted pd-insp__hint">{mode === 'prototype' ? t.prototypeHint : t.selectHint}</p>
        </>
      )}
    </aside>
  );
};

/**
 * What a person looking at a screen asks first: what it is, which features it belongs to and what the team said about it.
 * Where it leads, the requirements and the components it is built with are in the files Claude reads; everything for
 * developers waits in the dev seat.
 */
const ScreenInspector = ({ screen: s, mode }: { screen: Screen<ComponentType>; mode: Mode }) => {
  const { project } = useViewer();
  const t = useT();
  const vp = project.viewports[s.viewport ?? project.config.defaultViewport]!;
  const scale = Math.min(236 / vp.width, 300 / vp.height);
  const frame = { x: 0, y: 0, w: Math.round(vp.width * scale), h: Math.round(vp.height * scale), scale };
  const inFlows = project.pages.flatMap((p) => p.flows.filter((f) => f.screens.includes(s.id)).map((f) => ({ p, f })));

  return (
    <div className="pd-insp">
      {/* the panel is shown and hidden from the top bar only: one button for one thing */}
      <div className="pd-insp__head">
        <b>{screenName(s)}</b>
      </div>
      <p className="pd-insp__title">
        {s.title} <small>{s.code}</small>
      </p>
      {mode !== 'prototype' && (
        <div className="pd-insp__preview" style={{ width: frame.w, height: frame.h }}>
          <LiveScreen screen={s} viewport={vp} card={{ frame }} />
        </div>
      )}
      {s.note && (
        <section>
          <h4>{t.note}</h4>
          <p>{s.note}</p>
        </section>
      )}
      {inFlows.length > 0 && (
        <section>
          <h4>{t.inFlows}</h4>
          {inFlows.map(({ p, f }) => (
            <a key={`${p.key}${f.key}`} className="pd-insp__flow" href={canvasHash(canvasOf(mode), p.key, f.key)}>
              {f.name} <small className="pd-tree__code">{f.key}</small>
            </a>
          ))}
        </section>
      )}
      <CommentsLine screen={s} />
      <p className="pd-insp__meta">
        {s.viewports && s.viewports.length > 1
          ? `${t.responsive}: ${s.viewports.map((k) => project.viewports[k]?.label ?? k).join(' · ')}`
          : `${vp.label} · ${vp.width}×${vp.height}`}
      </p>
      <ClaudeRef screen={s} />
      {mode !== 'prototype' && (
        <a className="pd-btn pd-btn--primary pd-insp__open" href={screenHash(s.id)}>
          {t.openPrototype}
        </a>
      )}
    </div>
  );
};

/** Outside the dev seat one thing stays for designers too: a reference to the screen to paste into the chat with Claude. */
const ClaudeRef = ({ screen: s }: { screen: Screen<ComponentType> }) => {
  const t = useT();
  const { copied, copy } = useCopy();

  return (
    <button
      type="button"
      className="pd-btn pd-btn--sm"
      title={t.copyForClaudeTip}
      onClick={() => copy('claude', t.claudeRef(screenName(s), s.code ?? '', s.file))}
    >
      {copied === 'claude' ? `✓ ${t.copied}` : t.copyForClaude}
    </button>
  );
};
