import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { adminHidden, ensureMountedFiles, fillCompose, pinnedImage, retiredNamed } from '../src/install';
import { LOCAL_MANIFEST } from '../src/manifest';
import { pickRelease } from '../src/releases';
import { fingerprint, MANIFEST, updateProject } from '../src/update';

let base: string;
let tool: string;
let root: string;

const put = (path: string, text: string) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};
const read = (path: string) => readFileSync(path, 'utf8');
const run = () => updateProject({ root, tool, install: false, today: '2026-10-26' });
/** A satellite in a folder of satellites (Orbito's, or the project's own). */
const satellite = (dir: string, id: string, extra: Record<string, unknown> = {}) =>
  put(join(dir, 'satellites', id, 'satellite.json'), JSON.stringify({ id, title: id, ...extra }));
const UX = 'satellites/ux-design';

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'orbito-update-'));
  tool = join(base, 'orbito');
  root = join(base, 'project');
  put(join(tool, 'package.json'), '{ "version": "0.9.4" }');
  satellite(tool, 'orbit', { always: true });
  put(join(tool, 'satellites/orbit/models.json'), '{}');
  satellite(tool, 'ux-design');
  put(join(tool, UX, 'skills/wireframes/SKILL.md'), 'wireframes v1');
  put(join(tool, UX, 'agents/ux-designer.md'), 'ux v1');
  put(join(root, 'package.json'), '{ "scripts": { "update": "orbito update --pull" } }');
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe('which release an update from the code moves to', () => {
  const tags = ['v0.9.68', 'v0.9.69', 'v0.9.70-beta.1', 'v0.9.70-beta.2', 'v0.9.10', 'not-a-release'];

  it('takes the newest stable version by default, comparing numbers, not text', () => {
    expect(pickRelease(tags, {})).toBe('v0.9.69');
  });
  it('takes the newest beta when asked, and a stable version over its own betas', () => {
    expect(pickRelease(tags, { beta: true })).toBe('v0.9.70-beta.2');
    expect(pickRelease([...tags, 'v0.9.70'], { beta: true })).toBe('v0.9.70');
  });
  it('takes a version named exactly, also an older one, and says what exists when it is not released', () => {
    expect(pickRelease(tags, { version: '0.9.68' })).toBe('v0.9.68');
    expect(pickRelease(tags, { version: 'v0.9.70-beta.1' })).toBe('v0.9.70-beta.1');
    expect(() => pickRelease(tags, { version: '0.9.71' })).toThrow(/no released version 0\.9\.71; released: v0\.9\.68/);
  });
  it('says so when nothing has been released yet', () => {
    expect(() => pickRelease(['v0.9.70-beta.1'], {})).toThrow(/no stable version/);
  });
});

