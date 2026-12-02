/**
 * Satellites: the parts of Orbito's know-how a project switches on. Each is a folder with a `satellite.json` (read as
 * data, never run) and its `skills/<name>/SKILL.md` and `agents/<name>.md`. Orbito's own satellites ship in the Orbito
 * folder (`satellites/<id>/`); a team's own live in the project (`satellites/<id>/`, same shape). The orbit (`always`)
 * is always on. Which others are on is the project's choice, in `.orbito/satellites.json`; without that file every
 * satellite is on, as before satellites existed. Pure: the callers read the files.
 */

export const SATELLITE_FILE = 'satellite.json';
export const PROJECT_SATELLITES = '.orbito/satellites.json';

export type SatelliteSource = 'official' | 'local';

export type Satellite = {
  id: string;
  title: string;
  description: string;
  /** On in every project (the orbit). */
  always?: boolean;
  /** Other satellites this one cannot work without. */
  requires?: string[];
  source: SatelliteSource;
};

/** The project's choice, `.orbito/satellites.json`. */
export type SatelliteChoice = { satellites?: string[] };

const ID = /^[a-z][a-z0-9-]{0,47}$/;
/**
 * The `satellite.json` layout this Orbito reads. New optional fields need no change (unknown fields are ignored); a
 * field an older Orbito must not ignore (say, a satellite that runs in an image of its own) raises it, so an older
 * Orbito refuses the satellite instead of installing half of it.
 */
const SATELLITE_SCHEMA = 1;

/** A satellite manifest checked field by field; an error names the folder and what is wrong. */
export const readSatellite = (
  value: unknown,
  folder: string,
  source: SatelliteSource,
): { satellite?: Satellite; error?: string } => {
  const where = `satellite ${folder} (${source === 'official' ? "Orbito's" : "the project's"})`;

  if (!value || typeof value !== 'object' || Array.isArray(value))
    return { error: `${where}: satellite.json is not an object` };
  const v = value as Record<string, unknown>;

  if (v.schema !== undefined && !(Number.isInteger(v.schema) && (v.schema as number) >= 1))
    return { error: `${where}: "schema" must be a whole number from 1` };
  if (typeof v.schema === 'number' && v.schema > SATELLITE_SCHEMA)
    return {
      error: `${where}: made for a newer Orbito (satellite schema ${v.schema}, this Orbito reads up to ${SATELLITE_SCHEMA}): update Orbito first`,
    };
  if (typeof v.id !== 'string' || !ID.test(v.id))
    return { error: `${where}: "id" must be lowercase letters, digits and hyphens` };
  if (v.id !== folder) return { error: `${where}: "id" is "${v.id}", but the folder is ${folder}: they must match` };
  if (typeof v.title !== 'string' || !v.title.trim()) return { error: `${where}: "title" is missing` };
  if (v.requires !== undefined && (!Array.isArray(v.requires) || v.requires.some((r) => typeof r !== 'string')))
    return { error: `${where}: "requires" must be a list of satellite ids` };

  return {
    satellite: {
      id: v.id,
      title: v.title.trim(),
      description: typeof v.description === 'string' ? v.description : '',
      ...(v.always === true ? { always: true } : {}),
      ...(Array.isArray(v.requires) && v.requires.length ? { requires: v.requires as string[] } : {}),
      source,
    },
  };
};

/**
 * The satellites on in a project, in a stable order (the orbit first, then Orbito's, then the project's), and what is
 * wrong with the choice. A project's satellite may not take the id of one of Orbito's.
 */
export const resolveSatellites = ({
  official,
  local = [],
  choice,
}: {
  official: Satellite[];
  local?: Satellite[];
  choice?: SatelliteChoice | null;
}): { on: Satellite[]; errors: string[] } => {
  const errors: string[] = [];
  const known = new Map<string, Satellite>();

  for (const s of official) known.set(s.id, s);
  for (const s of local) {
    if (known.has(s.id))
      errors.push(`the project's satellite ${s.id} has the id of one of Orbito's: rename its folder and id`);
    else known.set(s.id, s);
  }
  const chosen = choice?.satellites;
  const wanted = new Set<string>();

  for (const s of known.values()) if (s.always || !chosen) wanted.add(s.id);
  for (const id of chosen ?? []) {
    if (known.has(id)) wanted.add(id);
    else errors.push(`${PROJECT_SATELLITES} names ${id}, but there is no satellite with that id`);
  }
  const rank = (s: Satellite) => (s.always ? 0 : s.source === 'official' ? 1 : 2);
  const on = [...known.values()]
    .filter((s) => wanted.has(s.id))
    .sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));

  for (const s of on) {
    for (const r of s.requires ?? []) {
      if (!wanted.has(r))
        errors.push(
          known.has(r)
            ? `satellite ${s.id} needs ${r}: add "${r}" to ${PROJECT_SATELLITES}`
            : `satellite ${s.id} needs ${r}, which does not exist`,
        );
    }
  }

  return { on, errors };
};
