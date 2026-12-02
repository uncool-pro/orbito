import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { readSatellite, resolveSatellites } from '../src/satellites.ts';
import type { Satellite } from '../src/satellites.ts';

const sat = (id: string, more: Partial<Satellite> = {}): Satellite => ({
  id,
  title: id,
  description: '',
  source: 'official',
  ...more,
});
const official = [sat('orbit', { always: true }), sat('requirements'), sat('ux-design'), sat('ui-design')];
const ids = (on: Satellite[]) => on.map((s) => s.id);

describe('readSatellite', () => {
  it('reads a manifest and keeps only what it knows', () => {
    const r = readSatellite(
      { id: 'ux-design', title: ' UX Design ', description: 'x', extra: 1 },
      'ux-design',
      'official',
    );

    expect(r.satellite).toEqual({ id: 'ux-design', title: 'UX Design', description: 'x', source: 'official' });
  });

  it('refuses an id that is not the folder name, or not a plain id', () => {
    expect(readSatellite({ id: 'other', title: 'x' }, 'ux-design', 'official').error).toMatch(/must match/);
    expect(readSatellite({ id: '../x', title: 'x' }, '../x', 'local').error).toMatch(/lowercase/);
    expect(readSatellite([], 'x', 'local').error).toMatch(/not an object/);
    expect(readSatellite({ id: 'x' }, 'x', 'local').error).toMatch(/title/);
    expect(readSatellite({ id: 'x', title: 'x', requires: 'y' }, 'x', 'local').error).toMatch(/requires/);
  });

  it('refuses a satellite made for a newer Orbito instead of installing half of it', () => {
    expect(readSatellite({ schema: 1, id: 'x', title: 'x' }, 'x', 'local').satellite?.id).toBe('x');
    expect(readSatellite({ schema: 2, id: 'x', title: 'x' }, 'x', 'local').error).toMatch(/newer Orbito/);
    expect(readSatellite({ schema: '1', id: 'x', title: 'x' }, 'x', 'local').error).toMatch(/schema/);
  });
});

describe('resolveSatellites', () => {
  it('without a choice, every satellite is on: a project from before satellites works as it did', () => {
    const r = resolveSatellites({ official, local: [sat('team-banking', { source: 'local' })] });

    expect(ids(r.on)).toEqual(['orbit', 'requirements', 'ui-design', 'ux-design', 'team-banking']);
    expect(r.errors).toEqual([]);
  });

  it('with a choice, the orbit and the chosen ones are on', () => {
    const r = resolveSatellites({ official, choice: { satellites: ['ux-design'] } });

    expect(ids(r.on)).toEqual(['orbit', 'ux-design']);
  });

  it('an empty choice leaves only the orbit', () => {
    expect(ids(resolveSatellites({ official, choice: { satellites: [] } }).on)).toEqual(['orbit']);
  });

  it('says when the choice names a satellite that does not exist', () => {
    const r = resolveSatellites({ official, choice: { satellites: ['ux-desing'] } });

    expect(r.errors).toEqual(['.orbito/satellites.json names ux-desing, but there is no satellite with that id']);
  });

  it('says when a satellite needs one that is off, and how to fix it', () => {
    const r = resolveSatellites({
      official: [...official, sat('research', { requires: ['ux-design'] })],
      choice: { satellites: ['research'] },
    });

    expect(r.errors).toEqual(['satellite research needs ux-design: add "ux-design" to .orbito/satellites.json']);
  });

  it("refuses a project's satellite with the id of one of Orbito's", () => {
    const r = resolveSatellites({ official, local: [sat('ux-design', { source: 'local' })] });

    expect(r.errors[0]).toMatch(/id of one of Orbito's/);
    expect(r.on.filter((s) => s.id === 'ux-design')).toEqual([official[2]]);
  });
});

describe("Orbito's own satellites", () => {
  const root = join(import.meta.dirname, '../../../satellites');
  const shipped = readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) =>
      readSatellite(JSON.parse(readFileSync(join(root, d.name, 'satellite.json'), 'utf8')), d.name, 'official'),
    )
    .map((r) => r.satellite as Satellite);

  it('keep the orbit and the product trio on, whatever the project picks: every interface needs all three roles', () => {
    expect(ids(resolveSatellites({ official: shipped, choice: { satellites: [] } }).on)).toEqual(
      expect.arrayContaining(['orbit', 'requirements', 'ux-design', 'ui-design']),
    );
  });
});
