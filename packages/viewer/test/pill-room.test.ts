import { describe, expect, it } from 'vitest';

import { pillsRoom } from '../src/board/pillRoom';

const measure = (text: string) => text.length * 6;

describe('the room beside a name card for the pills', () => {
  it('is nothing when no pill is shown', () => {
    expect(pillsRoom(measure, [[], []])).toBe(0);
  });

  it('holds the widest option of each pill shown, so a change of value never moves the board', () => {
    const one = pillsRoom(measure, [['No status', 'In progress'], []]);
    const two = pillsRoom(measure, [
      ['No status', 'In progress'],
      ['No stage', 'Requirements · PM'],
    ]);

    expect(one).toBeGreaterThan(measure('In progress'));
    expect(two - one).toBeGreaterThan(measure('Requirements · PM'));
    expect(pillsRoom(measure, [['In progress', 'No status'], []])).toBe(one);
  });
});
