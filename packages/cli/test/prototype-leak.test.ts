import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildPrototype } from '../src/prototype.ts';
import type { PrototypeZip } from '../src/prototype.ts';
import { unzip } from './unzip.ts';

// The exported prototype must carry only the app: nothing people wrote about the screens. Every such place in a project
// gets a marker of its own, and no file of the zip may hold any of them.
// Inside the repository, so the fixture resolves react, vite and the runtime like a real project does.
const root = join(dirname(fileURLToPath(import.meta.url)), '.tmp-prototype');
const M = {
  comment: 'QZX_COMMENT_7f3a',
  requirement: 'QZX_REQUIREMENT_19c2',
  requirementId: 'QZX-REQ-55',
  status: 'QZX_STATUS_NOTE_4b1e',
  decision: 'QZX_DECISION_NOTE_8d0c',
  process: 'QZX_PROCESS_2a9f',
  team: 'QZX_TEAM_SETTING_6e4d',
  person: 'QZX_PERSON_NAME_3c7b',
  title: 'QZX_SCREEN_TITLE_5d2a',
  code: 'QZX-CODE-01',
  screenNote: 'QZX_SCREEN_NOTE_9e6f',
  claudeNote: 'QZX_CLAUDE_NOTE_1b8a',
  flowName: 'QZX_FLOW_NAME_0c5e',
  pageName: 'QZX_PAGE_NAME_7a3d',
  versionName: 'QZX_VERSION_NAME_4f9b',
  versionNote: 'QZX_VERSION_NOTE_2e6c',
  report: 'QZX_REVIEW_REPORT_8b1d',
  docs: 'QZX_COMPONENT_DOCS_6c0a',
  whyNote: 'QZX_WHY_NOTE_3d8e',
};

const screen = (meta: string, body: string) => `
import { DeviceScreen, Link } from '@uncool-pro/orbito-runtime';
import { Label } from '../design-system';
export const meta = ${meta};
export default function S() {
  return <DeviceScreen>${body}</DeviceScreen>;
}`;

const files: Record<string, string> = {
  'orbito.config.ts': `export default { title: 'Leak check', locale: 'en', defaultViewport: 'mobile' };`,
  'design-system/tokens.json': JSON.stringify({
    color: [{ name: 'color-ink', value: '#111111', usage: `Text. ${M.docs}` }],
  }),
  'design-system/index.ts': `export { Label } from './atoms/Label';`,
  'design-system/atoms/Label.tsx': `export const Label = ({ children }: { children: string }) => <p style={{ color: 'var(--color-ink)' }}>{children}</p>;`,
  'design-system/atoms/Label.docs.tsx': `import { Label } from './Label';
export default { component: 'Label', description: '${M.docs}', guidelines: { do: [], dont: [] }, variants: [{ name: 'x', render: () => <Label>${M.docs}</Label> }] };`,
  'screens/start.screen.tsx': screen(
    `{ code: '${M.code}', title: 'Start / ${M.title}', note: '${M.screenNote}', requirements: ['${M.requirementId}'] }`,
    `<Label>Start screen</Label><Link to="second">Next</Link>`,
  ),
  'screens/second.screen.tsx': screen(
    `{ title: '${M.title} two', back: 'start' }`,
    `<Label>Second, approved</Label><Link to="third">Next</Link><Link back>Back</Link>`,
  ),
  'screens/second-v2.screen.tsx': screen(
    `{ title: '${M.title} two v2', back: 'start', note: '${M.screenNote}' }`,
    `<Label>Second, changed</Label><Link to="third">Next</Link><Link back>Back</Link>`,
  ),
  'screens/third.screen.tsx': screen(`{ title: '${M.title} three' }`, `<Label>Third screen</Label>`),
  'flows/main.flow.ts': `export default { key: 'main', name: '${M.pageName}', flows: [{ key: 'F1', name: '${M.flowName}', screens: ['start', 'second', 'third'],
    versions: [{ key: 'redo', name: '${M.versionName}', date: '2026-12-01', state: 'open', report: 'reviews/r.md', screens: [{ id: 'second-v2', replaces: 'second', note: '${M.versionNote}' }] }] }] };`,
  'reviews/r.md': `# ${M.report}`,
  // the note next to a screen, shown only in the rapid mode of the board
  'screens/start.why.md': `## From the sources\n${M.whyNote}\n`,
  'comments/start/c1.md': `---\nauthor: Ann\nstatus: open\n---\n${M.comment}\n`,
  'requirements/main.md': `# Main\n\n## ${M.requirementId} ${M.requirement}\n\nAs a person I want ${M.requirement}.\n`,
  '.orbito/status.json': JSON.stringify({
    'flow:main/F1': { status: 'in-progress', note: M.claudeNote },
    'change:redo': { status: 'changes', note: M.decision },
    'flow:main/F2': { status: 'ready', note: M.status },
  }),
  '.orbito/process.md': `# Process\n\n${M.process}\n`,
  '.orbito/settings.json': JSON.stringify({ workStatus: true, note: M.team }),
  '.orbito/local/settings.json': JSON.stringify({ name: M.person, role: 'ux' }),
  'public/hello.txt': 'a public file',
};

