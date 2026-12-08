import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * One style file per view, and a rule belongs to the view it serves (CLAUDE.md, "Where things live"). Twice a class was
 * defined in two view files at once (the on/off switch, then the segmented control): both definitions applied, and the
 * knob or the buttons came out of their track. `base.css` may share a rule with a view (fonts, the base of a panel).
 */
const dir = join(import.meta.dirname, '../src/styles');

const definedClasses = (css: string): string[] => {
  const found: string[] = [];
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of text.matchAll(/(?:^|[{}])\s*([^{}@]+)\{/g))
    for (const selector of (m[1] ?? '').split(',')) {
      const only = /^\.([\w-]+)$/.exec(selector.trim());
      if (only?.[1]) found.push(only[1]);
    }

  return found;
};

describe('styles', () => {
  it('defines a class in one view file only', () => {
    const where = new Map<string, Set<string>>();
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.css') && f !== 'base.css'))
      for (const name of definedClasses(readFileSync(join(dir, file), 'utf8')))
        where.set(name, (where.get(name) ?? new Set()).add(file));
    const twice = [...where].filter(([, files]) => files.size > 1).map(([name, files]) => `.${name}: ${[...files]}`);

    expect(twice).toEqual([]);
  });

  it('finds a class defined in two files (the check itself)', () => {
    expect(definedClasses('.a { x: 1 }\n.b .c { y: 2 }\n.d, .e { z: 3 }\n@media (x) { .f { w: 4 } }')).toEqual([
      'a',
      'd',
      'e',
      'f',
    ]);
  });
});
