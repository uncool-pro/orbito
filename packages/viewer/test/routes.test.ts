import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Page } from '@uncool-pro/orbito-core';

import {
  awayFrom,
  canvasFromScreen,
  canvasHash,
  focusOnArrival,
  cameFromSettings,
  canvasOf,
  dsHash,
  lastCanvasHash,
  parseRoute,
  pickScreen,
  rememberCanvas,
  rememberSettings,
  SETTINGS_HASH,
  reviewHash,
  satelliteHash,
  screenHash,
} from '../src/app/routes';

afterEach(() => vi.unstubAllGlobals());

describe('parseRoute', () => {
  it('reads the board and the flows diagram with an optional page and flow', () => {
    expect(parseRoute('#/board')).toEqual({ view: 'board' });
    expect(parseRoute('#/board/web')).toEqual({ view: 'board', page: 'web' });
    expect(parseRoute('#/flows/web/checkout')).toEqual({ view: 'flows', page: 'web', flow: 'checkout' });
  });

  it('reads a screen without the query part', () => {
    expect(parseRoute('#/s/home?v=2')).toEqual({ view: 'screen', screen: 'home' });
  });

  it('keeps nested catalog sections together', () => {
    expect(parseRoute('#/ds')).toEqual({ view: 'ds' });
    expect(parseRoute('#/ds/tokens/color')).toEqual({ view: 'ds', section: 'tokens/color' });
  });

  it('treats anything else as the start', () => {
    for (const hash of ['', '#', '#/', '#/nothing', '#/s']) expect(parseRoute(hash)).toEqual({ view: 'start' });
    expect(parseRoute('#/skills')).toEqual({ view: 'skills' });
  });

  it('reads the satellites page, with an optional satellite, and leads the old skills address there', () => {
    expect(parseRoute('#/satellites')).toEqual({ view: 'satellites' });
    expect(parseRoute('#/satellites/product-design')).toEqual({ view: 'satellites', id: 'product-design' });
    expect(satelliteHash('ux design')).toBe('#/satellites/ux%20design');
  });

  it('survives a malformed address', () => {
    expect(parseRoute('#/board/%E0%A4%A')).toEqual({ view: 'board', page: '%E0%A4%A' });
  });
});

describe('settings', () => {
  it('has an address of its own', () => {
    expect(parseRoute('#/settings')).toEqual({ view: 'settings' });
    expect(SETTINGS_HASH).toBe('#/settings');
    expect(canvasOf('settings')).toBe('board');
  });

  it('remembers that settings was the last place, until a canvas is shown again', () => {
    const store = new Map<string, string>();

    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    });
    expect(cameFromSettings()).toBe(false);
    rememberSettings();
    expect(cameFromSettings()).toBe(true);
    rememberCanvas('#/board/web');
    expect(cameFromSettings()).toBe(false);
  });
});

describe('addresses', () => {
  it('reads back what it builds, also for names with spaces and Polish letters', () => {
    expect(parseRoute(canvasHash('board', 'strona główna', 'krok 1'))).toEqual({
      view: 'board',
      page: 'strona główna',
      flow: 'krok 1',
    });
    expect(parseRoute(dsHash('tokens/kolor tła'))).toEqual({ view: 'ds', section: 'tokens/kolor tła' });
    expect(parseRoute(screenHash('ekran ł'))).toEqual({ view: 'screen', screen: 'ekran ł' });
  });

  it('builds the plain forms the links use', () => {
    expect(canvasHash('board')).toBe('#/board');
    expect(canvasHash('flows', 'web')).toBe('#/flows/web');
    expect(canvasHash('board', undefined, 'ignored')).toBe('#/board');
    expect(dsHash()).toBe('#/ds');
    expect(dsHash('health')).toBe('#/ds/health');
  });

  it('keeps the flows diagram and sends every other mode to the board', () => {
    expect(canvasOf('flows')).toBe('flows');
    for (const mode of ['board', 'prototype', 'ds', 'satellites', 'settings'] as const)
      expect(canvasOf(mode)).toBe('board');
  });
});

describe('pickScreen', () => {
  it('opens the screen in the prototype', () => {
    const location = { hash: '#/s/a' };
    const select = vi.fn();

    vi.stubGlobal('window', { location });
    pickScreen('prototype', 'b', select);
    expect(location.hash).toBe('#/s/b');
    expect(select).not.toHaveBeenCalled();
  });

  it('selects and focuses the screen on a canvas, staying where it is', () => {
    const location = { hash: '#/board/web' };
    const select = vi.fn();

    vi.stubGlobal('window', { location });
    pickScreen('board', 'b', select);
    expect(location.hash).toBe('#/board/web');
    expect(select).toHaveBeenCalledWith('b', { focus: true });
  });
});

