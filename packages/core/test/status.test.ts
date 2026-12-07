import { describe, expect, it } from 'vitest';

import { flowStatusId, isStage, STAGE_ROLE, STAGES, statusOf } from '../src';

describe('what a feature carries', () => {
  it('has no status and no stage until one is set: there is no default work status', () => {
    expect(statusOf({}, flowStatusId('plants', 'water'))).toEqual({});
    expect(statusOf({ 'flow:plants/other': { status: 'review' } }, 'flow:plants/water')).toEqual({});
  });

  it('reads the status and the stage apart, with the note and the date', () => {
    const file = {
      'flow:plants/water': { status: 'review', stage: 'ux', note: 'a proposal', updatedAt: '2026-12-01' },
    };

    expect(statusOf(file as never, 'flow:plants/water')).toEqual(file['flow:plants/water']);
    expect(statusOf({ a: { stage: 'ui' } }, 'a')).toEqual({ stage: 'ui' });
    expect(statusOf({ a: { status: 'wip' } }, 'a')).toEqual({ status: 'wip' });
  });

  it('leaves unread a value a newer Orbito wrote, and keeps the rest', () => {
    expect(statusOf({ a: { status: 'archived', stage: 'qa', note: 'x' } } as never, 'a')).toEqual({ note: 'x' });
  });

  it('knows the four stages and whose each one is', () => {
    expect(STAGES).toEqual(['requirements', 'ux', 'ui', 'ready']);
    expect(STAGE_ROLE).toEqual({ requirements: 'pm', ux: 'ux', ui: 'ui', ready: 'dev' });
    expect(isStage('ui')).toBe(true);
    expect(isStage('wip')).toBe(false);
  });
});
