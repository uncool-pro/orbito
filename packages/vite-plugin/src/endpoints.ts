// biome-ignore-all lint/correctness/noVoidTypeReturn: middleware style, `return reply(...)` answers and ends the request in one line
// Dev endpoints of the board (never in a build):
//   GET  /__orbito/status                 the status file
//   POST /__orbito/status  {id,status,note?}  writes that one entry, nothing else
//   GET  /__orbito/file?path=<rel>        a .md / .txt / .json file inside the project (e.g. a review report)
//   GET  /__orbito/env                    the project folder and the system (for the developer section of screen details)
//   POST /__orbito/reveal?path=<rel>      shows a project file in Explorer / Finder / the file manager
//   GET  /__orbito/comments               every screen's comments (comments/<screen-id>/<comment-id>.md)
//   POST /__orbito/comments {action,screen,...}  adds a comment to one screen, changes its status or removes it
//   GET  /__orbito/source?path=<rel>      the code of a screen or a design-system component (dev mode)
//   GET  /__orbito/settings               the settings files, parsed: the team's (.orbito/settings.json), this person's
//                                         (.orbito/local/settings.json) and their model mode (.orbito/local/models.json), and the name git knows
//   POST /__orbito/settings {scope,set}   writes one of those three files (scope team, local or models), the fields the board may set, nothing else
//   POST /__orbito/satellites {id,on}     switches one satellite on or off for this person (.orbito/local/satellites.json only)
//   GET  /__orbito/export?version=<v>     the clickable prototype (approved or latest) as a zip download; built in the system's
//                                         temporary folder, nothing written into the project (cli/src/prototype.ts)
// Every one of them, and Vite's own /__open-in-editor, answers the board only: see `fromOtherSite`.
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';

import { isChangeView } from '@uncool-pro/orbito-core';
import { buildPrototype } from '@uncool-pro/orbito-cli/prototype';

import { changeComments, readComments } from './comments.ts';
import type { CommentChange } from './comments.ts';
import { RequestError } from './errors.ts';
import { insideForReal } from './files.ts';
import { launchSatellite } from './launch.ts';
import type { LaunchChange } from './launch.ts';
import { readSettings, saveSettings } from './settings.ts';
import type { SettingsChange } from './settings.ts';
import { readStatus, saveStatus } from './status.ts';
import type { StatusChange } from './status.ts';

type Headers = Record<string, string | string[] | undefined>;

/** What the endpoints use of a request and a response: Node's own objects fit, and so does a small stand-in in a test. */
export type EndpointRequest = {
  url?: string;
  method?: string;
  headers: Headers;
  on(event: 'data', listener: (chunk: Buffer | string) => void): unknown;
  on(event: 'end', listener: () => void): unknown;
};
export type EndpointResponse = {
  statusCode: number;
  setHeader(name: string, value: string): unknown;
  end(body: string | Buffer): unknown;
};

type Reply = (code: number, body: unknown, type?: string) => void;

const TEXT = 'text/plain; charset=utf-8';
/** The largest request the board sends is a comment of 2000 characters; anything near this size is not the board. */
const MAX_BODY = 1024 * 1024;

/**
 * The person's name as git knows it (`git config user.name`), to sign comments without asking; nothing in a container,
 * where git is not there, or when git has no name. A fixed command, no shell, a short timeout.
 */
const gitName = (root: string): string | undefined => {
  if (process.env.ORBITO_CONTAINER) return undefined;
  try {
    return (
      execFileSync('git', ['config', 'user.name'], {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 2000,
      })
        .trim()
        .slice(0, 80) || undefined
    );
  } catch {
    return undefined;
  }
};

/** Reads a JSON body and answers with what `handle` returns, or with the error it throws. */
const withBody = (req: EndpointRequest, reply: Reply, handle: (body: Record<string, unknown>) => unknown) => {
  const chunks: Buffer[] = [];
  let size = 0;

  req.on('data', (chunk) => {
    const bytes = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;

    size += bytes.length;
    if (size <= MAX_BODY) chunks.push(bytes);
  });
  req.on('end', () => {
    if (size > MAX_BODY) return reply(413, { error: 'the request is too large' });
    try {
      // decoded once, whole: a letter cut in half between two chunks stays one letter
      const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');

      if (!body || typeof body !== 'object' || Array.isArray(body))
        throw new RequestError('the request must be a JSON object');
      reply(200, handle(body as Record<string, unknown>));
    } catch (e) {
      reply(e instanceof RequestError ? e.code : 400, { error: e instanceof Error ? e.message : String(e) });
    }
  });
};

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

const hostOf = (origin: string) => {
  try {
    return new URL(origin).host;
  } catch {
    return undefined;
  }
};

/**
 * Only the board itself may call these: a page from another site open in the same browser must not write the status
 * file (text Claude reads), open the file manager or the code editor, or read project files. The browser says where a
 * request comes from; a request with neither header comes from a terminal, not from a page.
 */
export const fromOtherSite = ({ headers }: { headers: Headers }): boolean => {
  const site = first(headers['sec-fetch-site']);
  const origin = first(headers.origin);

  if (site === 'cross-site' || site === 'same-site') return true;

  return !!origin && hostOf(origin) !== first(headers.host);
};

