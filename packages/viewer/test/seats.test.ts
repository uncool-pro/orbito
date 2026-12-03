import { describe, expect, it } from 'vitest';

import { availableSeats, recallSeat, SEATS, seatById, seatFor } from '../src/app/shell/seats';

const store = (initial: Record<string, string> = {}) => {
  const data = { ...initial };

  return {
    data,
    recall: (k: string) => data[k] ?? null,
    remember: (k: string, v: string) => {
      data[k] = v;
    },
  };
};

const ids = (source: Parameters<typeof availableSeats>[0]) => availableSeats(source).map((s) => s.id);

describe('the registry', () => {
  it('has the product seat first, and each seat says what it puts in the slots', () => {
    expect(SEATS[0]?.id).toBe('product');
    expect(seatById('product')).toMatchObject({ inspector: 'screen', overlays: { measure: false, paths: false } });
    expect(seatById('dev')).toMatchObject({ inspector: 'code', overlays: { measure: true, paths: true } });
  });
});

describe('which seats a project offers', () => {
  it('offers dev when the project data says nothing about satellites (older projects)', () => {
    expect(ids(null)).toEqual(['product', 'dev']);
    expect(ids({})).toEqual(['product', 'dev']);
    expect(ids({ satellites: [] })).toEqual(['product', 'dev']);
  });

  it('offers dev when satellites carry no features yet', () => {
    expect(ids({ satellites: [{}, {}] })).toEqual(['product', 'dev']);
  });

  it('offers dev when a satellite that is on brings dev-mode', () => {
    expect(ids({ satellites: [{ features: [] }, { features: ['dev-mode'] }] })).toEqual(['product', 'dev']);
  });

  it('offers only product when features are known and none is dev-mode', () => {
    expect(ids({ satellites: [{ features: [] }, { features: ['other'] }] })).toEqual(['product']);
    expect(ids({ satellites: [{ features: [] }] })).toEqual(['product']);
  });
});

describe('the remembered seat', () => {
  it('starts in the product seat', () => {
    expect(recallSeat(store().recall, store().remember)).toBe('product');
  });

  it('reads the seat that was chosen', () => {
    const s = store({ 'pd.seat': 'dev' });

    expect(recallSeat(s.recall, s.remember)).toBe('dev');
  });

  it('ignores a value it does not know', () => {
    const s = store({ 'pd.seat': 'sofa' });

    expect(recallSeat(s.recall, s.remember)).toBe('product');
  });

  it('moves an old dev switch that was on to the dev seat, once', () => {
    const s = store({ 'pd.devMode': '1' });

    expect(recallSeat(s.recall, s.remember)).toBe('dev');
    expect(s.data).toMatchObject({ 'pd.seat': 'dev', 'pd.devMode': '0' });
    // a later choice of the product seat is not undone by the old key
    s.data['pd.seat'] = 'product';
    expect(recallSeat(s.recall, s.remember)).toBe('product');
  });

  it('leaves an old switch that was off in the product seat', () => {
    const s = store({ 'pd.devMode': '0' });

    expect(recallSeat(s.recall, s.remember)).toBe('product');
    expect(s.data['pd.seat']).toBeUndefined();
  });

  it('falls back to the product seat when the project does not offer the remembered one', () => {
    expect(seatFor('dev', availableSeats({ satellites: [{ features: [] }] })).id).toBe('product');
    expect(seatFor('dev', availableSeats(null)).id).toBe('dev');
  });
});
