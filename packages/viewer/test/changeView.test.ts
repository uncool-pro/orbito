import { describe, expect, it } from 'vitest';

import { changeViewKey, recallChangeView } from '../src/app/shell/changeView';
import { seatById } from '../src/app/shell/seats';

const store =
  (initial: Record<string, string> = {}) =>
  (key: string) =>
    initial[key] ?? null;

describe('Latest or Approved', () => {
  it('Product opens on Latest and Dev on Approved until the person has chosen', () => {
    expect(recallChangeView(store(), seatById('product'))).toBe('latest');
    expect(recallChangeView(store(), seatById('dev'))).toBe('approved');
  });

  it('the choice is remembered for each seat, and a value nobody wrote is ignored', () => {
    const recall = store({
      [changeViewKey(seatById('dev'))]: 'latest',
      [changeViewKey(seatById('product'))]: 'nonsense',
    });

    expect(recallChangeView(recall, seatById('dev'))).toBe('latest');
    expect(recallChangeView(recall, seatById('product'))).toBe('latest');
    expect(changeViewKey(seatById('dev'))).toBe('pd.changes.dev');
  });
});
