import { describe, expect, it } from 'vitest';

import { activeFeatures, resolveSatellites, satelliteViews } from '@uncool-pro/orbito-core';
import type { Satellite, SatelliteChoice, SatellitePersonal } from '@uncool-pro/orbito-core';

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

const sat = (id: string, more: Partial<Satellite> = {}): Satellite => ({
  id,
  title: id,
  description: '',
  source: 'official',
  ...more,
});
const official = [
  sat('orbit', { always: true }),
  sat('requirements', { always: true }),
  sat('dev', { features: ['dev-mode'] }),
];
/** The satellites as the board gets them: resolved from the team's choice and one person's launch, as the plugin does. */
const project = (input: { local?: Satellite[]; choice?: SatelliteChoice; personal?: SatellitePersonal }) =>
  satelliteViews({ resolved: resolveSatellites({ official, ...input }), contents: {} });

describe('the registry', () => {
  it('has the product seat first, and each seat says what it puts in the slots', () => {
    expect(SEATS[0]?.id).toBe('product');
    expect(seatById('product')).toMatchObject({ inspector: 'screen', overlays: { measure: false, paths: false } });
    expect(seatById('dev')).toMatchObject({ inspector: 'code', overlays: { measure: true, paths: true } });
  });

  it('changes the pills of a feature in the product seat and only shows them in dev', () => {
    expect(seatById('product').pills).toBe('edit');
    expect(seatById('dev').pills).toBe('read');
  });
});

describe('which seats a project offers', () => {
  it('offers dev in a project an older Orbito set up, which has no satellites list', () => {
    expect(ids(null)).toEqual(['product', 'dev']);
    expect(ids(undefined)).toEqual(['product', 'dev']);
  });

  it('offers dev when the Dev satellite is on', () => {
    expect(ids(project({}))).toEqual(['product', 'dev']);
    expect(ids(project({ choice: { satellites: ['dev'] } }))).toEqual(['product', 'dev']);
  });

  it('offers only product when the team left Dev out, or this person turned it off', () => {
    expect(ids(project({ choice: { satellites: [] } }))).toEqual(['product']);
    expect(ids(project({ personal: { off: ['dev'] } }))).toEqual(['product']);
  });

  it('offers the rapid seat when Rapid Prototyping is on, never to a project from before satellites', () => {
    const rapid = sat('rapid-prototyping', { features: ['rapid-mode'] });
    const withRapid = (input: { choice?: SatelliteChoice; personal?: SatellitePersonal }) =>
      satelliteViews({ resolved: resolveSatellites({ official: [...official, rapid], ...input }), contents: {} });

    expect(ids(withRapid({}))).toEqual(['product', 'dev', 'rapid']);
    expect(ids(withRapid({ choice: { satellites: ['rapid-prototyping'] } }))).toEqual(['product', 'rapid']);
    expect(ids(withRapid({ personal: { off: ['rapid-prototyping'] } }))).toEqual(['product', 'dev']);
    expect(ids(null)).not.toContain('rapid');
  });

  it('gives the rapid seat no right panel, only the pages on the left, and the notes in the prototype', () => {
    expect(seatById('rapid')).toMatchObject({ drawer: 'pages', inspector: 'none', notes: true });
    expect(seatById('product').notes).toBe(false);
  });

  it('offers dev to a person who launched it for themselves (.orbito/local/satellites.json)', () => {
    expect(ids(project({ choice: { satellites: [] }, personal: { satellites: ['dev'] } }))).toEqual(['product', 'dev']);
  });

  it('keeps the dev seat when the team replaced Dev with its own satellite', () => {
    const team = sat('team-dev', { source: 'local', replaces: ['dev'] });

    expect(ids(project({ local: [team], choice: { satellites: ['team-dev'] } }))).toEqual(['product', 'dev']);
  });

  it('follows what core says is on: the seats are the active features, nothing else decides', () => {
    const views = project({ choice: { satellites: [] }, personal: { satellites: ['dev'] } });

    expect(availableSeats(views).flatMap((s) => (s.feature ? [s.feature] : []))).toEqual(activeFeatures(views));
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
    expect(seatFor('dev', availableSeats(project({ choice: { satellites: [] } }))).id).toBe('product');
    expect(seatFor('dev', availableSeats(null)).id).toBe('dev');
  });
});
