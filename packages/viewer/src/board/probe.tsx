import type { ComponentType } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import { linkLabel } from '@uncool-pro/orbito-core';
import type { Hotspot, LinkMap, Project } from '@uncool-pro/orbito-core';
import { FrameContext } from '@uncool-pro/orbito-runtime';

import { probeOrder } from './probeOrder';

/** What a link element says: its aria-label or title, else each of its texts apart (`linkLabel` in core decides). */
const labelOf = (el: Element) => {
  const texts: string[] = [];
  const walk = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);

  for (let n = walk.nextNode(); n; n = walk.nextNode()) texts.push(n.nodeValue ?? '');

  return linkLabel(el.getAttribute('aria-label') ?? el.getAttribute('title'), texts).slice(0, 60);
};

/** How long the probe renders screens before it lets the page draw a frame and answer input. */
const SLICE_MS = 8;

/** The screens the person is looking at: probed first, and handed over before the rest of the project is done. */
export type FirstPass = { ids: ReadonlySet<string>; done: (links: LinkMap) => void };

/**
 * Renders every screen once, offscreen and at its real size, and records each link element with its position.
 * That is how the board knows the arrows (nothing is declared twice) and where on the screen each one starts.
 * `signal` stops it between two screens: what it found so far is returned and is not complete.
 *
 * On a big project this takes seconds, so the screens of `first` (the page on screen) go first and `first.done` gets
 * their links as soon as they are known: the board draws its arrows, and the rest of the project follows. The work is
 * done in slices of a few milliseconds; yielding after every screen instead left the page idle more than half the time,
 * because the browser waits at least 4 ms between timers that follow each other.
 */
export const probeLinks = async (
  project: Project<ComponentType>,
  signal?: AbortSignal,
  first?: FirstPass,
): Promise<LinkMap> => {
  const host = document.createElement('div');

  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden;pointer-events:none;contain:layout style';
  document.body.appendChild(host);
  const out: LinkMap = {};
  const { order, firstCount } = probeOrder(project.screens, first?.ids);
  let sliceStart = Number.NEGATIVE_INFINITY;

  try {
    for (const [i, s] of order.entries()) {
      if (first && firstCount && i === firstCount) first.done({ ...out });
      // a fresh task for each slice: never flush a root while React is rendering, and let the page draw and answer input
      if (performance.now() - sliceStart > SLICE_MS) {
        await new Promise((r) => setTimeout(r, 0));
        sliceStart = performance.now();
      }
      if (signal?.aborted) break;
      const vp = project.viewports[s.viewport ?? project.config.defaultViewport]!;
      const box = document.createElement('div');

      box.style.cssText = `position:relative;width:${vp.width}px;height:${vp.height}px;overflow:hidden`;
      host.appendChild(box);
      const root = createRoot(box);
      const Screen = s.component;

      try {
        flushSync(() =>
          root.render(
            <FrameContext.Provider value={{ mode: 'probe', viewport: vp }}>
              <Screen />
            </FrameContext.Provider>,
          ),
        );
        const origin = box.getBoundingClientRect();
        const spots: Hotspot[] = [];

        box.querySelectorAll('[data-pd-to], [data-pd-back]').forEach((el) => {
          const r = el.getBoundingClientRect();
          // a <Transition> (error, timeout) has no box: anchor it to the middle of the screen
          const hidden = r.width === 0 && r.height === 0;
          const y = hidden ? vp.height / 2 : r.top - origin.top;

          spots.push({
            to: el.hasAttribute('data-pd-back') ? null : el.getAttribute('data-pd-to'),
            label: labelOf(el),
            trigger: el.getAttribute('data-pd-trigger') ?? 'tap',
            x: hidden ? vp.width / 2 : r.left - origin.left,
            y,
            w: r.width,
            h: r.height,
            belowFold: !hidden && y + r.height / 2 > vp.height,
            ...(Number(el.getAttribute('data-pd-after')) > 0
              ? { after: Number(el.getAttribute('data-pd-after')) }
              : {}),
          });
        });
        out[s.id] = spots;
      } catch (err) {
        console.error(`[orbito] screen "${s.id}" failed to render in the link probe`, err);
        out[s.id] = [];
      } finally {
        root.unmount();
        box.remove();
      }
    }
  } finally {
    host.remove();
  }

  return out;
};
