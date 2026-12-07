import type { ComponentType } from 'react';

import { flowStatusId, screenName, statusOf } from '@uncool-pro/orbito-core';
import type { Flow, Page, Screen } from '@uncool-pro/orbito-core';

import { LiveScreen } from '../../board/BoardCard';
import { CodePanel } from '../CodePanel';
import { CommentsLine } from '../Comments';
import { openInEditor, pathOnComputer, revealFile, useDevEnv, vscodeLink } from '../../dev';
import { useT } from '../../i18n';
import { useSettings } from '../../settings';
import { useStatuses } from '../../status';
import { useViewer } from '../context';
import { canvasHash, canvasOf, dsHash, screenHash } from '../routes';
import type { Mode } from '../routes';
import { FeaturePills } from '../StatusChip';
import { useCopy } from '../useCopy';
import { useInspectorExtra, useSeat, useShell } from './state';
import { Icon } from '../icons';

/**
 * The feature the panel is about: the flow of the selected screen (the one in the address when it holds that screen,
 * else the first on the page), or the flow in the address when no screen is selected.
 */
const featureOf = (page: Page | undefined, flowKey: string | undefined, selected: string | undefined) => {
  if (!page) return undefined;
  const holds = (f: Flow) => selected !== undefined && f.screens.includes(selected);
  const flow = selected
    ? (page.flows.find((f) => f.key === flowKey && holds(f)) ?? page.flows.find(holds))
    : page.flows.find((f) => f.key === flowKey);

  return flow ? { page, flow } : undefined;
};

/** The right panel answers by seat: the product seat shows the feature, the screen and what was agreed on it; the dev seat, its code. */
export const Inspector = ({ mode, page, flowKey }: { mode: Mode; page?: Page; flowKey?: string }) => {
  const { selected } = useShell();
  const seat = useSeat();
  const t = useT();
  const { screens } = useViewer();
  const extra = useInspectorExtra();
  const s = selected ? screens.get(selected) : undefined;
  const feature = featureOf(page, flowKey, s?.id);

  if (s && seat.inspector === 'code')
    return (
      <aside className="pd-inspector pd-inspector--code" data-pd-ui aria-label={t.code}>
        <DevInspector screen={s} />
      </aside>
    );

  return (
    <aside className="pd-inspector" data-pd-ui aria-label={t.details}>
      {s ? (
        <ScreenInspector key={s.id} screen={s} mode={mode} feature={feature} />
      ) : (
        <>
          {feature && (
            <div className="pd-insp">
              <FeatureSection page={feature.page} flow={feature.flow} />
            </div>
          )}
          {mode !== 'prototype' && extra}
          <p className="pd-muted pd-insp__hint">{mode === 'prototype' ? t.prototypeHint : t.selectHint}</p>
        </>
      )}
    </aside>
  );
};

/**
 * What belongs to a feature and is not a screen: its name, what the team turned on to follow it (work status, handover
 * stage, as pills with a dropdown) and the note Claude or a person left on it, e.g. why a change became a proposal.
 */
const FeatureSection = ({ page, flow }: { page: Page; flow: Flow }) => {
  const t = useT();
  const { team } = useSettings();
  const { stages } = useSeat();
  const statuses = useStatuses();
  const id = flowStatusId(page.key, flow.key);
  const entry = statusOf(statuses, id);

  return (
    <section className="pd-insp__feature" aria-label={t.featureHeading}>
      <h4>{t.featureHeading}</h4>
      <p className="pd-insp__featurename">
        {flow.name} <small className="pd-tree__code">{flow.key}</small>
      </p>
      {(team.workStatus || (team.handoverStages && stages)) && (
        <div className="pd-insp__pills">
          <FeaturePills id={id} entry={entry} />
        </div>
      )}
      {team.handoverStages && stages && <p className="pd-insp__fine">{t.stageHint}</p>}
      {entry.note && (
        <p className="pd-insp__guard">
          <b>{t.featureNote}</b> {entry.note}
        </p>
      )}
    </section>
  );
};

/** "390 × 844 · mobile": the size of the screen and what that size is called. */
const sizeOf = (t: ReturnType<typeof useT>, vp: { label: string; width: number; height: number }) =>
  t.screenSize(vp.width, vp.height, /^[A-Z][^A-Z]*$/.test(vp.label) ? vp.label.toLowerCase() : vp.label);

/**
 * What a person looking at a screen asks first: what it is, which feature it belongs to and what the team said about it.
 * Where it leads, the requirements and the components it is built with are in the files Claude reads; everything for
 * developers waits in the dev seat.
 */
const ScreenInspector = ({
  screen: s,
  mode,
  feature,
}: {
  screen: Screen<ComponentType>;
  mode: Mode;
  feature?: { page: Page; flow: Flow };
}) => {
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
      {!(s.viewports && s.viewports.length > 1) && <p className="pd-insp__size">{sizeOf(t, vp)}</p>}
      {mode !== 'prototype' && (
        <div className="pd-insp__preview" style={{ width: frame.w, height: frame.h }}>
          <LiveScreen screen={s} viewport={vp} card={{ frame }} />
        </div>
      )}
      {feature && <FeatureSection page={feature.page} flow={feature.flow} />}
      {s.note && (
        <section>
          <h4>{t.note}</h4>
          <p>{s.note}</p>
        </section>
      )}
      {inFlows.length > 1 && (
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
      {s.viewports && s.viewports.length > 1 && (
        <p className="pd-insp__meta">
          {`${t.responsive}: ${s.viewports.map((k) => project.viewports[k]?.label ?? k).join(' · ')}`}
        </p>
      )}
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
