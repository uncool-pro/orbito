import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BUILT_IN_VIEWPORTS } from '@uncool-pro/orbito-core';
import type { BoardInput } from '@uncool-pro/orbito-core';

const engine = vi.hoisted(() => ({ runs: 0 }));

vi.mock('@uncool-pro/orbito-core', async (original) => {
  const core = await original<typeof import('@uncool-pro/orbito-core')>();

  return {
    ...core,
    layoutBoard: (input: BoardInput) => {
      engine.runs++;

      return core.layoutBoard(input);
    },
  };
});

const { layoutBoardOnce } = await import('../src/board/layoutCache');

const page = { key: 'p', name: 'P', flows: [{ key: 'F', name: 'F', screens: ['a', 'b'] }] };
const screens = new Map(['a', 'b'].map((id) => [id, { id, title: id, file: `${id}.tsx`, component: null }]));
const base: BoardInput = { pages: [page], page, screens, viewports: BUILT_IN_VIEWPORTS, links: null };
const linked = { a: [{ to: 'b', label: 'Next', trigger: 'tap', x: 10, y: 10, w: 50, h: 20, belowFold: false }] };

beforeEach(() => {
  engine.runs = 0;
});

// With the arrows, a page of a hundred screens and more takes the engine a second or two, and React runs a memo twice
// in development (the board in Docker runs so): the same layout must not be worked out twice.
describe('the board layout, worked out once', () => {
  it('gives the very same layout for the same input, even passed as a new object', () => {
    const first = layoutBoardOnce({ ...base, links: linked });

    expect(layoutBoardOnce({ ...base, links: linked })).toBe(first);
    expect(engine.runs).toBe(1);
  });

  it('works the layout out again when anything in the input is another value', () => {
    const before = layoutBoardOnce({ ...base });
    const after = layoutBoardOnce({ ...base, links: { a: [...linked.a] } });

    expect(after).not.toBe(before);
    expect(after.edges.length).toBeGreaterThan(0);
    expect(layoutBoardOnce({ ...base, flowKey: 'F' })).not.toBe(before);
  });

  it('keeps the last few, so switching back and forth costs nothing', () => {
    const approved = { ...base, links: { a: [...linked.a] } };
    const latest = { ...base, links: { a: [...linked.a] } };
    const a = layoutBoardOnce(approved);
    const b = layoutBoardOnce(latest);
    const runs = engine.runs;

    expect(layoutBoardOnce({ ...approved })).toBe(a);
    expect(layoutBoardOnce({ ...latest })).toBe(b);
    expect(engine.runs).toBe(runs);
  });
});
