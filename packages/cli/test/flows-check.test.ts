import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { checkProjectFlows, readScreens } from '../src/flows-check';

const DEMO = fileURLToPath(new URL('../../../demo', import.meta.url));

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'orbito-flows-'));
  mkdirSync(join(root, 'screens'), { recursive: true });
  mkdirSync(join(root, 'flows'), { recursive: true });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const screen = (id: string, title: string) =>
  writeFileSync(
    join(root, 'screens', `${id}.screen.tsx`),
    `export const meta = defineScreen({ code: 'X', title: '${title}' });\n`,
  );
const flows = (body: string) => writeFileSync(join(root, 'flows', 'a.flow.ts'), `export default ${body};\n`);

describe('orbito check flows', () => {
  it('finds the demo diagram readable and its structure fresh', async () => {
    const report = await checkProjectFlows(DEMO);

    expect(report.pages.length).toBeGreaterThan(0);
    expect(report.counts).toEqual({ warnings: 0, issues: 0, info: 0 });
  });

  it('reads screen ids from file names and titles from the files', () => {
    screen('a', 'Area / Alpha');

    expect(readScreens(root).get('a')).toBe('Area / Alpha');
  });

  it('warns about a screen a flow names that is gone, and a state of a screen that is not a step', async () => {
    screen('a', 'A');
    screen('b', 'B');
    screen('c', 'C');
    screen('s', 'S');
    flows(
      `{ key: 'p', name: 'P', flows: [{ key: 'F', name: 'F', screens: ['a', 'gone', 'b'], states: [{ screen: 's', of: 'c' }] }] }`,
    );
    const report = await checkProjectFlows(root);
    const kinds = report.pages[0]?.warnings.map((w) => w.kind);

    expect(kinds).toContain('missing-screen');
    expect(kinds).toContain('bad-state');
    expect(report.counts.warnings).toBeGreaterThan(0);
  });

  it('is quiet for a project whose flows match its screens, old format without states or hints included', async () => {
    screen('a', 'A');
    screen('b', 'B');
    flows(`{ key: 'p', name: 'P', flows: [{ key: 'F', name: 'F', screens: ['a', 'b'] }] }`);

    expect((await checkProjectFlows(root)).counts).toEqual({ warnings: 0, issues: 0, info: 0 });
  });
});
