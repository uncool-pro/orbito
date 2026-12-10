import { useEffect, useState } from 'react';

import type { Page } from '@uncool-pro/orbito-core';

import { useViewer } from '../app/context';
import { useShell } from '../app/shell/state';
import { Board } from '../board/Board';
import { MOTIONS, motionMode, setMotionMode } from '../board/motion';
import type { Motion } from '../board/motion';
import { countProject, countScreens, readEnv } from './collect';
import type { PerfResult } from './collect';
import { runRoute } from './drive';
import type { PhaseResult } from './drive';

/**
 * ALPHA ONLY (see ALPHA-ONLY.md): the measuring page, `#/perf[/<page>]`. The normal board of a page with a small panel
 * over it: Start plays a fixed camera route through the board's real input, then the panel shows numbers only (frame
 * timing per phase, the size and weight of the page) and copies them as JSON. Nothing names or shows the project's
 * content, so a person can send the result of a client's project without sending the project.
 */
type State =
  | { kind: 'idle' }
  | { kind: 'running'; index: number; total: number; label: string }
  | { kind: 'reading'; done: number; of: number }
  | { kind: 'done'; result: PerfResult }
  | { kind: 'failed'; message: string };

/** What each mode of the motion experiment does (board/motion.ts), for the picker. Kept for the whole board. */
const MOTION_LABEL: Record<Motion, string> = {
  off: 'Off: as released',
  glass: 'Glass: no blur while moving',
  stretch: 'Stretch: soft while zooming in',
  both: 'Both',
};

const frame = () => new Promise<number>((r) => requestAnimationFrame(r));

export const PerfView = ({ page }: { page: Page }) => {
  const { project, links, screens } = useViewer();
  const { canvas } = useShell();
  const [run, setRun] = useState(0);
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [motion, setMotion] = useState<Motion>(motionMode);
  const busy = state.kind === 'running' || state.kind === 'reading';

  // a run starts on a fresh board (the key below): no live screen kept from before, the same start every time
  // biome-ignore lint/correctness/useExhaustiveDependencies: one run per click; the project and the board are read as they are then
  useEffect(() => {
    if (run === 0) return;
    let gone = false;

    (async () => {
      await frame();
      await frame();
      const root = document.querySelector<HTMLElement>('.pd-main .pd-board');
      const world = root?.querySelector<HTMLElement>('.pd-world');

      if (!root || !world) throw new Error('the board is not on the page');
      const fit = () => canvas.current?.fit();
      const route = await runRoute({ root, world, fit }, (index, total, label) => {
        if (!gone) setState({ kind: 'running', index, total, label });
      });

      if (gone) return;
      setState({ kind: 'reading', done: 0, of: 0 });
      const screenCounts = await countScreens(root, (done, of) => {
        if (!gone) setState({ kind: 'reading', done, of });
      });
      const result: PerfResult = {
        v: 1,
        env: readEnv(root, route.longFrames),
        project: countProject(root, project, page, screens, route.fitK),
        screens: screenCounts,
        phases: route.phases,
        totalMs: route.totalMs,
      };

      if (!gone) setState({ kind: 'done', result });
    })().catch((e: unknown) => {
      if (!gone) setState({ kind: 'failed', message: e instanceof Error ? e.message : String(e) });
    });

    return () => {
      gone = true;
    };
  }, [run]);

  return (
    <>
      <Board key={`perf:${page.key}:${run}`} page={page} />
      <section className="pd-perf" data-pd-ui aria-label="Board performance">
        <header className="pd-perf__head">
          <h2 className="pd-perf__title">Board performance</h2>
          <span className="pd-perf__tag">alpha</span>
        </header>
        {state.kind === 'idle' && (
          <p className="pd-perf__note">
            Plays the same camera route every time (fit, fast zooms, jumps, pans) and shows numbers only: no names,
            texts or images of the project. Takes about a minute; keep your hands off the board meanwhile.
          </p>
        )}
        {state.kind === 'running' && (
          <Progress
            label={`Phase ${state.index + 1} of ${state.total}: ${state.label}`}
            share={state.index / state.total}
          />
        )}
        {state.kind === 'reading' && (
          <Progress
            label={state.of ? `Reading the screens: ${state.done} of ${state.of}` : 'Reading the screens'}
            share={state.of ? state.done / state.of : 0}
          />
        )}
        {state.kind === 'failed' && <p className="pd-perf__note pd-perf__note--bad">Stopped: {state.message}</p>}
        {state.kind === 'done' && <ResultCard result={state.result} />}
        <label className="pd-perf__motion">
          <span>Motion experiment</span>
          <select
            value={motion}
            disabled={busy}
            onChange={(e) => {
              const m = e.target.value as Motion;

              setMotionMode(m);
              setMotion(m);
            }}
          >
            {MOTIONS.map((m) => (
              <option key={m} value={m}>
                {MOTION_LABEL[m]}
              </option>
            ))}
          </select>
        </label>
        <div className="pd-perf__actions">
          {state.kind === 'done' && <CopyButton result={state.result} />}
          <button
            type="button"
            className={`pd-btn pd-btn--sm${state.kind === 'done' ? '' : ' pd-btn--primary'}`}
            disabled={busy || !links}
            onClick={() => setRun((r) => r + 1)}
          >
            {!links
              ? 'Reading the links…'
              : busy
                ? 'Measuring…'
                : state.kind === 'idle'
                  ? 'Start measuring'
                  : 'Run again'}
          </button>
        </div>
      </section>
    </>
  );
};

