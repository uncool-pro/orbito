/**
 * Golden projects: a project made by a released version of Orbito, frozen in `e2e/fixtures/projects/<version>/`, must go
 * through today's update without a loss. Each one is made with the real `create` of that version (`--no-install`) and
 * copied here as it came out, without node_modules; its `package.json` links the packages the way a project placed in
 * that folder would. Add the next one when a minor version is released; never edit a fixture.
 */
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { analyzeProject } from '../src/analyze';
import { MANIFEST, updateProject } from '../src/update';

const FIXTURES = fileURLToPath(new URL('../../../e2e/fixtures/projects/', import.meta.url));
const read = (path: string) => readFileSync(path, 'utf8');
const json = (path: string) => JSON.parse(read(path));

let base: string;

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'orbito-golden-'));
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe.each(readdirSync(FIXTURES))('a project made by Orbito %s', (version) => {
  const copy = () => {
    const root = join(base, 'project');

    cpSync(join(FIXTURES, version), root, { recursive: true });

    return root;
  };
  const update = (root: string) => updateProject({ root, install: false, today: '2026-11-20' });

  it('goes through the update with no conflict, no copy saved and nothing waiting', () => {
    const root = copy();
    const r = update(root);

    expect(r.conflicts).toEqual([]);
    expect(r.backedUp).toEqual([]);
    expect(r.incoming).toEqual([]);
    expect(existsSync(join(root, '.orbito/backup'))).toBe(false);
    expect(existsSync(join(root, '.orbito/incoming'))).toBe(false);
  });

  it('records the satellites it has and the version that updated it', () => {
    const root = copy();
    const r = update(root);
    const { satellites } = json(join(root, MANIFEST));

    expect(r.satellites).toContain('orbit');
    expect(Object.keys(satellites)).toEqual(r.satellites);
    expect(json(join(root, '.orbito/project.json'))).toMatchObject({ schema: 1, format: 1 });
  });

  it('is left as it is by a second update', () => {
    const root = copy();

    update(root);
    const again = update(root);

    expect([again.added, again.updated, again.removed, again.conflicts, again.backedUp, again.incoming]).toEqual([
      [],
      [],
      [],
      [],
      [],
      [],
    ]);
  });

  it('has no error in the design-system check once updated', () => {
    const root = copy();

    update(root);
    const report = analyzeProject({ root });

    expect(report.counts.error).toBe(0);
  });
});
