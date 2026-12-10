/**
 * ALPHA ONLY (see ALPHA-ONLY.md): the counters of the measuring page `#/perf`. Numbers only: how big the page is, how
 * heavy its live screens are, and the computer it runs on. Nothing that names or describes content: no ids, titles,
 * names, texts, file names, colours or addresses of images leave this module, only counts and sizes.
 *
 * The screens are read after the route, never during a measured phase, and only read: their computed styles are asked
 * for, nothing in them is changed (CLAUDE.md, "Orbito never changes how a screen looks").
 */
import type { Page, Project, Screen } from '@uncool-pro/orbito-core';
import { motionMode } from '../board/motion';

import { version } from '../../../../package.json';
import { LIVE_BUDGET } from '../board/live';
import { shortAgent, sizeHistogram, spread } from './stats';
import type { SizeBucket, Spread } from './stats';
import type { PhaseResult } from './drive';

export type Env = {
  browser: string;
  os: string;
  dpr: number;
  window: { w: number; h: number };
  board: { w: number; h: number };
  cores: number | null;
  memoryGb: number | null;
  orbito: string;
  liveBudget: number;
  longFrames: string | null;
  /** The motion experiment on during the run (board/motion.ts). */
  motion: string;
};

export type ProjectCounts = {
  pages: number;
  /** Which page was measured, by its place in the project (1 = first), never by its name. */
  pageIndex: number;
  screensInProject: number;
  screensOnPage: number;
  /** Cards on the board (a screen drawn twice, as a state, is two). */
  cards: number;
  /** Small cards of screens another feature draws. */
  refCards: number;
  flows: number;
  features: number;
  arrows: number;
  frames: SizeBucket[];
  /** Elements of the whole board (screens, drawing, cards) at the end of the route. */
  boardDom: number;
  fitZoom: number;
};

export type ScreenCounts = {
  /** Live screens read (the ones on the board at the end of the route). */
  sampled: number;
  dom: Spread;
  images: { count: number; sized: number; totalMp: number; maxMp: number };
  backgroundImages: { count: number; unique: number; sized: number; totalMp: number; maxMp: number };
  backdropFilter: number;
  filterBlur: number;
  boxShadow: number;
  fixedOrSticky: number;
};

export type PerfResult = {
  v: 1;
  env: Env;
  project: ProjectCounts;
  screens: ScreenCounts;
  phases: PhaseResult[];
  totalMs: number;
};

/** The screens a page draws: steps, states and the screens of its changes. */
export const screensOfPage = (page: Page) => {
  const ids = new Set<string>();

  for (const f of page.flows) {
    f.screens.forEach((s) => ids.add(s));
    (f.states ?? []).forEach((st) => ids.add(st.screen));
    (f.versions ?? []).forEach((v) => v.screens.forEach((s) => ids.add(s.id)));
  }

  return ids;
};

/** The page with the most screens: the one the measuring page opens on. */
export const busiestPage = (pages: readonly Page[]) =>
  pages.reduce<Page | undefined>(
    (best, p) => (!best || screensOfPage(p).size > screensOfPage(best).size ? p : best),
    undefined,
  );

export const readEnv = (root: HTMLElement, longFrames: string | null): Env => {
  const nav = navigator as Navigator & { deviceMemory?: number };

  return {
    ...shortAgent(nav.userAgent),
    dpr: window.devicePixelRatio,
    window: { w: window.innerWidth, h: window.innerHeight },
    board: { w: root.clientWidth, h: root.clientHeight },
    cores: nav.hardwareConcurrency || null,
    memoryGb: nav.deviceMemory ?? null,
    orbito: version,
    liveBudget: LIVE_BUDGET,
    longFrames,
    motion: motionMode(),
  };
};

export const countProject = (
  root: HTMLElement,
  project: Project<unknown>,
  page: Page,
  byId: ReadonlyMap<string, Screen<unknown>>,
  fitZoom: number,
): ProjectCounts => {
  const cards = [...root.querySelectorAll<HTMLElement>('[data-pd-card]')];
  const sizes = cards.flatMap((c) => {
    const s = byId.get(c.dataset.screen ?? '');
    const vp = s && project.viewports[s.viewport ?? project.config.defaultViewport];

    return vp ? [{ w: vp.width, h: vp.height }] : [];
  });

  return {
    pages: project.pages.length,
    pageIndex: project.pages.indexOf(page) + 1,
    screensInProject: project.screens.length,
    screensOnPage: new Set(cards.map((c) => c.dataset.screen)).size,
    cards: cards.length,
    refCards: root.querySelectorAll('.pd-dg-ref').length,
    flows: page.flows.length,
    features: root.querySelectorAll('.pd-field').length,
    arrows: root.querySelectorAll('.pd-edge').length,
    frames: sizeHistogram(sizes),
    boardDom: root.getElementsByTagName('*').length,
    fitZoom: Math.round(fitZoom * 1000) / 1000,
  };
};

