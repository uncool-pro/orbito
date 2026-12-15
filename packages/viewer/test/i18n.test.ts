import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { MESSAGES } from '../src/i18n';

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);

    if (statSync(path).isDirectory()) return files(path);

    return /\.(ts|tsx)$/.test(name) && name !== 'i18n.ts' ? [path] : [];
  });

describe('the interface texts', () => {
  const source = files(join(__dirname, '../src'))
    .map((f) => readFileSync(f, 'utf8'))
    .join('\n');
  // read as `t.key`, `t?.key`, `t['key']`, or named as a string (a seat names the text of its label)
  const used = (key: string) => new RegExp(`(\\.|\\[\\s*['"])${key}\\b|['"\`]${key}['"\`]`).test(source);

  it('are all used: a text nobody shows is deleted, not kept', () => {
    expect(Object.keys(MESSAGES).filter((key) => !used(key))).toEqual([]);
  });

  it('are not written in the components: no sentence in JSX that i18n.ts could hold', () => {
    expect(source).not.toMatch(/>(Tap a card|Hover to play)</);
    expect(source).not.toMatch(/title="Hover to play"/);
  });
});
