import type { ComponentType } from 'react';

import { screenName } from '@uncool-pro/orbito-core';
import type { Screen } from '@uncool-pro/orbito-core';

import { LiveScreen } from '../../board/BoardCard';
import { CodePanel } from '../CodePanel';
import { ChangedNote } from './ChangedNote';
import { CommentsLine } from '../Comments';
import { openInEditor, pathOnComputer, revealFile, useDevEnv, vscodeLink } from '../../dev';
import { useT } from '../../i18n';
import { useViewer } from '../context';
import { canvasHash, canvasOf, dsHash, screenHash } from '../routes';
import type { Mode } from '../routes';
import { useCopy } from '../useCopy';
import { useInspectorExtra, useSeat, useShell } from './state';
import { Icon } from '../icons';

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
        <DevInspector screen={s} />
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

/** The dev seat with a screen selected: where it lives, then its code and the code of its components, filling the panel. */
const DevInspector = ({ screen: s }: { screen: Screen<ComponentType> }) => {
  return (
    <>
      <div className="pd-insp pd-insp--devhead">
        <div className="pd-insp__head">
          <b>
            {screenName(s)} <small className="pd-insp__key">{s.code}</small>
          </b>
        </div>
        <ChangedNote screen={s.id} />
        <DevSection screen={s} />
      </div>
      <CodePanel screen={s} />
    </>
  );
};

/**
 * Where the screen lives in code, for whoever builds it (the dev seat): the path on this computer to copy, the file in the
 * editor, the file manager outside a container, and a reference for Claude.
 */
const DevSection = ({ screen: s }: { screen: Screen<ComponentType> }) => {
  const dev = useDevEnv();
  const t = useT();
  const { copied, copy } = useCopy();
  const { ds } = useViewer();
  const full = pathOnComputer(dev, s.file);
  const name = screenName(s);
  const parts = ds.report.screens[s.id] ?? [];

  return (
    <section className="pd-insp__dev">
      <h4>{t.devTitle}</h4>
      <div className="pd-insp__path">
        <code title={full ?? s.file}>{s.file}</code>
        <button
          type="button"
          className="pd-iconbtn pd-iconbtn--sm"
          onClick={() => copy('path', full ?? s.file)}
          aria-label={t.copyPath}
          title={t.copyPath}
        >
          <Icon name={copied === 'path' ? 'check' : 'copy'} size={14} />
        </button>
      </div>
      <div className="pd-insp__devbtns">
        {full && (
          <a className="pd-btn pd-btn--sm" href={vscodeLink(full)}>
            {t.openVsCode}
          </a>
        )}
        {dev && !dev.container && (
          <>
            <button type="button" className="pd-btn pd-btn--sm" onClick={() => void revealFile(s.file)}>
              {t.reveal(dev.platform)}
            </button>
            <button type="button" className="pd-btn pd-btn--sm" onClick={() => void openInEditor(dev, s.file)}>
              {t.openEditor}
            </button>
          </>
        )}
        <button
          type="button"
          className="pd-btn pd-btn--sm"
          title={t.copyForClaudeTip}
          onClick={() => copy('claude', t.claudeRef(name, s.code ?? '', s.file))}
        >
          {copied === 'claude' ? `✓ ${t.copied}` : t.copyForClaude}
        </button>
      </div>
      {parts.length > 0 && (
        <>
          <h4>{t.builtWith}</h4>
          <div className="pd-insp__chips">
            {parts.map((c) => (
              <a key={c} className="pd-mini-chip" href={dsHash(c)}>
                {c}
              </a>
            ))}
          </div>
        </>
      )}
    </section>
  );
};