describe('orbito update', () => {
  const g = (cwd: string, ...args: string[]) =>
    execFileSync('git', ['-C', cwd, ...args], { stdio: 'pipe', encoding: 'utf8' });
  /** A repository with the released 0.9.4, a released 0.9.5 that finishes updates itself, and unreleased work. */
  const releases = () => {
    const remote = join(base, 'remote');

    put(join(remote, 'package.json'), '{ "version": "0.9.4" }');
    satellite(remote, 'orbit', { always: true });
    put(join(remote, 'satellites/orbit/models.json'), '{}');
    g(remote, 'init', '-q', '-b', 'main');
    g(remote, 'config', 'user.email', 'test@example.com');
    g(remote, 'config', 'user.name', 'Test');
    g(remote, 'add', '-A');
    g(remote, 'commit', '-q', '-m', 'first');
    g(remote, 'tag', 'v0.9.4');
    const clone = join(base, 'clone');

    g(base, 'clone', '-q', remote, clone);
    // the next version knows something the running code does not
    const next = (version: string, message: string) => {
      put(join(remote, 'package.json'), `{ "version": "${version}" }`);
      put(
        join(remote, 'packages/cli/src/bin.ts'),
        `process.stdout.write(JSON.stringify({ added: ['done by ${version}'], updated: [], removed: [], conflicts: [], backedUp: [] }));`,
      );
      g(remote, 'add', '-A');
      g(remote, 'commit', '-q', '-m', message);
    };

    next('0.9.5', 'second');
    g(remote, 'tag', 'v0.9.5');
    next('0.9.6-beta.1', 'third');
    g(remote, 'tag', 'v0.9.6-beta.1');
    next('0.9.6-beta.2', 'not released yet');

    return clone;
  };

  it('moves to the newest stable release, never the tip of main, and lets that version finish the update', () => {
    const clone = releases();
    const r = updateProject({ root, tool: clone, pull: true, install: false });

    expect(r.added).toEqual(['done by 0.9.5']);
    expect(r.tool.to).toContain('0.9.5');
    expect(r.tool.commits).toEqual(['second']);
    // real git and a new Node process: a slow Windows runner can take longer than vitest's default 5 s
  }, 30_000);

  it('moves to the newest beta with --beta, and back to a named version with --version', () => {
    const clone = releases();

    expect(updateProject({ root, tool: clone, pull: true, channel: { beta: true }, install: false }).added).toEqual([
      'done by 0.9.6-beta.1',
    ]);
    expect(
      updateProject({ root, tool: clone, pull: true, channel: { version: '0.9.5' }, install: false }).tool.to,
    ).toContain('0.9.5');
  }, 30_000);

  it('leaves an Orbito folder with changes of its own where it is', () => {
    const clone = releases();

    put(join(clone, 'package.json'), '{ "version": "0.9.4", "mine": true }');
    expect(() => updateProject({ root, tool: clone, pull: true, install: false })).toThrow(/changes of its own/);
    expect(read(join(clone, 'package.json'))).toContain('"mine": true');
  }, 30_000);

  it('installs Orbito items and lists them in the manifest', () => {
    const r = run();

    expect(r.added).toEqual(expect.arrayContaining(['skill wireframes', 'agent ux-designer']));
    expect(read(join(root, '.claude/skills/wireframes/SKILL.md'))).toBe('wireframes v1');
    expect(Object.keys(JSON.parse(read(join(root, MANIFEST))).items)).toEqual(
      expect.arrayContaining(['.claude/skills/wireframes', '.claude/agents/ux-designer.md']),
    );
  });

  it('removes an empty folder Docker left where a file belongs, outside a container too, as the board says', () => {
    mkdirSync(join(root, '.orbito/settings.json'), { recursive: true });
    mkdirSync(join(root, '.orbito/local/settings.json'), { recursive: true });
    put(join(root, '.orbito/status.json/keep.txt'), 'mine');

    const r = run();

    expect(existsSync(join(root, '.orbito/settings.json'))).toBe(false);
    expect(existsSync(join(root, '.orbito/local/settings.json'))).toBe(false);
    expect(read(join(root, '.orbito/status.json/keep.txt'))).toBe('mine');
    expect(r.updated).toContain(".orbito/settings.json: the empty folder in the file's place removed");
    expect(r.updated.join()).toMatch(/\.orbito\/local\/settings\.json: the empty folder/);
  });

  it('writes which Orbito left the project, and writes it again on every update', () => {
    run();
    expect(JSON.parse(read(join(root, '.orbito/project.json')))).toEqual({ schema: 1, orbito: '0.9.4', format: 1 });
    put(join(tool, 'package.json'), '{ "version": "0.9.5" }');
    run();
    expect(JSON.parse(read(join(root, '.orbito/project.json'))).orbito).toBe('0.9.5');
  });

  it('refuses a project format newer than it reads, before touching anything', () => {
    const project = '{ "schema": 1, "orbito": "9.0.0", "format": 7 }';

    put(join(root, '.orbito/project.json'), project);
    expect(() => run()).toThrow(/left by a newer Orbito \(9\.0\.0, project format 7.*--pull/);
    expect(read(join(root, '.orbito/project.json'))).toBe(project);
    expect(existsSync(join(root, '.claude'))).toBe(false);
    expect(existsSync(join(root, MANIFEST))).toBe(false);
  });

  it('warns when a newer Orbito last updated the project, and keeps the fields it does not know', () => {
    put(join(root, '.orbito/project.json'), '{ "schema": 1, "orbito": "0.9.5-beta.1", "format": 1, "stages": true }');

    expect(run().warnings.join()).toMatch(/last updated with Orbito 0\.9\.5-beta\.1, newer than this one \(0\.9\.4\)/);
    expect(JSON.parse(read(join(root, '.orbito/project.json')))).toEqual({
      schema: 1,
      orbito: '0.9.4',
      format: 1,
      stages: true,
    });
    expect(run().warnings.join()).not.toMatch(/newer than this one/);
  });

  it('keeps the fields of its lists it does not know, shared and personal', () => {
    put(join(root, '.orbito/satellites.json'), '{ "satellites": ["ux-design"] }');
    put(join(root, '.orbito/local/satellites.json'), '{ "satellites": ["dev"] }');
    satellite(tool, 'dev');
    put(join(tool, 'satellites/dev/skills/dev-handoff/SKILL.md'), 'handoff');
    run();
    for (const file of [MANIFEST, LOCAL_MANIFEST]) {
      const list = JSON.parse(read(join(root, file)));

      put(join(root, file), JSON.stringify({ ...list, owners: { a: 1 } }));
    }
    run();
    expect(JSON.parse(read(join(root, MANIFEST))).owners).toEqual({ a: 1 });
    expect(JSON.parse(read(join(root, LOCAL_MANIFEST))).owners).toEqual({ a: 1 });
  });

  it('updates an untouched Orbito skill without a backup', () => {
    run();
    put(join(tool, UX, 'skills/wireframes/SKILL.md'), 'wireframes v2');
    const r = run();

    expect(r.updated).toContain('skill wireframes');
    expect(r.backedUp).toEqual([]);
    expect(read(join(root, '.claude/skills/wireframes/SKILL.md'))).toBe('wireframes v2');
  });

  it('keeps an Orbito skill the person changed, and puts the newer version next to it to compare', () => {
    run();
    put(join(root, '.claude/skills/wireframes/SKILL.md'), 'wireframes v1 + my rule');
    put(join(tool, UX, 'skills/wireframes/SKILL.md'), 'wireframes v2');
    const r = run();

    expect(read(join(root, '.claude/skills/wireframes/SKILL.md'))).toBe('wireframes v1 + my rule');
    expect(r.incoming).toEqual(['skill wireframes']);
    expect(r.backedUp).toEqual([]);
    expect(read(join(root, '.orbito/incoming/.claude/skills/wireframes/SKILL.md'))).toBe('wireframes v2');
    // nothing new from Orbito: nothing waits again, and the person's copy still stays
    expect(run().incoming).toEqual([]);
    expect(read(join(root, '.claude/skills/wireframes/SKILL.md'))).toBe('wireframes v1 + my rule');
  });

  it('clears what waited once the person takes the new version', () => {
    run();
    put(join(root, '.claude/skills/wireframes/SKILL.md'), 'mine');
    put(join(tool, UX, 'skills/wireframes/SKILL.md'), 'wireframes v2');
    run();
    put(join(root, '.claude/skills/wireframes/SKILL.md'), 'wireframes v2');
    const r = run();

    expect(r.incoming).toEqual([]);
    expect(existsSync(join(root, '.orbito/incoming/.claude/skills/wireframes'))).toBe(false);
  });

  it("never touches a skill's LOCAL.md, and updates the skill around it", () => {
    run();
    put(join(root, '.claude/skills/wireframes/LOCAL.md'), 'our copy is in Polish');
    put(join(tool, UX, 'skills/wireframes/SKILL.md'), 'wireframes v2');
    const r = run();

    expect(r.updated).toContain('skill wireframes');
    expect(r.incoming).toEqual([]);
    expect(read(join(root, '.claude/skills/wireframes/SKILL.md'))).toBe('wireframes v2');
    expect(read(join(root, '.claude/skills/wireframes/LOCAL.md'))).toBe('our copy is in Polish');
  });

  it("takes a checkout with Windows line endings for Orbito's own items, and keeps updating them", () => {
    // Git for Windows (core.autocrlf) writes text files with CRLF; Orbito's folder has LF
    put(join(tool, UX, 'skills/wireframes/SKILL.md'), 'wireframes v1\nline two\n');
    run();
    put(join(root, '.claude/skills/wireframes/SKILL.md'), 'wireframes v1\r\nline two\r\n');
    put(join(tool, UX, 'skills/wireframes/SKILL.md'), 'wireframes v2\nline two\n');
    const r = run();

    expect(r.incoming).toEqual([]);
    expect(r.updated).toContain('skill wireframes');
    expect(read(join(root, '.claude/skills/wireframes/SKILL.md'))).toBe('wireframes v2\nline two\n');
    expect(existsSync(join(root, '.orbito/incoming'))).toBe(false);
  });

  it('counts a file with a zero byte as binary: its line endings are its content', () => {
    put(join(base, 'a.bin'), '\0x\r\n');
    put(join(base, 'b.bin'), '\0x\n');
    expect(fingerprint(join(base, 'a.bin'))).not.toBe(fingerprint(join(base, 'b.bin')));
  });

  it("saves a skill's LOCAL.md before the skill goes with its satellite", () => {
    run();
    put(join(root, '.claude/skills/wireframes/LOCAL.md'), 'our copy is in Polish');
    put(join(root, '.orbito/satellites.json'), '{ "satellites": [] }');
    const r = run();

    expect(r.removed).toContain('skill wireframes');
    expect(r.backedUp).toEqual(['.orbito/backup/2026-10-26/.claude/skills/wireframes']);
    expect(read(join(root, '.orbito/backup/2026-10-26/.claude/skills/wireframes/LOCAL.md'))).toBe(
      'our copy is in Polish',
    );
  });

  it("installs a team's item that has a name Orbito retired, and keeps it on the next update", () => {
    satellite(root, 'team-content');
    put(join(root, 'satellites/team-content/agents/copywriter.md'), 'ours');
    put(join(root, 'satellites/team-content/skills/landing-page/SKILL.md'), 'ours');
    put(join(root, '.orbito/satellites.json'), '{ "satellites": ["team-content"] }');
    run();
    const r = run();

    expect(r.removed).toEqual([]);
    expect(read(join(root, '.claude/agents/copywriter.md'))).toBe('ours');
    expect(read(join(root, '.claude/skills/landing-page/SKILL.md'))).toBe('ours');
  });

  it('installs only the satellites the project chose, and removes those switched off', () => {
    run();
    put(join(root, '.orbito/satellites.json'), '{ "satellites": [] }');
    const r = run();

    expect(r.satellites).toEqual(['orbit']);
    expect(r.removed).toEqual(expect.arrayContaining(['skill wireframes', 'agent ux-designer']));
    expect(existsSync(join(root, '.claude/skills/wireframes'))).toBe(false);
    put(join(root, '.orbito/satellites.json'), '{ "satellites": ["ux-design"] }');
    expect(run().added).toEqual(expect.arrayContaining(['skill wireframes']));
  });

  it('says so when the process the project follows comes with a satellite that is off', () => {
    satellite(root, 'team-fast');
    put(join(root, 'satellites/team-fast/skills/process-fast/SKILL.md'), 'ours');
    put(join(root, '.orbito/process.md'), '# Process\n\n## Process progress\n\nProcess: process-fast\n- 1: done\n');
    put(join(root, '.orbito/satellites.json'), '{ "satellites": [] }');
    const r = run();

    expect(r.warnings.join('\n')).toMatch(/follows process-fast .*satellite is off.*"team-fast"/);
    put(join(root, '.orbito/satellites.json'), '{ "satellites": ["team-fast"] }');
    expect(run().warnings.join('\n')).not.toMatch(/process-fast/);
  });

  it("installs the project's own satellite like Orbito's and records which satellite brought what", () => {
    satellite(root, 'team-banking');
    put(join(root, 'satellites/team-banking/skills/kyc-flows/SKILL.md'), 'ours');
    const r = run();

    expect(r.satellites).toEqual(['orbit', 'ux-design', 'team-banking']);
    expect(read(join(root, '.claude/skills/kyc-flows/SKILL.md'))).toBe('ours');
    const { satellites } = JSON.parse(read(join(root, MANIFEST)));

    expect(satellites['team-banking']).toMatchObject({ source: 'local', skills: ['kyc-flows'], agents: [] });
    expect(satellites['ux-design']).toMatchObject({ skills: ['wireframes'], agents: ['ux-designer'] });
  });

  describe("the team's own version of Orbito's satellite", () => {
    const ours = () => {
      satellite(root, 'team-ux', { schema: 2, replaces: ['ux-design'] });
      put(join(root, 'satellites/team-ux/skills/wireframes/SKILL.md'), 'our wireframes');
    };

    it("installs the team's version in place of Orbito's, under the same skill names, and leaves Orbito's out", () => {
      ours();
      const r = run();

      expect(r.satellites).toEqual(['orbit', 'team-ux']);
      expect(read(join(root, '.claude/skills/wireframes/SKILL.md'))).toBe('our wireframes');
      expect(existsSync(join(root, '.claude/agents/ux-designer.md'))).toBe(false);
      expect(r.replaced).toEqual([{ id: 'ux-design', by: 'team-ux', path: join(tool, UX), changed: false }]);
    });

    it("takes over from Orbito's version that was installed before, without a copy of an untouched skill", () => {
      run();
      ours();
      const r = run();

      expect(read(join(root, '.claude/skills/wireframes/SKILL.md'))).toBe('our wireframes');
      expect(r.removed).toEqual(expect.arrayContaining(['agent ux-designer']));
      expect(existsSync(join(root, '.orbito/backup'))).toBe(false);
    });

    it("says when Orbito's original has changed since the last update, once", () => {
      ours();
      run();
      expect(run().replaced[0]?.changed).toBe(false);
      put(join(tool, UX, 'skills/wireframes/SKILL.md'), 'wireframes v2');
      expect(run().replaced[0]?.changed).toBe(true);
      expect(run().replaced[0]?.changed).toBe(false);
      // the team's version is never touched by Orbito's update
      expect(read(join(root, '.claude/skills/wireframes/SKILL.md'))).toBe('our wireframes');
    });
  });

  describe('personal launch and local scope', () => {
    const exclude = () => join(root, '.git/info/exclude');
    const launch = (value: unknown) => put(join(root, '.orbito/local/satellites.json'), JSON.stringify(value));
    const MINE = '# mine\n*.swp\n';
    const block = (...paths: string[]) => `${MINE}# orbito: local satellites\n${paths.join('\n')}\n# /orbito\n`;
    const manifest = () => JSON.parse(read(join(root, MANIFEST))).satellites;
    /** What is on only for this person: never in the shared list. */
    const mine = () => JSON.parse(read(join(root, LOCAL_MANIFEST))).satellites;

    beforeEach(() => {
      satellite(tool, 'dev', { features: ['dev-mode'] });
      put(join(tool, 'satellites/dev/skills/dev-handoff/SKILL.md'), 'handoff');
      put(join(root, '.orbito/satellites.json'), '{ "satellites": ["ux-design"] }');
      mkdirSync(join(root, '.git/info'), { recursive: true });
      put(join(root, '.git/HEAD'), 'ref: refs/heads/main\n');
      put(exclude(), MINE);
    });

    it('never follows a .git file to a folder that is not a repository', () => {
      rmSync(join(root, '.git'), { recursive: true });
      put(join(root, '.git'), 'gitdir: ../elsewhere\n');
      launch({ satellites: ['dev'] });
      run();

      expect(existsSync(join(root, '../elsewhere/info/exclude'))).toBe(false);
    });

    it('installs a satellite chosen only by the person, records it as local and keeps it out of git status', () => {
      launch({ satellites: ['dev'] });
      const r = run();

      expect(r.personal).toEqual(['dev']);
      expect(read(join(root, '.claude/skills/dev-handoff/SKILL.md'))).toBe('handoff');
      expect(mine().dev).toMatchObject({ scope: 'local' });
      expect(manifest().dev).toBeUndefined();
      expect(manifest()['ux-design']).toMatchObject({ scope: 'team' });
      expect(read(exclude())).toBe(block('/.claude/skills/dev-handoff/'));
      expect(existsSync(join(root, '.gitignore'))).toBe(false);
    });

    it('rewrites the block on every update and removes it when nothing is local any more', () => {
      launch({ satellites: ['dev'] });
      run();
      run();
      expect(read(exclude()).match(/# orbito: local satellites/g)).toHaveLength(1);
      launch({ satellites: [] });
      const r = run();

      expect(r.removed).toContain('skill dev-handoff');
      expect(read(exclude())).toBe(MINE);
    });

    it('does not list what the team chose, and does nothing outside a git repository', () => {
      launch({ satellites: ['ux-design'] });
      expect(run().personal).toEqual([]);
      expect(read(exclude())).toBe(MINE);
      rmSync(join(root, '.git'), { recursive: true });
      launch({ satellites: ['dev'] });
      expect(run().personal).toEqual(['dev']);
      expect(existsSync(join(root, '.git'))).toBe(false);
    });

    it('turns off for the person what the team chose without deleting its files, never the orbit, and only warns about a broken file', () => {
      run();
      launch({ off: ['ux-design', 'orbit'] });
      const r = run();

      expect(r.satellites).toEqual(['orbit']);
      expect(r.removed).toEqual([]);
      expect(read(join(root, '.claude/skills/wireframes/SKILL.md'))).toBe('wireframes v1');
      expect(manifest()['ux-design']).toMatchObject({ scope: 'team' });
      expect(read(exclude())).toBe(MINE);
      expect(r.warnings.join()).toMatch(/orbit, which is always on/);
      put(join(root, '.orbito/local/satellites.json'), '{ nope');
      expect(run().warnings.join()).toMatch(/must look like/);
    });

    it("ignores the features of a team's own satellite with a warning", () => {
      satellite(root, 'team-dev', { features: ['dev-mode'] });
      put(join(root, '.orbito/satellites.json'), '{ "satellites": ["team-dev"] }');

      expect(run().warnings.join()).toMatch(/team-dev.*"features" is ignored/);
    });

    it('keeps a team satellite marked local out of git, its folder and its installed skills, and moves it back when the field goes', () => {
      satellite(root, 'my-notes', { schema: 2, scope: 'local' });
      put(join(root, 'satellites/my-notes/skills/notes/SKILL.md'), 'mine');
      const r = run();

      expect(r.satellites).toContain('my-notes');
      expect(mine()['my-notes']).toMatchObject({ scope: 'local', source: 'local' });
      expect(read(exclude())).toBe(block('/satellites/my-notes/', '/.claude/skills/notes/'));
      satellite(root, 'my-notes', { schema: 2 });
      put(join(root, '.orbito/satellites.json'), '{ "satellites": ["ux-design", "my-notes"] }');
      run();
      expect(read(exclude())).toBe(MINE);
    });

    it('leaves the shared list as the team has it, whatever this person launched', () => {
      run();
      const team = read(join(root, MANIFEST));

      launch({ satellites: ['dev'] });
      run();
      expect(read(join(root, MANIFEST))).toBe(team);
      expect(Object.keys(JSON.parse(read(join(root, LOCAL_MANIFEST))).items)).toEqual(['.claude/skills/dev-handoff']);
      launch({ satellites: [] });
      run();
      expect(read(join(root, MANIFEST))).toBe(team);
      expect(existsSync(join(root, LOCAL_MANIFEST))).toBe(false);
    });

    it("keeps updating a launched satellite after a colleague's shared list comes in", () => {
      run();
      const team = read(join(root, MANIFEST));

      launch({ satellites: ['dev'] });
      run();
      put(join(root, MANIFEST), team);
      put(join(tool, 'satellites/dev/skills/dev-handoff/SKILL.md'), 'handoff v2');
      const r = run();

      expect(r.conflicts).toEqual([]);
      expect(r.updated).toContain('skill dev-handoff');
      expect(read(join(root, '.claude/skills/dev-handoff/SKILL.md'))).toBe('handoff v2');
      expect(read(exclude())).toBe(block('/.claude/skills/dev-handoff/'));
    });

    it("installs an extension next to its parent's skills, on while the parent is, and refuses a name the parent has", () => {
      satellite(root, 'ux-team', { extends: 'ux-design' });
      put(join(root, 'satellites/ux-team/skills/our-ia/SKILL.md'), 'ours');
      const r = run();

      expect(r.satellites).toEqual(['orbit', 'ux-design', 'ux-team']);
      expect(read(join(root, '.claude/skills/our-ia/SKILL.md'))).toBe('ours');
      expect(manifest()['ux-team']).toMatchObject({ extends: 'ux-design', scope: 'team' });
      put(join(root, '.orbito/satellites.json'), '{ "satellites": [] }');
      expect(run().satellites).toEqual(['orbit']);
      put(join(root, '.orbito/satellites.json'), '{ "satellites": ["ux-design"] }');
      put(join(root, 'satellites/ux-team/skills/wireframes/SKILL.md'), 'same name as the parent');
      expect(() => run()).toThrow(/wireframes is in two satellites/);
    });
  });

  it('stops before touching anything when the satellites do not add up', () => {
    satellite(root, 'team-banking');
    put(join(root, 'satellites/team-banking/skills/wireframes/SKILL.md'), 'ours, same name');
    expect(() => run()).toThrow(/wireframes is in two satellites, ux-design and team-banking/);
    put(join(root, '.orbito/satellites.json'), '{ "satellites": ["ux-desing"] }');
    expect(() => run()).toThrow(/no satellite with that id/);
    expect(existsSync(join(root, '.claude'))).toBe(false);
  });

  it('copies what the model tiers are in other agent tools, and keeps a table the team corrected', () => {
    put(
      join(tool, 'satellites/orbit/model-tools.json'),
      '{ "tools": { "codex": { "name": "Codex", "models": { "opus": "a" }, "effort": true, "how": "-" } } }',
    );
    expect(run().added).toContain('model tools');
    expect(read(join(root, '.orbito/model-tools.json'))).toContain('"opus": "a"');
    put(
      join(root, '.orbito/model-tools.json'),
      '{ "tools": { "codex": { "name": "Codex", "models": { "opus": "ours" }, "effort": true, "how": "-" } } }',
    );
    put(
      join(tool, 'satellites/orbit/model-tools.json'),
      '{ "tools": { "codex": { "name": "Codex", "models": { "opus": "b" }, "effort": true, "how": "-" } } }',
    );
    const r = run();

    expect(read(join(root, '.orbito/model-tools.json'))).toContain('"opus": "ours"');
    expect(r.incoming).toContain('model tools');
  });

  it("swaps the hi-fi screens' skill for its new name, hifi-screens, and saves a team's rules for the old one", () => {
    satellite(tool, 'ui-design');
    put(join(tool, 'satellites/ui-design/skills/ui-design/SKILL.md'), 'hi-fi v1');
    run();
    put(join(root, '.claude/skills/ui-design/LOCAL.md'), 'our hi-fi rules');
    rmSync(join(tool, 'satellites/ui-design/skills/ui-design'), { recursive: true, force: true });
    put(join(tool, 'satellites/ui-design/skills/hifi-screens/SKILL.md'), 'hi-fi v1');
    const r = run();

    expect(r.added).toEqual(['skill hifi-screens']);
    expect(r.removed).toEqual(['skill ui-design']);
    expect(existsSync(join(root, '.claude/skills/ui-design'))).toBe(false);
    expect(read(join(root, '.claude/skills/hifi-screens/SKILL.md'))).toBe('hi-fi v1');
    expect(read(join(root, '.orbito/backup/2026-10-26/.claude/skills/ui-design/LOCAL.md'))).toBe('our hi-fi rules');
  });

  describe('the requirements satellite, which Orbito retired (its skills moved into UX Design)', () => {
    const REQ = 'satellites/requirements';
    const manifest = () => JSON.parse(read(join(root, MANIFEST))).satellites;
    /** The folder as an Orbito from before the move shipped it. */
    const before = () => {
      satellite(tool, 'product-design', { always: true, members: ['requirements', 'ux-design'] });
      satellite(tool, 'requirements', { always: true });
      put(join(tool, REQ, 'skills/user-stories/SKILL.md'), 'stories v1');
      put(join(tool, REQ, 'skills/requirements-sync/SKILL.md'), 'sync v1');
      put(join(tool, REQ, 'agents/business-analyst.md'), 'analyst v1');
    };
    /** And as the new one ships it: the stories skill in UX Design, the sync skill gone, a tracker one in its place. */
    const moved = (stories = 'stories v1') => {
      rmSync(join(tool, REQ), { recursive: true, force: true });
      satellite(tool, 'product-design', { always: true, members: ['ux-design'] });
      put(join(tool, UX, 'skills/user-stories/SKILL.md'), stories);
      put(join(tool, UX, 'skills/tracker-notes/SKILL.md'), 'notes v1');
    };

    it('moves the skills to their new place and retires the old satellite, with no copy and no duplicate', () => {
      before();
      run();
      expect(Object.keys(manifest())).toContain('requirements');
      moved();
      const r = run();

      expect(r.removed).toEqual(expect.arrayContaining(['skill requirements-sync', 'agent business-analyst']));
      expect(r.added).toEqual(['skill tracker-notes']);
      expect([r.updated, r.conflicts, r.backedUp, r.incoming]).toEqual([[], [], [], []]);
      expect(r.satellites).toEqual(['orbit', 'product-design', 'ux-design']);
      expect(Object.keys(manifest())).toEqual(['orbit', 'product-design', 'ux-design']);
      expect(manifest()['ux-design'].skills).toEqual(expect.arrayContaining(['user-stories', 'tracker-notes']));
      expect(read(join(root, '.claude/skills/user-stories/SKILL.md'))).toBe('stories v1');
      expect(existsSync(join(root, '.claude/skills/requirements-sync'))).toBe(false);
      expect(existsSync(join(root, '.claude/agents/business-analyst.md'))).toBe(false);
      expect(existsSync(join(root, '.orbito/backup'))).toBe(false);
      // and the next update has nothing left to do
      const again = run();

      expect([again.added, again.updated, again.removed, again.backedUp, again.incoming]).toEqual([[], [], [], [], []]);
    });

    it("keeps a skill the person changed, and the team's rules for a skill that goes", () => {
      before();
      run();
      put(join(root, '.claude/skills/user-stories/SKILL.md'), 'stories, our way');
      put(join(root, '.claude/skills/requirements-sync/LOCAL.md'), 'our tracker rules');
      moved('stories v2');
      const r = run();

      // theirs stays where it is, Orbito's new version waits next to it
      expect(read(join(root, '.claude/skills/user-stories/SKILL.md'))).toBe('stories, our way');
      expect(read(join(root, '.orbito/incoming/.claude/skills/user-stories/SKILL.md'))).toBe('stories v2');
      expect(r.incoming).toEqual(['skill user-stories']);
      // the retired skill goes, its LOCAL.md is saved first
      expect(r.removed).toEqual(expect.arrayContaining(['skill requirements-sync']));
      expect(read(join(root, '.orbito/backup/2026-10-26/.claude/skills/requirements-sync/LOCAL.md'))).toBe(
        'our tracker rules',
      );
      expect(existsSync(join(root, '.claude/skills/requirements-sync'))).toBe(false);
    });

    it('is not stopped by a team list that still names it', () => {
      moved();
      put(join(root, '.orbito/satellites.json'), '{ "satellites": ["requirements", "ux-design"] }');
      const r = run();

      expect(r.satellites).toEqual(['orbit', 'product-design', 'ux-design']);
      expect(r.warnings.join()).toMatch(/satellites.json names requirements, but requirements is not one of Orbito/);
    });

    it('installs a team satellite that extended it as an extension of UX Design, with a warning', () => {
      moved();
      satellite(root, 'team-ba', { extends: 'requirements' });
      put(join(root, 'satellites/team-ba/skills/our-export/SKILL.md'), 'ours');
      const r = run();

      expect(r.satellites).toEqual(['orbit', 'product-design', 'ux-design', 'team-ba']);
      expect(read(join(root, '.claude/skills/our-export/SKILL.md'))).toBe('ours');
      expect(manifest()['team-ba']).toMatchObject({ extends: 'ux-design', skills: ['our-export'] });
      expect(r.warnings.join()).toMatch(/team-ba extends requirements.*it extends ux-design now/);
    });

    it("installs a team satellite that replaced it as an ordinary one, and names the clash when it kept a skill's name", () => {
      moved();
      satellite(root, 'team-ba', { schema: 2, replaces: ['requirements'] });
      put(join(root, 'satellites/team-ba/skills/our-export/SKILL.md'), 'ours');
      const r = run();

      expect(r.satellites).toContain('team-ba');
      expect(r.replaced).toEqual([]);
      expect(r.warnings.join()).toMatch(/nothing is replaced and it stays an ordinary satellite/);
      // a skill of theirs with the name of one that moved stops the update before anything is touched, and says what to do
      put(join(root, 'satellites/team-ba/skills/user-stories/SKILL.md'), 'ours, same name');
      expect(() => run()).toThrow(/user-stories is in two satellites, ux-design and team-ba.*another name/);
    });
  });

  it("never overwrites the person's own skill that has a name Orbito starts using", () => {
    run();
    put(join(root, '.claude/skills/brand-rules/SKILL.md'), 'mine');
    put(join(tool, UX, 'skills/brand-rules/SKILL.md'), "Orbito's");
    const r = run();

    expect(r.conflicts).toEqual(['skill brand-rules']);
    expect(read(join(root, '.claude/skills/brand-rules/SKILL.md'))).toBe('mine');
  });

  it("leaves the person's own skills alone and removes a retired skill only if Orbito installed it", () => {
    run();
    // an older Orbito installed ux-design (it is in the manifest), the person added two skills of their own
    const old = join(root, '.claude/skills/ux-design');

    put(join(old, 'SKILL.md'), 'old');
    const manifest = JSON.parse(read(join(root, MANIFEST)));

    manifest.items['.claude/skills/ux-design'] = fingerprint(old);
    put(join(root, MANIFEST), JSON.stringify(manifest));
    put(join(root, '.claude/skills/my-checklist/SKILL.md'), 'mine');
    put(join(root, '.claude/skills/sales-copy/SKILL.md'), 'mine too, same name as a retired one');
    const r = run();

    expect(r.removed).toEqual(['skill ux-design']);
    expect(existsSync(join(root, '.claude/skills/my-checklist'))).toBe(true);
    expect(existsSync(join(root, '.claude/skills/sales-copy'))).toBe(true);
  });

  it('saves a copy of a skill with a retired name in a project without a manifest', () => {
    put(join(root, '.claude/skills/landing-page/SKILL.md'), 'mine');
    const r = run();

    expect(r.backedUp).toEqual(['.orbito/backup/2026-10-26/.claude/skills/landing-page']);
    expect(read(join(root, '.orbito/backup/2026-10-26/.claude/skills/landing-page/SKILL.md'))).toBe('mine');
  });

  it('hides from the admin container only what this project has: git history, raw/ and .env files', () => {
    expect(adminHidden(root)).toEqual({ folders: [], files: [] });
    mkdirSync(join(root, '.git'));
    mkdirSync(join(root, 'raw'));
    put(join(root, '.env'), 'KEY=secret');
    put(join(root, '.env.local'), '');
    put(join(root, '.envrc'), 'not a key file');
    expect(adminHidden(root)).toEqual({
      folders: ['/project/.git', '/project/raw'],
      files: ['/project/.env', '/project/.env.local'],
    });
  });

  it('pins the image by digest when the update is given one, and keeps the pin for the same version', () => {
    const digest = `sha256:${'a'.repeat(64)}`;

    expect(pinnedImage('0.9.70', `ghcr.io/uncool-pro/orbito@${digest}`, '')).toBe(`0.9.70@${digest}`);
    expect(pinnedImage('0.9.70', '', `image: ghcr.io/uncool-pro/orbito:0.9.70@${digest}`)).toBe(`0.9.70@${digest}`);
    // another version, or something that is not a digest: the version alone, never a wrong pin
    expect(pinnedImage('0.9.71', '', `orbito:0.9.70@${digest}`)).toBe('0.9.71');
    expect(pinnedImage('0.9.70', 'sha256:not-a-digest', '')).toBe('0.9.70');
  });

  it('writes the hidden paths into the admin service of compose.yaml, and nothing when there are none', () => {
    const template =
      'image: orbito:{{version}}\n    tmpfs:\n      - /tmp\n      # {{admin-hidden-folders}}\n    volumes:\n      - .:/project\n      # {{admin-hidden-files}}\n';

    expect(fillCompose(template, '0.9.70', { folders: ['/project/raw'], files: ['/project/.env'] })).toBe(
      'image: orbito:0.9.70\n    tmpfs:\n      - /tmp\n      - /project/raw\n    volumes:\n      - .:/project\n      - /dev/null:/project/.env:ro\n',
    );
    expect(fillCompose(template, '0.9.70', { folders: [], files: [] })).not.toContain('{{');
  });

  it("keeps what is in .orbito/local/ out of git, and the folder's own .gitignore in it, once", () => {
    put(join(root, '.gitignore'), 'node_modules\n');
    const first = run();

    run();
    const lines = read(join(root, '.gitignore')).split(/\r?\n/);

    expect(lines.filter((l) => l === '.orbito/local/*')).toHaveLength(1);
    expect(lines.filter((l) => l === '!.orbito/local/.gitignore')).toHaveLength(1);
    // never the folder itself: that would hide its .gitignore from git
    expect(lines).not.toContain('.orbito/local/');
    expect(lines.filter((l) => l === 'feedback.md')).toHaveLength(1);
    expect(read(join(root, '.orbito/local/.gitignore'))).toMatch(/^\*$/m);
    expect(read(join(root, '.orbito/local/.gitignore'))).toMatch(/^!\.gitignore$/m);
    expect(first.added).toContain('.orbito/local/.gitignore (commit it: the folder is then in every clone)');
    // the old model-mode file is not named in a new list
    expect(lines).not.toContain('.orbito/settings.local.json');
    expect(lines).toContain('node_modules');
  });

  it('takes out the line for the old model-mode file only where *.local.* still covers it (a teammate may not have updated)', () => {
    const now = '.orbito/local/*\n!.orbito/local/.gitignore\nfeedback.md\n';

    put(join(root, '.gitignore'), `node_modules\n.orbito/settings.local.json\n${now}`);
    run();
    expect(read(join(root, '.gitignore'))).toBe(`node_modules\n.orbito/settings.local.json\n${now}`);

    put(join(root, '.gitignore'), `*.local.*\n.orbito/settings.local.json\n${now}`.replaceAll('\n', '\r\n'));
    expect(run().updated).toContain('.gitignore: .orbito/settings.local.json taken out (*.local.* covers it)');
    expect(read(join(root, '.gitignore'))).toBe(`*.local.*\n${now}`.replaceAll('\n', '\r\n'));
  });

  it('writes its heading once, also under the heading an earlier update wrote with the lines of its time', () => {
    const heading = "# personal: each person's own Orbito settings and feedback notes";

    put(join(root, '.gitignore'), `node_modules\n\n${heading}\n.orbito/settings.local.json\nfeedback.md\n`);
    run();
    const lines = read(join(root, '.gitignore')).split('\n');

    expect(lines.filter((l) => l === heading)).toHaveLength(1);
    expect(lines).toEqual(expect.arrayContaining(['.orbito/local/*', '!.orbito/local/.gitignore']));
  });

  it('adds its lines in the line endings of the file (CRLF stays CRLF, LF stays LF)', () => {
    const block =
      "\n# personal: each person's own Orbito settings and feedback notes\n.orbito/local/*\n!.orbito/local/.gitignore\nfeedback.md\n";

    put(join(root, '.gitignore'), 'node_modules\r\ndist\r\n');
    run();
    expect(read(join(root, '.gitignore'))).toBe(`node_modules\ndist\n${block}`.replaceAll('\n', '\r\n'));
    put(join(root, '.gitignore'), 'node_modules\ndist');
    run();
    expect(read(join(root, '.gitignore'))).toBe(`node_modules\ndist\n${block}`);
  });

  it('turns the line for the whole personal folder into lines for what is in it, where it was', () => {
    put(join(root, '.gitignore'), 'node_modules\r\n# mine\r\n.orbito/local/\r\nfeedback.md\r\n');
    expect(run().updated).toContain(
      ".gitignore: .orbito/local/ is now .orbito/local/* and !.orbito/local/.gitignore (the folder's own .gitignore is committed)",
    );
    expect(read(join(root, '.gitignore'))).toBe(
      'node_modules\r\n# mine\r\n.orbito/local/*\r\n!.orbito/local/.gitignore\r\nfeedback.md\r\n',
    );
  });

  it("leaves the folder's own .gitignore as the person changed it", () => {
    put(join(root, '.orbito/local/.gitignore'), '*\n!.gitignore\n!notes.md\n');
    run();
    expect(read(join(root, '.orbito/local/.gitignore'))).toBe('*\n!.gitignore\n!notes.md\n');
  });

  it("moves a person's files from before 0.9.80 into .orbito/local/, says so, and keeps the satellites they launched", () => {
    satellite(tool, 'dev');
    put(join(tool, 'satellites/dev/skills/dev-handoff/SKILL.md'), 'handoff');
    put(join(root, '.orbito/satellites.json'), '{ "satellites": [] }');
    put(join(root, '.orbito/satellites.local.json'), '{ "satellites": ["dev"] }');
    put(join(root, '.orbito/settings.local.json'), '{ "models": "high" }');

    const r = run();

    expect(r.updated).toEqual(
      expect.arrayContaining([
        '.orbito/settings.local.json moved to .orbito/local/models.json',
        '.orbito/satellites.local.json moved to .orbito/local/satellites.json',
      ]),
    );
    expect(r.personal).toEqual(['dev']);
    expect(existsSync(join(root, '.claude/skills/dev-handoff'))).toBe(true);
    expect(read(join(root, '.orbito/local/models.json'))).toBe('{ "models": "high" }');
    expect(read(join(root, '.orbito/local/satellites.json'))).toBe('{ "satellites": ["dev"] }');
    expect(existsSync(join(root, '.orbito/settings.local.json'))).toBe(false);
    expect(existsSync(join(root, '.orbito/satellites.local.json'))).toBe(false);
  });

  it("reminds that the project's CLAUDE.md still names a retired skill or agent, and never changes it", () => {
    const text =
      'Roles: `business-analyst` writes stories; sync with /requirements-sync. Read the requirements first.\n';

    put(join(root, 'CLAUDE.md'), text);
    const r = run();

    expect(read(join(root, 'CLAUDE.md'))).toBe(text);
    expect(r.warnings.join('\n')).toMatch(/CLAUDE\.md still names requirements-sync, business-analyst.*part 7/);
    // a plain word is a name only in backticks, after / or @
    expect(retiredNamed('read the requirements', ['requirements'])).toEqual([]);
    expect(retiredNamed('the `requirements` skill', ['requirements'])).toEqual(['requirements']);
    expect(retiredNamed('ux-design-system', ['ux-design'])).toEqual([]);
  });

  it('adds compose.yaml only to a project that runs in a container', () => {
    put(join(tool, 'templates/base/compose.yaml'), 'image: orbito:{{version}}');
    run();
    expect(existsSync(join(root, 'compose.yaml'))).toBe(false);

    put(join(root, '.orbito/runtime'), 'docker\n');
    run();
    expect(read(join(root, 'compose.yaml'))).toBe('image: orbito:0.9.4');
  });

  it.each([
    ['changed by hand (a new tag typed in)', true],
    ['written before Orbito listed it', false],
  ])('replaces a compose.yaml %s, saving the old one first', (_, listed) => {
    put(join(tool, 'templates/base/compose.yaml'), 'image: orbito:{{version}}\nmounts: local');
    put(join(root, '.orbito/runtime'), 'docker\n');
    run();
    if (!listed) {
      const list = join(root, '.orbito/managed.json');
      const manifest = JSON.parse(read(list));

      delete manifest.items['compose.yaml'];
      writeFileSync(list, JSON.stringify(manifest));
    }
    put(join(root, 'compose.yaml'), 'image: orbito:0.9.80-beta.2\n');
    const r = run();

    // the new one, with what this version mounts, never the old one with the new waiting in incoming/
    expect(read(join(root, 'compose.yaml'))).toBe('image: orbito:0.9.4\nmounts: local');
    expect(existsSync(join(root, '.orbito/incoming/compose.yaml'))).toBe(false);
    expect(read(join(root, '.orbito/backup/2026-10-26/compose.yaml'))).toBe('image: orbito:0.9.80-beta.2\n');
    expect(r.conflicts).not.toContain('compose.yaml');
    expect(r.warnings.join('\n')).toMatch(/compose\.yaml was not Orbito's.*backup.*replaced/);
  });

  describe("Orbito's own compose.yaml", () => {
    const template = read(fileURLToPath(new URL('../../../templates/base/compose.yaml', import.meta.url))).replaceAll(
      '\r\n',
      '\n',
    );
    const renderer = template.slice(template.indexOf('  renderer:'), template.indexOf('  gate:'));

    beforeEach(() => {
      put(join(tool, 'templates/base/compose.yaml'), template);
      put(join(root, '.orbito/runtime'), 'docker\n');
    });

    it("shows the team's satellites read-only and lets the board write this person's own files, in one folder", () => {
      expect(renderer).toContain('- ./satellites:/project/satellites:ro');
      expect(renderer).toContain('- ./.orbito/status.json:/project/.orbito/status.json\n');
      // a person's files: one folder, mounted writable; Docker makes a missing folder a folder, so a fresh clone works
      expect(renderer).toContain('- ./.orbito/local:/project/.orbito/local\n');
      // no personal file is mounted on its own any more, and the rest of .orbito stays read-only
      expect(renderer).not.toMatch(/\.local\.json:/);
      expect(renderer).not.toMatch(/\.orbito\/local\/[a-z]/);
      expect(renderer).toContain('- ./.orbito:/project/.orbito:ro\n');
      run();
      expect(existsSync(join(root, 'satellites'))).toBe(true);
      expect(readdirSync(join(root, '.orbito/local'))).toEqual(['.gitignore']);
      expect(existsSync(join(root, '.orbito/satellites.local.json'))).toBe(false);
      expect(existsSync(join(root, '.orbito/settings.local.json'))).toBe(false);
      // a choice already made is left alone
      put(join(root, '.orbito/local/satellites.json'), '{ "satellites": ["dev"] }');
      run();
      expect(read(join(root, '.orbito/local/satellites.json'))).toBe('{ "satellites": ["dev"] }');
    });

    it("mounts the team's settings file on its own, created first", () => {
      expect(renderer).toContain('- ./.orbito/settings.json:/project/.orbito/settings.json\n');
      run();
      expect(read(join(root, '.orbito/settings.json'))).toBe('{}\n');
      // the team's file that exists is left as it is
      put(join(root, '.orbito/settings.json'), '{ "models": "high" }');
      run();
      expect(read(join(root, '.orbito/settings.json'))).toBe('{ "models": "high" }');
    });

    it('stops the update, writing nothing, when a path the container mounts writable is a link (a broken one too)', () => {
      const outside = join(base, 'outside');

      mkdirSync(outside);
      // a junction on Windows (no special rights needed), a symbolic link elsewhere: .orbito/local leads out, and nowhere
      symlinkSync(outside, join(root, '.orbito/local'), 'junction');

      expect(() => run()).toThrow(/\.orbito\/local is a link/);
      expect(() => ensureMountedFiles(root)).toThrow(/is a link/);
      expect(existsSync(join(outside, 'settings.json'))).toBe(false);
      // checked before anything is installed
      expect(existsSync(join(root, '.claude'))).toBe(false);
      expect(existsSync(join(root, 'compose.yaml'))).toBe(false);

      rmSync(join(root, '.orbito/local'), { recursive: true, force: true });
      symlinkSync(join(base, 'not-there'), join(root, '.orbito/local'), 'junction');
      expect(() => ensureMountedFiles(root)).toThrow(/is a link/);
      expect(existsSync(join(base, 'not-there'))).toBe(false);
    });

    it('says what stays visible in git status when the admin container cannot see the history', () => {
      satellite(tool, 'dev');
      put(join(tool, 'satellites/dev/skills/dev-handoff/SKILL.md'), 'handoff');
      put(join(root, '.orbito/satellites.json'), '{ "satellites": [] }');
      put(join(root, '.orbito/local/satellites.json'), '{ "satellites": ["dev"] }');
      // what the container sees in place of .git: an empty folder
      mkdirSync(join(root, '.git'));
      process.env.ORBITO_CONTAINER = '1';
      try {
        expect(run().warnings.join()).toMatch(/\.git\/info\/exclude: \.claude\/skills\/dev-handoff\//);
        expect(existsSync(join(root, '.git/info'))).toBe(false);
      } finally {
        delete process.env.ORBITO_CONTAINER;
      }
    });
  });
});

describe('a project made by create', () => {
  const create = fileURLToPath(new URL('../../create/src/index.ts', import.meta.url));
  const make = (title = 'T') => {
    const target = join(base, 'made');

    execFileSync(
      process.execPath,
      [create, target, '--title', title, '--platform', 'web', '--locale', 'en', '--no-install'],
      { stdio: 'ignore' },
    );

    return target;
  };

  it("has a manifest from the start, so the first update leaves the person's skill alone", () => {
    const target = make();

    expect(Object.keys(JSON.parse(read(join(target, MANIFEST))).items)).toContain('.claude/skills/wireframes');
    put(join(target, '.claude/skills/landing-page/SKILL.md'), 'mine');
    const r = updateProject({ root: target, install: false });

    expect(r.removed).toEqual([]);
    expect(read(join(target, '.claude/skills/landing-page/SKILL.md'))).toBe('mine');
  });

  it("comes with the personal folder in git through its own .gitignore, and the person's files out of it", () => {
    const target = make();
    const git = (...args: string[]) => execFileSync('git', ['-C', target, ...args], { encoding: 'utf8' });
    const personal = ['.orbito/local/settings.json', '.orbito/local/models.json', '.orbito/local/satellites.json'];

    git('init', '-q');
    for (const f of personal) put(join(target, f), '{}');
    // each personal file is ignored, by a rule that is not a negation
    for (const f of personal) expect(git('check-ignore', '-v', f)).toMatch(/^[^\t]+:\d+:[^!]/);
    // the folder's .gitignore is not: git check-ignore exits 1, and git status lists it to be committed
    expect(() => git('check-ignore', '-q', '.orbito/local/.gitignore')).toThrow();
    const untracked = git('status', '--porcelain', '--untracked-files=all', '--', '.orbito/local');

    expect(untracked.trim().split('\n')).toEqual(['?? .orbito/local/.gitignore']);
  });

  it('puts an older project right in git: the folder line becomes lines for what is in it', () => {
    const target = make();
    const git = (...args: string[]) => execFileSync('git', ['-C', target, ...args], { encoding: 'utf8' });

    git('init', '-q');
    // as 0.9.80-alpha.3 left it: the whole folder ignored, no .gitignore inside
    put(
      join(target, '.gitignore'),
      read(join(target, '.gitignore')).replace(
        /\.orbito\/local\/\*\r?\n!\.orbito\/local\/\.gitignore/,
        '.orbito/local/',
      ),
    );
    rmSync(join(target, '.orbito/local'), { recursive: true, force: true });
    put(join(target, '.orbito/local/models.json'), '{}');
    expect(() => git('check-ignore', '-q', '.orbito/local/.gitignore')).not.toThrow();

    updateProject({ root: target, install: false });
    expect(git('check-ignore', '-v', '.orbito/local/models.json')).toMatch(/^[^\t]+:\d+:[^!]/);
    expect(() => git('check-ignore', '-q', '.orbito/local/.gitignore')).toThrow();
    expect(git('status', '--porcelain', '--untracked-files=all', '--', '.orbito/local').trim()).toBe(
      '?? .orbito/local/.gitignore',
    );
  });

  it('writes .orbito/project.json with the version of the Orbito that made it', () => {
    const tool = JSON.parse(readFileSync(fileURLToPath(new URL('../../../package.json', import.meta.url)), 'utf8'));

    expect(JSON.parse(read(join(make(), '.orbito/project.json')))).toEqual({
      schema: 1,
      orbito: tool.version,
      format: 1,
    });
  });

  it('takes any product name: quotes stay text in the config, tags stay text in the page', () => {
    const target = make(`Ola's "shop" <b>`);

    expect(read(join(target, 'orbito.config.ts'))).toContain(String.raw`title: "Ola's \"shop\" <b>",`);
    expect(read(join(target, 'index.html'))).toContain(`<title>Ola's "shop" &lt;b&gt; — mockups</title>`);
  });

  it("links Orbito's packages from the Orbito folder: none of them is looked up in the npm registry", () => {
    const { dependencies } = JSON.parse(read(join(make(), 'package.json'))) as { dependencies: Record<string, string> };
    const ours = Object.entries(dependencies).filter(([name]) => name.startsWith('@uncool-pro/'));

    expect(ours).toHaveLength(5);
    ours.forEach(([, where]) => expect(where).toMatch(/^file:/));
  });

  it('says what to do when the list of installed items is damaged, and changes nothing', () => {
    const target = make();

    put(join(target, MANIFEST), '<<<<<<< HEAD\n{}');
    expect(() => updateProject({ root: target, install: false })).toThrow(/cannot be read.*run the update again/);
    expect(read(join(target, MANIFEST))).toBe('<<<<<<< HEAD\n{}');
  });

  it('made in a container, has its compose.yaml from the install, so nothing is saved as a copy', () => {
    const target = join(base, 'in-docker');

    execFileSync(process.execPath, [create, target, '--platform', 'web', '--locale', 'en', '--no-install'], {
      stdio: 'ignore',
      env: { ...process.env, ORBITO_CONTAINER: '1' },
    });
    expect(read(join(target, 'compose.yaml'))).toContain('- /project/raw');
    expect(existsSync(join(target, '.orbito/backup'))).toBe(false);
  });

  it('has no compose.yaml when it runs without a container', () => {
    expect(existsSync(join(make(), 'compose.yaml'))).toBe(false);
  });

  it('the first update changes nothing and saves no copies', () => {
    const r = updateProject({ root: make(), install: false });

    expect([r.added, r.updated, r.removed, r.conflicts, r.backedUp]).toEqual([[], [], [], [], []]);
  });
});