const zips: Partial<Record<'approved' | 'latest', PrototypeZip>> = {};
const text = (v: 'approved' | 'latest') =>
  unzip(zips[v]!.zip).map((e) => ({ name: e.name, text: e.data.toString('latin1') }));

beforeAll(async () => {
  rmSync(root, { recursive: true, force: true });
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  zips.latest = await buildPrototype({ root, version: 'latest' });
  zips.approved = await buildPrototype({ root, version: 'approved' });
}, 120_000);

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe.each(['latest', 'approved'] as const)('the exported prototype (%s)', (version) => {
  it('holds no marker of what people wrote about the screens, in any file', () => {
    const found = text(version).flatMap(({ name, text: t }) =>
      Object.values(M)
        .filter((m) => t.includes(m) || name.includes(m))
        .map((m) => `${name}: ${m}`),
    );

    expect(found).toEqual([]);
  });

  it('has no source maps and no path of comments, .orbito or requirements', () => {
    const names = text(version).map((e) => e.name);

    expect(names.filter((n) => n.endsWith('.map'))).toEqual([]);
    expect(names.filter((n) => /(^|\/)(comments|\.orbito|requirements|reviews|flows|screens)(\/|$)/.test(n))).toEqual(
      [],
    );
    expect(text(version).filter((e) => e.text.includes('sourceMappingURL'))).toEqual([]);
  });

  it('is a page that starts on the first screen of the first flow, with the design system and the public files', () => {
    const z = zips[version]!;
    const html = text(version).find((e) => e.name === 'index.html')!.text;

    expect(z.first).toBe('start');
    expect(html).toMatch(/^<!doctype html>/);
    expect(html).toContain('<title>Leak check</title>');
    expect(html).toContain('--color-ink: #111111;');
    // a classic script, so the page also opens from the disk
    expect(html).toMatch(/<script src="\.\/assets\/app-[^"]+\.js" defer><\/script>/);
    expect(z.files).toContain('hello.txt');
    expect(z.name).toBe(`leak-check-prototype-${version}.zip`);
  });

  it('is built and minified, for production', () => {
    const script = text(version).find((e) => /^assets\/app-.*\.js$/.test(e.name))!.text;

    expect(script).not.toContain('jsxDEV');
    // minified: no comments naming the source files, the code on a handful of lines (React keeps a few line breaks in its strings)
    expect(script).not.toContain('//#region');
    expect(script.split('\n').length).toBeLessThan(100);
  });

  it('writes nothing into the project', () => {
    expect(readdirSync(root).sort()).toEqual([...new Set(Object.keys(files).map((f) => f.split('/')[0]!))].sort());
  });
});

describe('the version it shows', () => {
  const script = (v: 'approved' | 'latest') => text(v).find((e) => /^assets\/app-.*\.js$/.test(e.name))!.text;

  it('Latest shows the change in place of the screen it replaces', () => {
    expect(script('latest')).toContain('Second, changed');
    expect(script('latest')).not.toContain('Second, approved');
  });

  it('Approved shows only the approved screens', () => {
    expect(script('approved')).toContain('Second, approved');
    expect(script('approved')).not.toContain('Second, changed');
  });
});
