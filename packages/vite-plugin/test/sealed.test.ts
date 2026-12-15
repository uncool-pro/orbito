// A project that takes a typeface from the web: the sealed board in a container blocks it, so it must say so.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { outsideSites, sealedProblems } from '../src/sealed.ts';

let root: string;
const put = (rel: string, text: string) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'orbito-sealed-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('loads from other sites', () => {
  it('are found in @import, url() and <link href>, each site once', () => {
    expect(
      outsideSites(`@import url('https://fonts.googleapis.com/css2?family=Manrope');
@import "//cdn.example.com/a.css";
@font-face { src: url(https://fonts.gstatic.com/s/manrope.woff2) format('woff2'); }
@font-face { src: url(https://fonts.gstatic.com/s/manrope-bold.woff2); }`),
    ).toEqual(['fonts.googleapis.com', 'cdn.example.com', 'fonts.gstatic.com']);
    expect(outsideSites('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter">')).toEqual([
      'fonts.googleapis.com',
    ]);
  });

  it('leave the project own files alone', () => {
    expect(outsideSites(`@font-face { src: url('/fonts/manrope.woff2'); } @import './local.css';`)).toEqual([]);
  });

  it('are a problem on the board in a container, with the fix, and nothing without one', () => {
    put('design-system/fonts.css', "@import url('https://fonts.googleapis.com/css2?family=Manrope');");
    expect(sealedProblems(root, false)).toEqual([]);
    const [problem, ...rest] = sealedProblems(root, true);

    expect(rest).toEqual([]);
    expect(problem).toMatchObject({ level: 'warning', file: 'design-system/fonts.css' });
    expect(problem?.message).toMatch(/fonts\.googleapis\.com.*blocks.*public\/fonts\//);
  });
});
