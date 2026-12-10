// ALPHA ONLY (experiment, ALPHA-ONLY.md): the board's motion experiment.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { motionOf, motionStep, STOP_MS } from '../src/board/motion';

describe('motionStep', () => {
  it('does nothing when the experiment is off', () => {
    expect(motionStep('off', 1, 1.1)).toEqual({ stretch: false, glass: false });
  });

  it('stretches a step of a zoom in or out close up, never a jump or a pan', () => {
    expect(motionStep('stretch', 1, 1.1).stretch).toBe(true);
    expect(motionStep('stretch', 1, 0.9).stretch).toBe(true);
    expect(motionStep('stretch', 1, 1).stretch).toBe(false);
    expect(motionStep('stretch', 0.2, 1).stretch).toBe(false);
    expect(motionStep('stretch', Number.NaN, 1).stretch).toBe(false);
  });

  it('never stretches far out, where the browser would keep a picture of the whole page large', () => {
    expect(motionStep('stretch', 0.25, 0.27).stretch).toBe(false);
    expect(motionStep('both', 0.32, 0.29).stretch).toBe(false);
  });

  it('leaves out the glass on any move close up, and far away leaves it to the far rule', () => {
    expect(motionStep('glass', 1, 1).glass).toBe(true);
    expect(motionStep('glass', 0.3, 0.3).glass).toBe(false);
    expect(motionStep('stretch', 1, 1).glass).toBe(false);
    expect(motionStep('both', 1, 1.1)).toEqual({ stretch: true, glass: true });
  });
});

/** A world element and a page with only what the experiment touches (the tests run without a DOM). */
const fakePage = () => {
  const added: string[] = [];
  const classes = new Set<string>();
  const world = {
    style: { willChange: '' },
    classList: {
      add: (c: string) => classes.add(c),
      remove: (c: string) => classes.delete(c),
      contains: (c: string) => classes.has(c),
    },
  };

  vi.stubGlobal('window', { setTimeout, clearTimeout });
  vi.stubGlobal('document', {
    getElementById: (id: string) => (added.includes(id) ? {} : null),
    createElement: () => ({ id: '', textContent: '' }),
    head: { append: (el: { id: string }) => added.push(el.id) },
  });

  return { world: world as unknown as HTMLElement, classes, added };
};

describe('motionOf', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('changes nothing on the world or the page when off', () => {
    const { world, classes, added } = fakePage();
    const m = motionOf(world, () => 'off');

    m.moved(1);
    m.moved(1.1);
    expect(world.style.willChange).toBe('');
    expect(classes.size).toBe(0);
    expect(added).toEqual([]);
  });

  it('puts everything back once the camera has stood still', () => {
    vi.useFakeTimers();
    const { world, classes, added } = fakePage();
    const m = motionOf(world, () => 'both');

    m.moved(1);
    m.moved(1.1);
    expect(world.style.willChange).toBe('transform');
    expect(classes.has('is-moving')).toBe(true);
    expect(added).toEqual(['pd-alpha-motion']);
    vi.advanceTimersByTime(STOP_MS - 10);
    m.moved(1.15);
    vi.advanceTimersByTime(STOP_MS - 10);
    expect(world.style.willChange).toBe('transform');
    vi.advanceTimersByTime(20);
    expect(world.style.willChange).toBe('');
    expect(classes.has('is-moving')).toBe(false);
  });

  it('draws sharp at once on a jump, and goes on stretching through a pan', () => {
    const { world } = fakePage();
    const m = motionOf(world, () => 'stretch');

    m.moved(1);
    m.moved(1.1);
    m.moved(1.1);
    expect(world.style.willChange).toBe('transform');
    m.moved(2.5);
    expect(world.style.willChange).toBe('');
    m.release();
  });

  it('puts everything back when the board goes away', () => {
    const { world, classes } = fakePage();
    const m = motionOf(world, () => 'both');

    m.moved(1);
    m.moved(1.1);
    m.release();
    expect(world.style.willChange).toBe('');
    expect(classes.has('is-moving')).toBe(false);
  });
});
