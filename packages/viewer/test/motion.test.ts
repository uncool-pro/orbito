// ALPHA ONLY (experiment, ALPHA-ONLY.md): the board's motion experiment.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { keepsPicture, motionOf, motionStep, PAN_STEPS, RASTER_RATIO, STOP_MS } from '../src/board/motion';

describe('motionStep', () => {
  it('does nothing when the experiment is off', () => {
    expect(motionStep('off', 1, 1.1)).toMatchObject({ stretch: false, glass: false });
  });

  it('stretches a step of a zoom in or out at any zoom, never a jump or a pan', () => {
    expect(motionStep('stretch', 1, 1.1).stretch).toBe(true);
    expect(motionStep('stretch', 0.06, 0.05).stretch).toBe(true);
    expect(motionStep('stretch', 1, 1).stretch).toBe(false);
    expect(motionStep('stretch', 0.2, 1)).toMatchObject({ stretch: false, jump: true });
    expect(motionStep('stretch', Number.NaN, 1)).toMatchObject({ stretch: false, jump: true });
  });

  it('leaves out the glass on any move close up, and far away leaves it to the far rule', () => {
    expect(motionStep('glass', 1, 1).glass).toBe(true);
    expect(motionStep('glass', 0.3, 0.3).glass).toBe(false);
    expect(motionStep('stretch', 1, 1).glass).toBe(false);
    expect(motionStep('both', 1, 1.1)).toMatchObject({ stretch: true, glass: true });
  });
});

describe('keepsPicture', () => {
  it('stretches a picture at most RASTER_RATIO either way', () => {
    expect(keepsPicture(1, RASTER_RATIO)).toBe(true);
    expect(keepsPicture(1, RASTER_RATIO * 1.01)).toBe(false);
    expect(keepsPicture(1, 1 / RASTER_RATIO)).toBe(true);
    expect(keepsPicture(1, 0.99 / RASTER_RATIO)).toBe(false);
  });
});

/** A world element and a page with only what the experiment touches (the tests run without a DOM). */
const fakePage = () => {
  const classes = new Set<string>();
  const animations: { cancelled: boolean }[] = [];
  const glassy = {
    isConnected: true,
    animate: () => {
      const a = { cancelled: false, pause: () => {}, cancel: () => (a.cancelled = true) };

      animations.push(a);
      return a;
    },
  };
  const root = { querySelectorAll: () => [glassy, { isConnected: true }] };
  const world = {
    style: { willChange: '' },
    classList: { contains: (c: string) => classes.has(c) },
    querySelectorAll: () => [root],
  };
  let frame: (() => void) | null = null;

  vi.stubGlobal('window', {
    setTimeout,
    clearTimeout,
    requestIdleCallback: (f: () => void) => setTimeout(f, 0),
    cancelIdleCallback: clearTimeout,
    requestAnimationFrame: (f: () => void) => {
      frame = f;
      return 1;
    },
    cancelAnimationFrame: () => {
      frame = null;
    },
  });
  vi.stubGlobal('getComputedStyle', (el: unknown) => ({ backdropFilter: el === glassy ? 'blur(8px)' : 'none' }));
  vi.stubGlobal('performance', { now: () => 0 });

  return {
    world: world as unknown as HTMLElement,
    animations,
    nextFrame: () => {
      const f = frame;

      frame = null;
      f?.();
    },
  };
};

describe('motionOf', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('changes nothing on the world or the screens when off', () => {
    vi.useFakeTimers();
    const { world, animations } = fakePage();
    const m = motionOf(world, () => 'off');

    vi.runAllTimers();
    m.moved(1);
    m.moved(1.1);
    expect(world.style.willChange).toBe('');
    expect(animations).toEqual([]);
  });

  it('holds the glass off only on the elements that have it, and gives it back at the stop', () => {
    vi.useFakeTimers();
    const { world, animations } = fakePage();
    const m = motionOf(world, () => 'glass');

    vi.runAllTimers(); // the idle search for glass
    m.moved(1);
    m.moved(1);
    expect(animations).toHaveLength(1);
    expect(animations[0]?.cancelled).toBe(false);
    vi.advanceTimersByTime(STOP_MS + 1);
    expect(animations[0]?.cancelled).toBe(true);
    m.release();
  });

  it('draws the kept picture again once the zoom is too far from it, and sharp at the stop', () => {
    vi.useFakeTimers();
    const { world, nextFrame } = fakePage();
    const m = motionOf(world, () => 'stretch');

    m.moved(1);
    m.moved(1.2);
    expect(world.style.willChange).toBe('transform');
    m.moved(1.6);
    m.moved(2.1); // more than twice the zoom it was drawn at: one frame without the hint
    expect(world.style.willChange).toBe('');
    nextFrame();
    expect(world.style.willChange).toBe('transform');
    vi.advanceTimersByTime(STOP_MS + 1);
    expect(world.style.willChange).toBe('');
  });

  it('ends the stretch on a jump and after a short pan', () => {
    vi.useFakeTimers();
    const { world } = fakePage();
    const m = motionOf(world, () => 'stretch');

    m.moved(1);
    m.moved(1.1);
    m.moved(2.5);
    expect(world.style.willChange).toBe('');
    m.moved(2.6);
    expect(world.style.willChange).toBe('transform');
    for (let i = 0; i < PAN_STEPS; i++) m.moved(2.6);
    expect(world.style.willChange).toBe('');
    m.release();
  });

  it('puts everything back when the board goes away', () => {
    vi.useFakeTimers();
    const { world, animations } = fakePage();
    const m = motionOf(world, () => 'both');

    vi.runAllTimers();
    m.moved(1);
    m.moved(1.1);
    m.release();
    expect(world.style.willChange).toBe('');
    expect(animations.every((a) => a.cancelled)).toBe(true);
  });
});
