import { describe, expect, it } from 'vitest';

import { cardUi, standingFor } from '../src/board/view';

// What stands for a screen on a canvas: a version of a change is drawn in the place of the screen it replaces.
const inView = (shown: Record<string, string>, place: Record<string, string>) => ({
  shownIn: (id: string) => shown[place[id] ?? id] ?? id,
  placeOf: (id: string) => place[id],
});

describe('standingFor', () => {
  const place = { detail: 'detail', 'detail-v2': 'detail', 'detail-v3': 'detail' };

  it('is the screen itself when the canvas draws it', () => {
    expect(standingFor(['list', 'detail'], 'list', inView({}, place))).toBe('list');
  });

  it('is the version shown in the place in Latest', () => {
    const latest = inView({ detail: 'detail-v2' }, place);

    expect(standingFor(['list', 'detail-v2'], 'detail', latest)).toBe('detail-v2');
    expect(standingFor(['list', 'detail-v2'], 'detail-v3', latest)).toBe('detail-v2');
  });

  it('is the approved screen in its place when the canvas draws the approved ones', () => {
    expect(standingFor(['list', 'detail'], 'detail-v2', inView({ detail: 'detail' }, place))).toBe('detail');
  });

  it('is nothing when the canvas does not draw it', () => {
    expect(standingFor(['list'], 'other', inView({}, place))).toBeUndefined();
  });
});

describe('cardUi', () => {
  const changes = {
    of: (id: string) => (id === 'new' ? { screen: {} } : id === 'v2' ? { screen: { replaces: 'a' } } : undefined),
  };
  const placeOf = (id: string) => (id === 'v2' || id === 'a' ? 'a' : undefined);

  it('carries the switch and the tag only in Latest', () => {
    const latest = cardUi(changes as never, 'latest', { placeOf });

    expect(latest('v2')).toEqual({ above: true, below: true });
    expect(latest('new')).toEqual({ above: true, below: true });
    expect(latest('plain')).toEqual({ above: false, below: false });
    expect(cardUi(changes as never, 'approved', { placeOf })('a')).toEqual({ above: false, below: false });
  });
});
