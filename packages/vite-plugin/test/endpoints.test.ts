import { EventEmitter } from 'node:events';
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
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { changeComments } from '../src/comments.ts';
import { devEndpoints, fromOtherSite } from '../src/endpoints.ts';

const HOST = 'localhost:5190';
let root: string;
let statusFile: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'orbito-endpoints-'));
  statusFile = join(root, '.orbito/status.json');
  mkdirSync(join(root, '.orbito'));
  mkdirSync(join(root, 'reviews'));
  writeFileSync(join(root, 'reviews/report.md'), '# report');
  writeFileSync(join(root, 'secret.env'), 'hidden');
  writeFileSync(join(root, '..', 'orbito-outside.md'), 'outside');
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
  rmSync(join(root, '..', 'orbito-outside.md'), { force: true });
});

/** `body` as a list is sent chunk by chunk, the way a long request arrives. */
const call = (
  url: string,
  {
    method = 'GET',
    headers = {},
    body,
  }: { method?: string; headers?: Record<string, string>; body?: string | Buffer[] } = {},
) =>
  new Promise<{ code: number; text: string; passed?: boolean }>((done) => {
    const req = Object.assign(new EventEmitter(), { url, method, headers: { host: HOST, ...headers } });
    const res = {
      statusCode: 0,
      setHeader: () => undefined,
      end(text: string) {
        done({ code: res.statusCode, text });
      },
    };

    devEndpoints(root)(req, res, () => done({ code: 0, text: '', passed: true }));
    for (const chunk of Array.isArray(body) ? body : [body ?? '']) req.emit('data', chunk);
    req.emit('end');
  });

describe('requests from other sites', () => {
  it('turns them away, whatever way the browser marks them', () => {
    const asked = (headers: Record<string, string>) => fromOtherSite({ headers: { host: HOST, ...headers } });

    expect(asked({ 'sec-fetch-site': 'cross-site' })).toBe(true);
    expect(asked({ 'sec-fetch-site': 'same-site' })).toBe(true);
    expect(asked({ origin: 'https://evil.example' })).toBe(true);
    expect(asked({ origin: 'null' })).toBe(true);
    expect(asked({ origin: 'not a url' })).toBe(true);
  });

  it('lets the board and the terminal through', () => {
    expect(fromOtherSite({ headers: { host: HOST, 'sec-fetch-site': 'same-origin', origin: `http://${HOST}` } })).toBe(
      false,
    );
    expect(fromOtherSite({ headers: { host: HOST } })).toBe(false);
  });

  it('stops a write before it touches the file', async () => {
    const r = await call('/__orbito/status', {
      method: 'POST',
      headers: { origin: 'https://evil.example' },
      body: JSON.stringify({ id: 'x', status: 'wip' }),
    });

    expect(r.code).toBe(403);
    expect(() => readFileSync(statusFile)).toThrow();
  });
});