/** Middleware for the dev server: the endpoints above, for the project in `root`. */
export const devEndpoints = (root: string, tool?: string) => {
  /** One export at a time: a build takes seconds and the memory of a whole Vite build; a second press waits for its turn. */
  let exporting: Promise<unknown> = Promise.resolve();

  return (req: EndpointRequest, res: EndpointResponse, next: () => void): void => {
    const url = new URL(req.url ?? '/', 'http://x');
    const reply: Reply = (code, body, type = 'application/json; charset=utf-8') => {
      res.statusCode = code;
      res.setHeader('Content-Type', type);
      res.end(typeof body === 'string' ? body : JSON.stringify(body));
    };
    const notFound = () => reply(404, { error: 'not found' });
    /** The project file the request names, or `undefined` when the path leaves the project (also through a link) or is missing. */
    const projectFile = () => {
      const file = resolve(root, url.searchParams.get('path') ?? '');

      return insideForReal(root, file) ? file : undefined;
    };
    const only = (...methods: string[]) => {
      if (methods.includes(req.method ?? 'GET')) return true;
      reply(405, { error: methods.join(' or ') });

      return false;
    };

    // Vite's own address, which opens a file in the code editor: it stays Vite's, but another site must not reach it
    if (url.pathname === '/__open-in-editor')
      return fromOtherSite(req) ? reply(403, { error: 'requests from other sites are not allowed' }) : next();
    if (!url.pathname.startsWith('/__orbito/')) return next();
    if (fromOtherSite(req)) return reply(403, { error: 'requests from other sites are not allowed' });

    switch (url.pathname) {
      case '/__orbito/file': {
        const file = projectFile();

        if (!only('GET')) return;
        if (!file || !/\.(md|txt|json)$/i.test(file)) return notFound();

        return reply(200, readFileSync(file, 'utf8'), TEXT);
      }
      // only the code of screens and components: what dev mode shows next to a screen, nothing else in the project
      case '/__orbito/source': {
        const file = projectFile();
        const rel = file ? relative(root, file).split(sep).join('/') : '';

        if (!only('GET')) return;
        if (!file || !/^(screens|design-system)\//.test(rel) || !/\.(tsx|ts|jsx|css)$/i.test(rel)) return notFound();

        return reply(200, readFileSync(file, 'utf8'), TEXT);
      }
      case '/__orbito/comments': {
        if (!only('GET', 'POST')) return;
        if (req.method === 'POST')
          return withBody(req, reply, (change: CommentChange) => ({
            screen: change.screen,
            comments: changeComments(root, change),
          }));

        return reply(200, readComments(root));
      }
      // in a container the root is the container's; the folder on the person's computer comes from compose (ORBITO_HOST_ROOT)
      case '/__orbito/env': {
        const name = gitName(root);
        const hostRoot = process.env.ORBITO_HOST_ROOT;

        if (!only('GET')) return;

        return reply(200, {
          root: resolve(root),
          platform: process.platform,
          sep,
          container: !!process.env.ORBITO_CONTAINER,
          ...(hostRoot ? { hostRoot } : {}),
          ...(name ? { name } : {}),
        });
      }
      case '/__orbito/reveal': {
        const file = projectFile();

        if (!only('POST')) return;
        // in a container there is no file manager to open, and the system's own is out of reach
        if (process.env.ORBITO_CONTAINER) return reply(501, { error: 'not available in the container' });
        if (!file) return notFound();
        // the file manager of the system, the file selected; arguments, never a shell string
        const [cmd, args]: [string, string[]] =
          process.platform === 'win32'
            ? ['explorer.exe', [`/select,${file}`]]
            : process.platform === 'darwin'
              ? ['open', ['-R', file]]
              : ['xdg-open', [dirname(file)]];

        spawn(cmd, args, { detached: true, stdio: 'ignore' })
          .on('error', () => undefined)
          .unref();

        return reply(200, { ok: true });
      }
      // the personal launch: one satellite on or off for this person, in their own file only; the update installs it
      case '/__orbito/satellites': {
        if (!only('POST')) return;
        if (!tool) return reply(501, { error: 'not available here' });

        return withBody(req, reply, (change: LaunchChange) => ({ ok: true, ...launchSatellite(root, tool, change) }));
      }
      // the person's own file and the team's, the only two this endpoint writes; `gitName` prefills the name the first time
      case '/__orbito/settings': {
        if (!only('GET', 'POST')) return;
        if (req.method === 'POST')
          return withBody(req, reply, (change: SettingsChange) => ({
            ...saveSettings(root, change),
            gitName: gitName(root),
          }));

        return reply(200, { ...readSettings(root), gitName: gitName(root) });
      }
      case '/__orbito/status': {
        if (!only('GET', 'POST')) return;
        if (req.method === 'POST')
          return withBody(req, reply, (change: StatusChange) => ({ ...saveStatus(root, change), id: change.id }));

        return reply(200, readStatus(root));
      }
      // the prototype as a zip: the same build as `orbito export --prototype`, sent as a download
      case '/__orbito/export': {
        if (!only('GET')) return;
        const version = url.searchParams.get('version') ?? 'latest';

        if (!isChangeView(version)) return reply(400, { error: 'version is approved or latest' });
        const run = exporting.then(() => buildPrototype({ root, version }));

        exporting = run.catch(() => undefined);
        run.then(
          ({ zip, name }) => {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/zip');
            // the name is made of letters, digits and dashes only (`buildPrototype`), so it needs no quoting rules
            res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
            res.setHeader('Cache-Control', 'no-store');
            res.end(zip);
          },
          (e: unknown) => reply(500, { error: e instanceof Error ? e.message : String(e) }),
        );

        return;
      }
      default:
        return next();
    }
  };
};