const Progress = ({ label, share }: { label: string; share: number }) => (
  <div className="pd-perf__progress" role="status">
    <span>{label}</span>
    <progress max={1} value={share} />
  </div>
);

const CopyButton = ({ result }: { result: PerfResult }) => {
  const [said, setSaid] = useState<'copied' | 'failed' | null>(null);
  const json = JSON.stringify(result);

  return (
    <>
      <button
        type="button"
        className="pd-btn pd-btn--sm pd-btn--primary"
        onClick={() => {
          const copying = navigator.clipboard?.writeText(json);

          if (copying)
            copying.then(
              () => setSaid('copied'),
              () => setSaid('failed'),
            );
          else setSaid('failed');
        }}
      >
        {said === 'copied' ? 'Copied' : 'Copy result'}
      </button>
      {/* where the browser refuses the clipboard, the JSON to select and copy by hand */}
      {said === 'failed' && (
        <textarea
          ref={(el) => el?.select()}
          className="pd-perf__json"
          readOnly
          value={json}
          aria-label="Result as JSON"
        />
      )}
    </>
  );
};

const PhaseRow = ({ p, loafSupported }: { p: PhaseResult; loafSupported: boolean }) => {
  const long = p.loaf ?? p.longTasks;

  return (
    <tr>
      <th scope="row">{p.label}</th>
      <td>{p.fps}</td>
      <td>{p.p95Ms}</td>
      <td className={p.over50 ? 'is-bad' : undefined}>{p.over50}</td>
      <td>{loafSupported && long ? long.blockingMs : 'n/a'}</td>
      <td>{p.live}</td>
      <td>{p.liveAfterMs === null ? '–' : `${p.liveTimedOut ? '>' : ''}${p.liveAfterMs}`}</td>
    </tr>
  );
};

const ResultCard = ({ result }: { result: PerfResult }) => {
  const { env, project: pr, screens: sc, phases } = result;
  const long = env.longFrames !== null;

  return (
    <div className="pd-perf__card">
      <p className="pd-perf__meta">
        {env.browser} · {env.os} · DPR {env.dpr} · window {env.window.w}×{env.window.h} · board {env.board.w}×
        {env.board.h} · {env.cores ?? '?'} cores{env.memoryGb ? ` · ${env.memoryGb} GB` : ''} · Orbito {env.orbito}
        {env.motion && env.motion !== 'off' ? ` · motion ${env.motion}` : ''}
      </p>
      <table className="pd-perf__table">
        <thead>
          <tr>
            <th scope="col">Phase</th>
            <th scope="col">fps</th>
            <th scope="col">p95 ms</th>
            <th scope="col">&gt;50 ms</th>
            <th scope="col">{env.longFrames === 'longtask' ? 'Long tasks ms' : 'LoAF ms'}</th>
            <th scope="col">live</th>
            <th scope="col">ready ms</th>
          </tr>
        </thead>
        <tbody>
          {phases.map((p) => (
            <PhaseRow key={p.key} p={p} loafSupported={long} />
          ))}
        </tbody>
      </table>
      {!long && <p className="pd-perf__note">LoAF: n/a in this browser, the frame gaps above still hold.</p>}
      <dl className="pd-perf__facts">
        <dt>Page</dt>
        <dd>
          {pr.screensOnPage} screens ({pr.cards} cards, {pr.refCards} refs) · {pr.flows} flows · {pr.features} features
          · {pr.arrows} arrows · page {pr.pageIndex} of {pr.pages} · {pr.screensInProject} screens in project
        </dd>
        <dt>Frames</dt>
        <dd>{pr.frames.map((f) => `${f.w}×${f.h} ${f.kind} ×${f.count}`).join(' · ')}</dd>
        <dt>DOM</dt>
        <dd>
          per screen min {sc.dom.min} · median {sc.dom.median} · p90 {sc.dom.p90} · max {sc.dom.max} · board{' '}
          {pr.boardDom}
        </dd>
        <dt>Images</dt>
        <dd>
          {sc.images.count} img ({sc.images.totalMp} MP, max {sc.images.maxMp}) · {sc.backgroundImages.count}{' '}
          backgrounds ({sc.backgroundImages.unique} files, {sc.backgroundImages.totalMp} MP, max{' '}
          {sc.backgroundImages.maxMp})
        </dd>
        <dt>Effects</dt>
        <dd>
          backdrop-filter {sc.backdropFilter} · filter blur {sc.filterBlur} · box-shadow {sc.boxShadow} · fixed/sticky{' '}
          {sc.fixedOrSticky}
        </dd>
        <dt>Route</dt>
        <dd>
          {Math.round(result.totalMs / 100) / 10} s · fit zoom {pr.fitZoom} · live budget {env.liveBudget} · read{' '}
          {sc.sampled} live screens
        </dd>
      </dl>
      <p className="pd-perf__note">
        Numbers only, no content. Screenshot this card alone: the rest of the window shows names. ready ms = until every
        card in view had its live screen after a zoom in; n/a = the browser does not report it.
      </p>
    </div>
  );
};
