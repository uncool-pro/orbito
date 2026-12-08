// The personal launch from the board: switches ONE satellite on or off for this person. It writes
// `.orbito/local/satellites.json` and nothing else: never the team's file, never the satellite folders, never a skill.
// Fields of that file this Orbito does not know (written by a newer one) stay as they are: the file grows only. A project
// not updated yet has the file in its old place, `.orbito/satellites.local.json`: the change starts from it and is written
// only to the new place (cli `personal.ts`).
// The skills and agents arrive (or go) with the next update, `/orbito-update`; until then the satellite is "on its way".
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { PERSONAL_SATELLITES, resolveSatellites } from '@uncool-pro/orbito-core';
import type { SatellitePersonal, SatelliteResolved, SatelliteView } from '@uncool-pro/orbito-core';
import { personalSource } from '@uncool-pro/orbito-cli/personal';
import { readChoice, readPersonal, readSatellites } from '@uncool-pro/orbito-cli/shelf';

import { RequestError } from './errors.ts';
import { readForWrite } from './files.ts';
import { readSatelliteViews } from './satellites.ts';

export type LaunchChange = { id?: unknown; on?: unknown };
export type Launched = {
  id: string;
  /** On for this person now. */
  on: boolean;
  /** `on-its-way` until the update installs it. */
  state: SatelliteView['state'];
  /** What the file holds now. */
  personal: { satellites: string[]; off: string[] };
};

/** The shape of a satellite id (`core` keeps the same one for `satellite.json`). */
const ID = /^[a-z][a-z0-9-]{0,47}$/;

/**
 * Turns one satellite on or off for this person and returns how it stands. Refused, with a message for the person:
 * an id that is not a satellite of this project (404), the orbit and anything always on, with its members (403), an
 * extension (it follows the satellite it extends), a change that would break a satellite's `requires`, and a personal
 * file that cannot be read (409: writing would lose what is in it). A file that ends up saying nothing is removed.
 */
export const launchSatellite = (root: string, tool: string, { id, on }: LaunchChange): Launched => {
  if (typeof id !== 'string' || !ID.test(id)) throw new RequestError('invalid satellite id');
  if (typeof on !== 'boolean') throw new RequestError('"on" must be true or false');
  // the folder and the file are the project's own, also once links are followed (a broken link included): nothing is
  // written through a link out
  // (a folder where the file belongs, or one that cannot be read, is refused too: 409)
  const { file, raw } = readForWrite(root, PERSONAL_SATELLITES);
  // the file is still in its old place: the new one must be written even when it says nothing, or the old one counts
  const fromOldPlace = personalSource(root, PERSONAL_SATELLITES) !== PERSONAL_SATELLITES;
  const folder = dirname(file);
  const { personal, warnings } = readPersonal(root);

  if (warnings.length) throw new RequestError(`${warnings[0]} Fix the file first, then try again.`, 409);
  let choice = null;

  try {
    choice = readChoice(root);
  } catch (e) {
    throw new RequestError(e instanceof Error ? e.message : String(e), 409);
  }
  const official = readSatellites(resolve(tool, 'satellites'), 'official').satellites;
  const local = readSatellites(resolve(root, 'satellites'), 'local').satellites;
  const resolveFor = (p: SatellitePersonal): SatelliteResolved =>
    resolveSatellites({ official, local, choice, personal: p });
  const before = resolveFor(personal ?? {});
  const target = before.all.find((s) => s.id === id);

  if (!target) throw new RequestError(`there is no satellite "${id}" in this project`, 404);
  const group = before.all.find((g) => g.members?.includes(id));

  if (target.always || group?.always)
    throw new RequestError(
      group?.always && !target.always
        ? `"${target.title}" is part of ${group.title}, which is always on: it cannot be turned off`
        : `"${target.title}" is always on: it cannot be turned off`,
      403,
    );
  if (target.extends)
    throw new RequestError(
      `"${target.title}" extends ${target.extends}: it is on whenever ${target.extends} is, so switch that one`,
      409,
    );

  const ids = [id, ...(target.members ?? [])];
  const satellites = new Set(personal?.satellites ?? []);
  const off = new Set(personal?.off ?? []);

  // the file says only what differs from the team's choice: start from nothing about this satellite, add what is needed
  for (const x of ids) {
    satellites.delete(x);
    off.delete(x);
  }
  const next = (): SatellitePersonal => ({ satellites: [...satellites].sort(), off: [...off].sort() });
  let after = resolveFor(next());
  const isOn = (x: string) => after.on.some((s) => s.id === x);

  if (on && !ids.every(isOn)) {
    satellites.add(id);
    after = resolveFor(next());
  }
  if (!on && isOn(id)) {
    off.add(id);
    after = resolveFor(next());
  }
  if (on !== isOn(id)) throw new RequestError(`"${target.title}" cannot be turned ${on ? 'on' : 'off'} for you`, 409);
  // a change that makes a satellite miss what it needs is refused, whatever the cause: the board shows no half-working set
  const broken = after.errors.filter((e) => !before.errors.includes(e));

  // turning one on that needs another one that is off: say so for this person, not with the team's file in mind
  const missing = on ? (target.requires ?? []).filter((r) => !isOn(r)) : [];

  if (missing.length)
    throw new RequestError(
      `"${target.title}" needs ${missing.join(', ')}: turn ${missing.length > 1 ? 'those' : 'it'} on first`,
      409,
    );
  if (broken.length)
    throw new RequestError(`"${target.title}" cannot be turned ${on ? 'on' : 'off'}: ${broken.join('; ')}`, 409);

  const result = next();
  // the rest of the file as it is: fields a newer Orbito wrote stay (readPersonal above refused a file it cannot read)
  const kept = Object.entries(raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}).filter(
    ([field]) => field !== 'satellites' && field !== 'off',
  );
  const empty = !result.satellites?.length && !result.off?.length && !kept.length;
  const text = `${JSON.stringify(Object.fromEntries([...kept, ...Object.entries(result)]), null, 2)}\n`;

  if (empty && !fromOldPlace) {
    if (existsSync(file)) rmSync(file);
  } else if (!existsSync(file) || readFileSync(file, 'utf8') !== text) {
    mkdirSync(folder, { recursive: true });
    writeFileSync(file, text);
  }
  const view = readSatelliteViews(root, tool).satellites.find((s) => s.id === id);

  return {
    id,
    on: isOn(id),
    state: view?.state ?? (isOn(id) ? 'on' : 'off'),
    personal: { satellites: result.satellites ?? [], off: result.off ?? [] },
  };
};