const mp = (w: number, h: number) => (w * h) / 1e6;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** The natural size of an image the page already loaded from this site (or inline); `null` for any other. */
const naturalSize = (url: string): Promise<{ w: number; h: number } | null> => {
  let sameSite = false;

  try {
    const u = new URL(url, document.baseURI);

    sameSite = u.origin === window.location.origin || u.protocol === 'data:' || u.protocol === 'blob:';
  } catch {
    /* not an address */
  }
  if (!sameSite) return Promise.resolve(null);

  return new Promise((done) => {
    const img = new Image();
    const timer = window.setTimeout(() => done(null), 2000);

    img.onload = () => {
      window.clearTimeout(timer);
      done(img.naturalWidth ? { w: img.naturalWidth, h: img.naturalHeight } : null);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      done(null);
    };
    img.src = url;
  });
};

const urlsOf = (backgroundImage: string) =>
  [...backgroundImage.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/g)].map((m) => m[2]!).filter(Boolean);

/** Reads every live screen on the board: elements, images and the styles that cost the graphics card. Read-only. */
export const countScreens = async (root: HTMLElement, onProgress?: (done: number, of: number) => void) => {
  const screens = [...root.getElementsByClassName('pd-card__inner')] as HTMLElement[];
  const domCounts: number[] = [];
  const out = { backdropFilter: 0, filterBlur: 0, boxShadow: 0, fixedOrSticky: 0 };
  const images = { count: 0, sized: 0, totalMp: 0, maxMp: 0 };
  const backgrounds: string[] = [];

  for (const [i, screen] of screens.entries()) {
    const all = screen.getElementsByTagName('*');

    domCounts.push(all.length);
    for (const el of all) {
      const cs = getComputedStyle(el);
      const backdrop = cs.backdropFilter || cs.getPropertyValue('-webkit-backdrop-filter');

      if (backdrop && backdrop !== 'none') out.backdropFilter += 1;
      if (cs.filter.includes('blur(')) out.filterBlur += 1;
      if (cs.boxShadow && cs.boxShadow !== 'none') out.boxShadow += 1;
      if (cs.position === 'fixed' || cs.position === 'sticky') out.fixedOrSticky += 1;
      if (cs.backgroundImage.includes('url(')) backgrounds.push(...urlsOf(cs.backgroundImage));
      if (el instanceof HTMLImageElement) {
        images.count += 1;
        if (el.naturalWidth) {
          const m = mp(el.naturalWidth, el.naturalHeight);

          images.sized += 1;
          images.totalMp += m;
          images.maxMp = Math.max(images.maxMp, m);
        }
      }
    }
    // a breath between screens, so the panel can show progress and the page does not freeze
    if (i % 10 === 9) {
      onProgress?.(i + 1, screens.length);
      await new Promise((r) => window.setTimeout(r, 0));
    }
  }
  const unique = [...new Set(backgrounds)];
  const sizes = new Map<string, { w: number; h: number } | null>();

  for (const url of unique) sizes.set(url, await naturalSize(url));
  const bg = { count: backgrounds.length, unique: unique.length, sized: 0, totalMp: 0, maxMp: 0 };

  for (const url of backgrounds) {
    const s = sizes.get(url);

    if (!s) continue;
    bg.sized += 1;
    bg.totalMp += mp(s.w, s.h);
    bg.maxMp = Math.max(bg.maxMp, mp(s.w, s.h));
  }

  return {
    sampled: screens.length,
    dom: spread(domCounts),
    images: { ...images, totalMp: round2(images.totalMp), maxMp: round2(images.maxMp) },
    backgroundImages: { ...bg, totalMp: round2(bg.totalMp), maxMp: round2(bg.maxMp) },
    ...out,
  } satisfies ScreenCounts;
};
