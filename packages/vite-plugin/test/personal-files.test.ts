// What happens when a file the board writes is not what it should be: a folder where Docker mounts a single file that
// did not exist (the team's settings or the statuses, on a clone made before the update created them; a person's own
// files are in a folder mounted as a folder, so a fresh clone has nothing of the kind there), or JSON that is not an object. Reading never throws and the board shows a
// problem with the fix; writing is refused with a 409 and nothing is lost.
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { RequestError } from '../src/errors.ts';
import { changeComments } from '../src/comments.ts';
import { launchSatellite } from '../src/launch.ts';
import { readSettings, mountProblems, saveSettings } from '../src/settings.ts';
import { readStatus, saveStatus } from '../src/status.ts';

let root: string;
const FILES = {
  team: '.orbito/settings.json',
  local: '.orbito/local/settings.json',
  models: '.orbito/local/models.json',
} as const;
const put = (rel: string, text: string) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
};
const refused = (fn: () => unknown): RequestError => {
  try {
    fn();
  } catch (e) {
    return e as RequestError;
  }
  throw new Error('was not refused');
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'orbito-personal-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('a folder where a file belongs (Docker makes one at a single-file mount whose file was not there)', () => {
  beforeEach(() => {
    for (const rel of [...Object.values(FILES), '.orbito/status.json', '.orbito/local/satellites.json'])
      mkdirSync(join(root, rel), { recursive: true });
  });

  it('is read as empty, never an error: the board opens', () => {
    expect(readSettings(root)).toEqual({
      team: { handoverStages: false, workStatus: false, reviewStages: false },
      local: {},
      models: {},
    });
    expect(readStatus(root)).toEqual({});
  });

  it('is a problem on the board for each of them, saying what to do', () => {
    const problems = mountProblems(root);

    // the person's files too: a compose from before 0.9.80 mounted each on its own, so Docker may have made a folder
    // there on a clone that ran it before the update
    expect(problems.map((p) => p.file).sort()).toEqual([
      '.orbito/local/models.json',
      '.orbito/local/satellites.json',
      '.orbito/local/settings.json',
      '.orbito/settings.json',
      '.orbito/status.json',
    ]);
    expect(problems[0]).toMatchObject({ level: 'warning' });
    expect(problems[0]?.message).toMatch(/is a folder, not a file.*orbito update.*removes the folder when it is empty/);
  });

  it.each(['team', 'local', 'models'] as const)('refuses to save the %s scope, with a 409 and the fix', (scope) => {
    const set = scope === 'team' ? { workStatus: true } : scope === 'local' ? { name: 'Ola' } : { models: 'high' };
    const e = refused(() => saveSettings(root, { scope, set }));

    expect(e.code).toBe(409);
    expect(e.message).toMatch(/is a folder, not a file/);
  });

  it('refuses a status and a satellite launch the same way', () => {
    expect(refused(() => saveStatus(root, { id: 'flow:a/x', status: 'wip' })).code).toBe(409);
    const tool = join(root, 'tool');

    put('tool/package.json', '{}');
    put('tool/satellites/dev/satellite.json', JSON.stringify({ id: 'dev', title: 'dev' }));
    const e = refused(() => launchSatellite(root, tool, { id: 'dev', on: true }));

    expect(e.code).toBe(409);
    expect(e.message).toMatch(/folder, not a file/);
  });

  it('leaves the files absent from the problem list once they are real files', () => {
    for (const rel of Object.values(FILES)) {
      rmSync(join(root, rel), { recursive: true });
      put(rel, '{}\n');
    }
    expect(
      mountProblems(root)
        .map((p) => p.file)
        .sort(),
    ).toEqual(['.orbito/local/satellites.json', '.orbito/status.json']);
  });
});

describe('a settings file that is valid JSON but not an object', () => {
  it.each(['team', 'local', 'models'] as const)('is not overwritten by the %s scope', (scope) => {
    const set = scope === 'team' ? { workStatus: true } : scope === 'local' ? { name: 'Ola' } : { models: 'high' };

    put(FILES[scope], '"just a string"');
    const e = refused(() => saveSettings(root, { scope, set }));

    expect(e.code).toBe(409);
    expect(e.message).toMatch(/not a JSON object/);
    expect(readFileSync(join(root, FILES[scope]), 'utf8')).toBe('"just a string"');
  });
});

describe('the note of a status entry', () => {
  const read = () => JSON.parse(readFileSync(join(root, '.orbito/status.json'), 'utf8'));

  it('stays when a change sends only a stage, so a note Claude wrote is never overwritten', () => {
    put('.orbito/status.json', '{ "flow:a/x": { "status": "wip", "note": "keep me" } }');
    const saved = saveStatus(root, { id: 'flow:a/x', stage: 'ux' }, '2026-12-08');

    expect(saved).toMatchObject({ status: 'wip', stage: 'ux', note: 'keep me' });
    expect(read()['flow:a/x'].note).toBe('keep me');
  });

  it('is replaced by a note that is sent, and taken away by an empty one or null', () => {
    put('.orbito/status.json', '{ "flow:a/x": { "status": "wip", "note": "old" } }');
    expect(saveStatus(root, { id: 'flow:a/x', status: 'review', note: ' new ' }).note).toBe('new');
    expect(saveStatus(root, { id: 'flow:a/x', status: 'wip', note: '' })).not.toHaveProperty('note');
    saveStatus(root, { id: 'flow:a/y', status: 'wip', note: 'x' });
    expect(saveStatus(root, { id: 'flow:a/y', stage: 'ui', note: null })).not.toHaveProperty('note');
  });
});

describe('moving a comment along on the board', () => {
  it('keeps the front matter keys and the role this Orbito does not know', () => {
    put(
      'comments/plant-list/c1.md',
      '---\nstatus: open\nauthor: Ola\nrole: qa\nthread: abc\ncreated: 2026-12-08T10:00:00Z\n---\nToo many filters.\n',
    );
    changeComments(root, { action: 'status', screen: 'plant-list', id: 'c1', status: 'doing' });
    const text = readFileSync(join(root, 'comments/plant-list/c1.md'), 'utf8');

    expect(text).toBe(
      '---\nstatus: doing\nauthor: Ola\nrole: qa\nthread: abc\ncreated: 2026-12-08T10:00:00Z\n---\nToo many filters.\n',
    );
    expect(existsSync(join(root, 'comments/plant-list/c1.md'))).toBe(true);
  });
});

describe("in a container whose compose.yaml does not mount the person's folder", () => {
  const unix = process.platform !== 'win32' && process.getuid?.() !== 0;

  afterEach(() => {
    delete process.env.ORBITO_CONTAINER;
    if (existsSync(join(root, '.orbito/local'))) chmodSync(join(root, '.orbito/local'), 0o755);
  });

  it.skipIf(!unix)('is a problem on the board, saying the name and settings cannot be saved and how to fix it', () => {
    put('.orbito/local/.gitignore', '*\n!.gitignore\n');
    chmodSync(join(root, '.orbito/local'), 0o555);
    expect(mountProblems(root)).toEqual([]);
    process.env.ORBITO_CONTAINER = '1';
    const [problem] = mountProblems(root);

    expect(problem).toMatchObject({ level: 'warning', file: '.orbito/local' });
    expect(problem?.message).toMatch(/cannot be saved.*does not mount \.orbito\/local.*admin service/);
  });

  it('is no problem once the folder is writable', () => {
    put('.orbito/local/.gitignore', '*\n!.gitignore\n');
    process.env.ORBITO_CONTAINER = '1';
    expect(mountProblems(root)).toEqual([]);
  });
});