describe('reading a file', () => {
  it('gives a report inside the project', async () => {
    expect(await call('/__orbito/file?path=reviews/report.md')).toMatchObject({ code: 200, text: '# report' });
  });

  it('refuses other file types and anything outside the project', async () => {
    expect((await call('/__orbito/file?path=secret.env')).code).toBe(404);
    expect((await call('/__orbito/file?path=../orbito-outside.md')).code).toBe(404);
    expect((await call('/__orbito/file?path=reviews/missing.md')).code).toBe(404);
  });

  it('refuses a file reached through a link that leaves the project', async () => {
    const outside = mkdtempSync(join(tmpdir(), 'orbito-outside-'));

    writeFileSync(join(outside, 'notes.md'), 'not of this project');
    // a junction on Windows (no special rights needed), a symbolic link elsewhere
    symlinkSync(outside, join(root, 'reviews/elsewhere'), 'junction');
    try {
      expect((await call('/__orbito/file?path=reviews/elsewhere/notes.md')).code).toBe(404);
      expect((await call('/__orbito/reveal?path=reviews/elsewhere/notes.md', { method: 'POST' })).code).toBe(404);
    } finally {
      rmSync(join(root, 'reviews/elsewhere'), { recursive: true, force: true });
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('takes GET only', async () => {
    expect((await call('/__orbito/file?path=reviews/report.md', { method: 'POST' })).code).toBe(405);
  });
});

describe('opening a file in the code editor, an address of Vite itself', () => {
  it('lets the board through and stops other sites', async () => {
    expect((await call('/__open-in-editor?file=screens/a.screen.tsx')).passed).toBe(true);
    expect(
      (await call('/__open-in-editor?file=screens/a.screen.tsx', { headers: { 'sec-fetch-site': 'cross-site' } })).code,
    ).toBe(403);
    expect(
      (await call('/__open-in-editor?file=screens/a.screen.tsx', { headers: { origin: 'https://evil.example' } })).code,
    ).toBe(403);
  });
});

describe('the body of a request', () => {
  const post = (body: string | Buffer[]) => call('/__orbito/comments', { method: 'POST', body });

  it('keeps a letter whole when it arrives cut in two', async () => {
    const bytes = Buffer.from(JSON.stringify({ action: 'add', screen: 'a', text: 'Zażółć gęślą jaźń' }));
    // cut inside the two bytes of "ż"
    const cut = bytes.indexOf(Buffer.from('ż')) + 1;
    const saved = await post([bytes.subarray(0, cut), bytes.subarray(cut)]);

    expect(saved.code).toBe(200);
    expect(JSON.parse(saved.text).comments[0].text).toBe('Zażółć gęślą jaźń');
  });

  it('refuses one that is too large or is not an object', async () => {
    expect((await post([Buffer.alloc(1024 * 1024 + 1, 0x20)])).code).toBe(413);
    expect((await post('null')).code).toBe(400);
    expect((await post('[]')).code).toBe(400);
    expect(existsSync(join(root, 'comments'))).toBe(false);
  });
});

describe('showing a file in the system', () => {
  it('takes POST only', async () => {
    expect((await call('/__orbito/reveal?path=reviews/report.md')).code).toBe(405);
  });

  it('refuses anything outside the project', async () => {
    expect((await call('/__orbito/reveal?path=../orbito-outside.md', { method: 'POST' })).code).toBe(404);
  });

  it('is not available in a container', async () => {
    vi.stubEnv('ORBITO_CONTAINER', '1');
    expect((await call('/__orbito/reveal?path=reviews/report.md', { method: 'POST' })).code).toBe(501);
    expect(JSON.parse((await call('/__orbito/env')).text).container).toBe(true);
  });
});

describe('statuses', () => {
  it('saves one entry and reads it back', async () => {
    const saved = await call('/__orbito/status', {
      method: 'POST',
      body: JSON.stringify({ id: 'flow:a/b', status: 'review' }),
    });

    expect(saved.code).toBe(200);
    expect(JSON.parse((await call('/__orbito/status')).text)['flow:a/b'].status).toBe('review');
  });

  it('answers 400 to a wrong request and 409 to a damaged file', async () => {
    expect(
      (await call('/__orbito/status', { method: 'POST', body: JSON.stringify({ id: 'x', status: 'nope' }) })).code,
    ).toBe(400);
    expect((await call('/__orbito/status', { method: 'POST', body: 'not json' })).code).toBe(400);
    writeFileSync(statusFile, '<<<<<<< HEAD');
    expect(
      (await call('/__orbito/status', { method: 'POST', body: JSON.stringify({ id: 'flow:x', status: 'wip' }) })).code,
    ).toBe(409);
    expect(readFileSync(statusFile, 'utf8')).toBe('<<<<<<< HEAD');
  });

  it('takes GET and POST only', async () => {
    expect((await call('/__orbito/status', { method: 'DELETE' })).code).toBe(405);
  });

  it('writes only keys of a feature or a change, so a built-in name of JavaScript is never a key', async () => {
    const post = (id: string) =>
      call('/__orbito/status', { method: 'POST', body: JSON.stringify({ id, status: 'review' }) });

    expect((await post('__proto__')).code).toBe(400);
    expect((await post('flow:__proto__')).code).toBe(200);
    await call('/__orbito/status', { method: 'POST', body: JSON.stringify({ id: 'flow:a/b', status: 'wip' }) });
    expect(Object.keys(JSON.parse(readFileSync(statusFile, 'utf8'))).sort()).toEqual(['flow:__proto__', 'flow:a/b']);
  });
});

describe('settings', () => {
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    call('/__orbito/settings', { method: 'POST', headers, body: JSON.stringify(body) });
  const person = () => join(root, '.orbito/local/settings.json');
  const team = () => join(root, '.orbito/settings.json');

  it('gives both files, the defaults first', async () => {
    const r = await call('/__orbito/settings');

    expect(r.code).toBe(200);
    expect(JSON.parse(r.text)).toMatchObject({ team: { handoverStages: false, workStatus: false }, local: {} });
  });

  it("writes the person's file and the team's, and reads them back", async () => {
    expect((await post({ scope: 'local', set: { name: 'Ola', role: 'ui' } })).code).toBe(200);
    expect((await post({ scope: 'team', set: { workStatus: true } })).code).toBe(200);

    const read = JSON.parse((await call('/__orbito/settings')).text);

    expect(read.local).toEqual({ name: 'Ola', role: 'ui' });
    expect(read.team).toMatchObject({ workStatus: true, handoverStages: false });
    expect(JSON.parse(readFileSync(person(), 'utf8'))).toEqual({ name: 'Ola', role: 'ui' });
    expect(JSON.parse(readFileSync(team(), 'utf8'))).toEqual({ workStatus: true });
  });

  it("writes the person's model mode to its own file and nothing else, and the board reads it back", async () => {
    expect((await post({ scope: 'models', set: { models: 'high' } })).code).toBe(200);
    expect(JSON.parse(readFileSync(join(root, '.orbito/local/models.json'), 'utf8'))).toEqual({ models: 'high' });
    expect(JSON.parse((await call('/__orbito/settings')).text).models).toEqual({ personal: 'high' });
    expect(readdirSync(join(root, '.orbito'))).toEqual(['local']);
    expect(readdirSync(join(root, '.orbito/local'))).toEqual(['models.json']);
    expect((await post({ scope: 'models', set: { models: 'turbo' } })).code).toBe(400);
    expect((await post({ scope: 'models', set: { models: 'high' } }, { origin: 'https://evil.example' })).code).toBe(
      403,
    );
  });

  it('writes those files and nothing else, whatever the request names', async () => {
    for (const body of [
      { scope: 'status', set: { id: 'x', status: 'wip' } },
      { scope: '../comments', set: { name: 'x' } },
      { scope: 'local', set: { name: 'x' }, path: '../outside.md' },
      { scope: 'local', set: { path: '../outside.md', name: undefined } },
    ]) {
      const code = (await post(body)).code;

      expect([400, 200]).toContain(code);
    }
    expect(existsSync(statusFile)).toBe(false);
    expect(existsSync(join(root, 'comments'))).toBe(false);
    expect(readFileSync(join(root, '..', 'orbito-outside.md'), 'utf8')).toBe('outside');
    // the third request was a plain name change: its stray `path` was ignored, and only the person's file came out of it
    expect(readdirSync(join(root, '.orbito')).sort()).toEqual(['local']);
    expect(readdirSync(join(root, '.orbito/local'))).toEqual(['settings.json']);
    expect((await post({ scope: 'status', set: { name: 'x' } })).code).toBe(400);
  });

  it('answers 400 to a wrong request and 409 to a damaged file, leaving the file as it was', async () => {
    expect((await post({ scope: 'local', set: { role: 'boss' } })).code).toBe(400);
    expect((await call('/__orbito/settings', { method: 'POST', body: 'not json' })).code).toBe(400);
    writeFileSync(team(), '<<<<<<< HEAD');
    expect((await post({ scope: 'team', set: { workStatus: true } })).code).toBe(409);
    expect(readFileSync(team(), 'utf8')).toBe('<<<<<<< HEAD');
  });

  it('stops a write from another site before it touches a file', async () => {
    expect((await post({ scope: 'local', set: { name: 'Eve' } }, { origin: 'https://evil.example' })).code).toBe(403);
    expect((await call('/__orbito/settings', { headers: { 'sec-fetch-site': 'cross-site' } })).code).toBe(403);
    expect(existsSync(person())).toBe(false);
  });

  it('takes GET and POST only', async () => {
    expect((await call('/__orbito/settings', { method: 'DELETE' })).code).toBe(405);
  });

  it('works in a container: both files are written in place, and git is not asked for a name', async () => {
    vi.stubEnv('ORBITO_CONTAINER', '1');
    mkdirSync(join(root, '.orbito/local'));
    writeFileSync(team(), '{}\n');
    writeFileSync(person(), '{}\n');

    expect((await post({ scope: 'team', set: { handoverStages: true } })).code).toBe(200);
    expect((await post({ scope: 'local', set: { name: 'Ola' } })).code).toBe(200);
    expect(JSON.parse(readFileSync(team(), 'utf8'))).toEqual({ handoverStages: true });
    expect(JSON.parse(readFileSync(person(), 'utf8'))).toEqual({ name: 'Ola' });
    expect(JSON.parse((await call('/__orbito/settings')).text)).not.toHaveProperty('gitName');
  });
});

describe('comments', () => {
  const post = (body: unknown) => call('/__orbito/comments', { method: 'POST', body: JSON.stringify(body) });

  it('keeps the order comments were written in, also when they are written in the same instant', () => {
    const now = new Date();
    const texts = Array.from({ length: 12 }, (_, i) => `comment ${i + 1}`);
    let list: { text: string }[] = [];

    for (const text of texts) list = changeComments(root, { action: 'add', screen: 'same-instant', text }, now);
    expect(list.map((c) => c.text)).toEqual(texts);
  });

  it('adds each comment as its own open file, moves it along and removes it', async () => {
    const added = await post({ action: 'add', screen: 'plant-list', text: '  Too many filters  ', author: 'Ola' });

    expect(added.code).toBe(200);
    await post({ action: 'add', screen: 'plant-list', text: 'Bigger buttons' });
    const list = JSON.parse((await call('/__orbito/comments')).text)['plant-list'];

    // two comments, two files, in the order they were written
    expect(list.map((c: { text: string }) => c.text)).toEqual(['Too many filters', 'Bigger buttons']);
    expect(readdirSync(join(root, 'comments/plant-list'))).toHaveLength(2);
    const [c] = list;
    const file = join(root, `comments/plant-list/${c.id}.md`);

    expect(c).toMatchObject({ author: 'Ola', status: 'open' });
    expect(readFileSync(file, 'utf8')).toMatch(
      /^---\nstatus: open\nauthor: Ola\ncreated: \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z\n---\nToo many filters\n$/,
    );
    expect(
      (
        await post({
          action: 'status',
          screen: 'plant-list',
          id: c.id,
          status: 'done',
          note: 'moved the filters into a sheet',
        })
      ).code,
    ).toBe(200);
    expect(readFileSync(file, 'utf8')).toContain('status: done\n');
    expect(readFileSync(file, 'utf8')).toContain('note: moved the filters into a sheet\n');
    for (const x of JSON.parse((await call('/__orbito/comments')).text)['plant-list'])
      await post({ action: 'remove', screen: 'plant-list', id: x.id });
    // a screen with no comments left has no folder
    expect(existsSync(join(root, 'comments/plant-list'))).toBe(false);
  });

  it('signs a comment with the role of its author, and refuses a role that is not one', async () => {
    const r = await post({ action: 'add', screen: 'home', text: 'Move it up', author: 'Ola', role: 'ui' });
    const folder = join(root, 'comments/home');

    expect(r.code).toBe(200);
    expect(JSON.parse(r.text).comments[0]).toMatchObject({ author: 'Ola', role: 'ui' });
    expect(readFileSync(join(folder, readdirSync(folder)[0]!), 'utf8')).toContain('author: Ola\nrole: ui\n');
    expect((await post({ action: 'add', screen: 'home', text: 'x', author: 'Ola', role: 'boss' })).code).toBe(400);
  });

  it('refuses a wrong request, an unknown comment and a file with a merge conflict', async () => {
    expect((await post({ action: 'add', screen: '../x', text: 'a' })).code).toBe(400);
    expect((await post({ action: 'add', screen: 'a', text: ' ' })).code).toBe(400);
    expect((await post({ action: 'add', screen: 'a', text: 'x'.repeat(2001) })).code).toBe(400);
    expect((await post({ action: 'status', screen: 'a', id: 'nope', status: 'done' })).code).toBe(404);
    expect((await post({ action: 'status', screen: 'a', id: '../../secret', status: 'done' })).code).toBe(404);
    await post({ action: 'add', screen: 'a', text: 'b' });
    const id = JSON.parse((await call('/__orbito/comments')).text).a[0].id;

    expect((await post({ action: 'status', screen: 'a', id, status: 'closed' })).code).toBe(400);
    writeFileSync(join(root, `comments/a/${id}.md`), '<<<<<<< HEAD\n---\nstatus: open\n');
    expect((await post({ action: 'status', screen: 'a', id, status: 'done' })).code).toBe(409);
    expect(readFileSync(join(root, `comments/a/${id}.md`), 'utf8')).toContain('<<<<<<< HEAD');
  });

  it('never leaves the comments folder: no screen or comment called "." or ".."', async () => {
    writeFileSync(join(root, 'README.md'), '# the project');
    for (const screen of ['..', '.', '.hidden']) {
      expect((await post({ action: 'add', screen, text: 'a' })).code).toBe(400);
      expect((await post({ action: 'remove', screen, id: 'README' })).code).toBe(400);
      expect((await post({ action: 'status', screen, id: 'README', status: 'done' })).code).toBe(400);
    }
    await post({ action: 'add', screen: 'a', text: 'b' });
    expect((await post({ action: 'remove', screen: 'a', id: '..' })).code).toBe(404);
    // nothing written next to the project's own files, nothing removed
    expect(readdirSync(root).sort()).toEqual(['.orbito', 'README.md', 'comments', 'reviews', 'secret.env']);
    expect(readFileSync(join(root, 'README.md'), 'utf8')).toBe('# the project');
  });

  it('stops a comment from another site', async () => {
    expect(
      (await call('/__orbito/comments', { method: 'POST', headers: { 'sec-fetch-site': 'cross-site' }, body: '{}' }))
        .code,
    ).toBe(403);
  });
});

describe('source code for dev mode', () => {
  it('gives the code of screens and components only', async () => {
    mkdirSync(join(root, 'screens'));
    writeFileSync(join(root, 'screens/start.screen.tsx'), 'export default 1');
    expect(await call('/__orbito/source?path=screens/start.screen.tsx')).toMatchObject({
      code: 200,
      text: 'export default 1',
    });
    expect((await call('/__orbito/source?path=reviews/report.md')).code).toBe(404);
    expect((await call('/__orbito/source?path=secret.env')).code).toBe(404);
    expect((await call('/__orbito/source?path=screens/../secret.env')).code).toBe(404);
  });
});

it('leaves every other address to the dev server', async () => {
  expect((await call('/src/main.tsx')).passed).toBe(true);
  expect((await call('/__orbito/unknown')).passed).toBe(true);
});
