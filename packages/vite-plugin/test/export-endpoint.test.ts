import { EventEmitter } from 'node:events';
import { chmodSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { devEndpoints } from '../src/endpoints.ts';

// The board's Export: the same build as `orbito export --prototype`, sent as a download. Inside the repository, so the
// fixture resolves react, vite and the runtime like a real project does.
const root = join(dirname(fileURLToPath(import.meta.url)), '.tmp-export-endpoint');
const HOST = 'localhost:5190';

const files: Record<string, string> = {
  'orbito.config.ts': `export default { title: 'Endpoint check' };`,
  'design-system/tokens.json': '{}',
  'screens/home.screen.tsx': `import { DeviceScreen, Link } from '@uncool-pro/orbito-runtime';
export const meta = { title: 'Home' };
export default () => <DeviceScreen><p>Home screen</p><Link to="next">Next</Link></DeviceScreen>;`,
  'screens/next.screen.tsx': `import { DeviceScreen } from '@uncool-pro/orbito-runtime';
export const meta = { title: 'Next' };
export default () => <DeviceScreen><p>Next screen</p></DeviceScreen>;`,
  'flows/main.flow.ts': `export default { key: 'main', name: 'Main', flows: [{ key: 'F1', name: 'One', screens: ['home', 'next'] }] };`,
};

type Answer = { code: number; headers: Record<string, string>; body: Buffer };

const call = (
  url: string,
  { method = 'GET', headers = {} }: { method?: string; headers?: Record<string, string> } = {},
) =>
  new Promise<Answer>((done) => {
    const req = Object.assign(new EventEmitter(), { url, method, headers: { host: HOST, ...headers } });
    const res = {
      statusCode: 0,
      headers: {} as Record<string, string>,
      setHeader(name: string, value: string) {
        res.headers[name.toLowerCase()] = value;
      },
      end(body: string | Buffer) {
        done({ code: res.statusCode, headers: res.headers, body: Buffer.from(body) });
      },
    };

    devEndpoints(root)(req, res, () => done({ code: 0, headers: {}, body: Buffer.alloc(0) }));
    req.emit('end');
  });

beforeAll(() => {
  rmSync(root, { recursive: true, force: true });
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
});
afterEach(() => vi.unstubAllEnvs());
afterAll(() => {
  chmodSync(root, 0o755);
  rmSync(root, { recursive: true, force: true });
});

describe('GET /__orbito/export', () => {
  it('sends the prototype as a zip download, named after the project and the view', async () => {
    const r = await call('/__orbito/export?version=approved');

    expect(r.code).toBe(200);
    expect(r.headers['content-type']).toBe('application/zip');
    expect(r.headers['content-disposition']).toBe('attachment; filename="endpoint-check-prototype-approved.zip"');
    expect(r.body.readUInt32LE(0)).toBe(0x04034b50);
    expect(r.body.includes(Buffer.from('index.html'))).toBe(true);
  }, 60_000);

  it('works in the container, where the project is read-only: nothing is written into it', async () => {
    vi.stubEnv('ORBITO_CONTAINER', '1');
    const before = readdirSync(root).sort();

    // read-only where the system allows it (Windows keeps folders writable whatever the mode says)
    chmodSync(root, 0o555);
    try {
      const r = await call('/__orbito/export?version=latest');

      expect(r.code).toBe(200);
      expect(r.headers['content-disposition']).toContain('prototype-latest.zip');
    } finally {
      chmodSync(root, 0o755);
    }
    expect(readdirSync(root).sort()).toEqual(before);
  }, 60_000);

  it('takes only approved or latest, only GET, and never from another site', async () => {
    expect((await call('/__orbito/export?version=draft')).code).toBe(400);
    expect((await call('/__orbito/export?version=latest', { method: 'POST' })).code).toBe(405);
    expect((await call('/__orbito/export?version=latest', { headers: { 'sec-fetch-site': 'cross-site' } })).code).toBe(
      403,
    );
    expect((await call('/__orbito/export?version=latest', { headers: { origin: 'https://evil.example' } })).code).toBe(
      403,
    );
  });
});