describe('the way back', () => {
  it('returns to the remembered canvas', () => {
    const store = new Map<string, string>();

    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    });
    expect(lastCanvasHash()).toBe('#/board');
    rememberCanvas('#/flows/web');
    expect(lastCanvasHash()).toBe('#/flows/web');
  });

  it('falls back to the board when storage is blocked', () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    expect(() => rememberCanvas('#/flows')).not.toThrow();
    expect(lastCanvasHash()).toBe('#/board');
  });
});

describe('the review of a change', () => {
  it('reads the change as one part, whatever characters its key has', () => {
    expect(reviewHash('change:hifi/after-the-hi-fi-audits')).toBe('#/review/change%3Ahifi%2Fafter-the-hi-fi-audits');
    expect(parseRoute(reviewHash('change:hifi/after-the-hi-fi-audits'))).toEqual({
      view: 'review',
      change: 'change:hifi/after-the-hi-fi-audits',
    });
    expect(parseRoute('#/review')).toEqual({ view: 'start' });
  });

  it('opens on a screen of the change when the address names one', () => {
    expect(reviewHash('change:ux-audit', 'plant-detail-v2')).toBe('#/review/change%3Aux-audit/plant-detail-v2');
    expect(parseRoute('#/review/change%3Aux-audit/plant-detail-v2')).toEqual({
      view: 'review',
      change: 'change:ux-audit',
      screen: 'plant-detail-v2',
    });
    expect(parseRoute('#/review/change%3Aux-audit')).toEqual({ view: 'review', change: 'change:ux-audit' });
  });
});

describe('from a screen in the prototype to a canvas', () => {
  const page = {
    key: 'plants',
    name: 'Plants',
    flows: [
      { key: 'P1', name: 'Water', screens: ['list', 'detail'], states: [{ screen: 'empty', of: 'list' }] },
      {
        key: 'P2',
        name: 'Add',
        screens: ['list', 'add'],
        versions: [{ key: 'v', name: 'V', screens: [{ id: 'add-v2', replaces: 'add' }] }],
      },
    ],
  } as unknown as Page;

  it('opens the whole page the breadcrumb shows', () => {
    expect(canvasFromScreen('board', page, 'detail', parseRoute('#/board'))).toBe('#/board/plants');
    expect(canvasFromScreen('flows', page, 'detail', parseRoute('#/board/account/A1'))).toBe('#/flows/plants');
  });

  it('keeps the board of one feature when the person came from it and its flow holds the screen', () => {
    expect(canvasFromScreen('board', page, 'detail', parseRoute('#/board/plants/P1'))).toBe('#/board/plants/P1');
    expect(canvasFromScreen('board', page, 'empty', parseRoute('#/flows/plants/P1'))).toBe('#/board/plants/P1');
    expect(canvasFromScreen('board', page, 'add-v2', parseRoute('#/board/plants/P2'))).toBe('#/board/plants/P2');
  });

  it('opens the whole page when that feature does not hold the screen', () => {
    expect(canvasFromScreen('board', page, 'add', parseRoute('#/board/plants/P1'))).toBe('#/board/plants');
    expect(canvasFromScreen('board', page, 'detail', parseRoute('#/board/plants/P9'))).toBe('#/board/plants');
  });

  it('leads to the board when the screen is on no page', () => {
    expect(canvasFromScreen('board', undefined, 'x', parseRoute('#/board'))).toBe('#/board');
  });

  it('asks the canvas to select the screen and bring it into view, as a pick in the search does', () => {
    const select = vi.fn();

    focusOnArrival('detail', select);
    expect(select).toHaveBeenCalledWith('detail', { focus: true });
  });
});

describe('awayFrom', () => {
  const pages = [
    { key: 'plants', name: 'Plants', flows: [{ key: 'water', name: 'Water', screens: [] }] },
  ] as unknown as Page[];

  it('names a page or a feature the project does not have at the moment, and nothing else', () => {
    expect(awayFrom(pages, { view: 'board', page: 'account' })).toBe('page');
    expect(awayFrom(pages, { view: 'flows', page: 'account', flow: 'x' })).toBe('page');
    expect(awayFrom(pages, { view: 'board', page: 'plants', flow: 'gone' })).toBe('flow');
    expect(awayFrom(pages, { view: 'board', page: 'plants', flow: 'water' })).toBeNull();
    expect(awayFrom(pages, { view: 'board', page: 'plants' })).toBeNull();
    expect(awayFrom(pages, { view: 'board' })).toBeNull();
    expect(awayFrom(pages, { view: 'screen', screen: 'a' })).toBeNull();
  });
});
