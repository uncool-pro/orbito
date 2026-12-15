import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { farTagScale } from '../src/board/detail';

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

/* ---- the design-system ratchets (audit of 8.12.2026): the rules CLAUDE.md states, as tests ---- */
const srcDir = join(import.meta.dirname, '../src');

type Declaration = { selector: string; prop: string; value: string };

/** Every `prop: value` of every innermost block, with the selector of its block. Comments are dropped first. */
const declarations = (css: string): Declaration[] => {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const found: Declaration[] = [];
  for (const m of text.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
    const selector = (m[1] ?? '').trim();
    for (const part of (m[2] ?? '').split(';')) {
      const at = part.indexOf(':');
      if (at < 0) continue;
      found.push({ selector, prop: part.slice(0, at).trim(), value: part.slice(at + 1).trim() });
    }
  }

  return found;
};

const NAMED_COLOURS =
  'white|black|red|green|blue|gray|grey|silver|maroon|purple|fuchsia|lime|olive|yellow|navy|teal|aqua|orange|pink|brown|gold|violet|indigo|crimson|coral|tomato|salmon|cyan|magenta';
const RAW_COLOUR = new RegExp(
  `#[0-9a-fA-F]{3,8}\\b|\\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\\(|(?<![\\w-])(?:${NAMED_COLOURS})(?![\\w-])`,
);

/** The raw colour literals of a value: a `var(--token)` name or a quoted string is not one. */
const rawColours = (value: string): string[] => {
  const bare = value
    .replace(/"[^"]*"|'[^']*'/g, '')
    .replace(/var\(\s*--[\w-]+/g, 'var(')
    .replace(/url\([^)]*\)/g, '');
  const found: string[] = [];
  for (const m of bare.matchAll(new RegExp(RAW_COLOUR, 'g'))) found.push(m[0]);

  return found;
};

/** The font size (px) a declaration sets: `font-size`, or the size part of a `font:` shorthand. */
const fontSizePx = ({ prop, value }: Declaration): number | undefined => {
  if (prop === 'font-size') return /^(\d*\.?\d+)px$/.exec(value)?.[1] ? Number.parseFloat(value) : undefined;
  if (prop === 'font') {
    const size = /(?:^|\s)(\d*\.?\d+)px(?=\s|\/|$)/.exec(value.replace(/var\([^)]*\)/g, ''))?.[1];

    return size ? Number.parseFloat(size) : undefined;
  }

  return undefined;
};

const styleFiles = readdirSync(dir).filter((f) => f.endsWith('.css'));
const sourceFiles = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((e) => {
    const path = join(folder, e.name);
    if (e.isDirectory()) return sourceFiles(path);

    return /\.(tsx?|css)$/.test(e.name) ? [path] : [];
  });

describe('design-system ratchets', () => {
  it('has no raw colour outside base.css', () => {
    const raw: string[] = [];
    for (const file of styleFiles.filter((f) => f !== 'base.css'))
      for (const d of declarations(readFileSync(join(dir, file), 'utf8')))
        for (const colour of rawColours(d.value)) raw.push(`${file} ${d.selector} { ${d.prop}: ${colour} }`);

    expect(raw).toEqual([]);
  });

  it('finds raw colours (the check itself)', () => {
    expect(rawColours('1px solid #2f6fd0')).toEqual(['#2f6fd0']);
    expect(rawColours('0 8px 20px rgba(16, 24, 40, 0.1), 0 0 white')).toEqual(['rgba(', 'white']);
    expect(rawColours('var(--pd-hue-blue) transparent currentColor "red" var(--pd-x, #fff)')).toEqual(['#fff']);
    expect(rawColours('var(--pd-flow-blue-soft)')).toEqual([]);
  });

  /* Sizes off the scale on purpose. A new entry needs a reason here, in Jakub's words or the audit's. */
  const SIZE_EXCEPTIONS: Record<string, string> = {
    // the plain text a project's own content starts from; never the tool's scale (e2e/untouched-screens)
    'base.css [data-pd-content] 16': 'content reset',
    // the big "Aa" of the type specimen in the design-system catalog: a glyph on display, not interface text
    'catalog.css .pd-specimen__aa 72': 'display glyph of the specimen',
  };

  it('keeps every font size on the 11 / 12 / 13 / 15 / 18 / 30 scale', () => {
    const scale = new Set([11, 12, 13, 15, 18, 30]);
    const off: string[] = [];
    for (const file of styleFiles)
      for (const d of declarations(readFileSync(join(dir, file), 'utf8'))) {
        const size = fontSizePx(d);
        if (size !== undefined && !scale.has(size) && !(`${file} ${d.selector} ${size}` in SIZE_EXCEPTIONS))
          off.push(`${file} ${d.selector} ${size}`);
      }

    expect(off).toEqual([]);
  });

  it('reads font sizes (the check itself)', () => {
    const d = (prop: string, value: string): Declaration => ({ selector: '.a', prop, value });
    expect(fontSizePx(d('font-size', '13px'))).toBe(13);
    expect(fontSizePx(d('font-size', 'inherit'))).toBeUndefined();
    expect(fontSizePx(d('font', '600 10.5px var(--pd-mono)'))).toBe(10.5);
    expect(fontSizePx(d('font', '400 16px / normal var(--pd-content-font)'))).toBe(16);
    expect(fontSizePx(d('font', '13px/1.45 var(--pd-font)'))).toBe(13);
    expect(fontSizePx(d('font', 'inherit'))).toBeUndefined();
  });

  const base = readFileSync(join(dir, 'base.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const defined = [...base.matchAll(/(--pd-[\w-]+)\s*:/g)].map((m) => m[1] as string);
  const sources = sourceFiles(srcDir).map((f) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''));
  const usedNames = (): Set<string> => {
    const used = new Set<string>();
    for (const text of sources) for (const m of text.matchAll(/var\(\s*(--pd-[\w-]+)/g)) used.add(m[1] as string);

    return used;
  };

  /* Tokens that are read or set by a name no `var(--pd-…)` shows. Each with the way it is reached. */
  const TOKEN_EXCEPTIONS: Record<string, string> = {
    '--pd-space-dust':
      "read by name in satellites/OrbitGraphic.tsx: getComputedStyle(canvas).getPropertyValue('--pd-space-dust')",
  };
  /* Tokens used but set at run time on an element, so base.css does not define them. */
  const RUNTIME_TOKENS: Record<string, string> = {
    '--pd-insp-w': 'the width of the right panel, set inline in app/shell/Shell.tsx',
    '--pd-far-k':
      'how much bigger the tag on a changed card is far away, from the data-far-k step the board sets on the world',
    '--pd-tag-cap': 'how far that tag may grow inside its frame, set inline in board/CardChanges.tsx',
    '--pd-frame-h': 'the height of the frame of that tag, set inline in board/CardChanges.tsx',
  };

  it('uses only tokens that base.css defines', () => {
    const missing = [...usedNames()].filter((n) => !defined.includes(n) && !(n in RUNTIME_TOKENS));

    expect(missing).toEqual([]);
  });

  it('defines no token nobody uses', () => {
    const used = usedNames();
    // a token another token is built from counts as used
    for (const m of base.matchAll(/var\(\s*(--pd-[\w-]+)/g)) used.add(m[1] as string);
    const unused = defined.filter((n) => !used.has(n) && !(n in TOKEN_EXCEPTIONS));

    expect(unused).toEqual([]);
  });

  // A custom property set on the world is inherited by every element of every screen under it: changing one restyles
  // the whole board (on a page of 138 screens, about 28 000 elements, a stop of a tenth of a second or more). What
  // changes while the camera moves goes on the world as a class or an attribute that only the rules that need it name.
  it('never sets a custom property on the world while the camera moves', () => {
    const offenders = sourceFiles(srcDir).filter((f) =>
      /world(\.current)?\??\.style\.setProperty\(\s*['"]--/.test(readFileSync(f, 'utf8')),
    );

    expect(offenders).toEqual([]);
  });

  // Moving a background (background-position) paints its element again: under the board that is every frame of a
  // pan, and each paint arranges the layers of every screen again. What follows the camera moves by a held transform.
  it('never moves a background with the camera', () => {
    // code only, not the comments that say why (as here and in board/dots.ts)
    const code = (f: string) =>
      readFileSync(f, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
    const offenders = sourceFiles(srcDir).filter((f) => /backgroundPosition|background-position/.test(code(f)));

    expect(offenders).toEqual([]);
  });

  // Close up, a screen out of view skips style, layout and paint (content-visibility: auto on its viewport). Only the
  // viewport, never anything inside a screen, and never far out, where a sweep over the page brings screens in and out
  // of view on every frame and drawing them again each time costs more than it saves.
  it('lets a screen out of view skip its drawing only close up, and only from outside the screen', () => {
    const rules = [...readFileSync(join(dir, 'board.css'), 'utf8').matchAll(/([^{}]+)\{([^}]*)\}/g)]
      .filter(([, , body]) => /content-visibility\s*:\s*auto/.test(body!))
      .map(([, selector]) => selector!.replace(/\/\*[\s\S]*?\*\//g, '').trim());

    expect(rules).toEqual(['.pd-world:not(.is-far) .pd-card__viewport']);
  });

  it('has a rule for every step of the tag on a changed card far away', () => {
    const changes = readFileSync(join(dir, 'changes.css'), 'utf8');
    const steps = new Set<number>();
    for (let k = 0.01; k <= 3; k += 0.01) steps.add(farTagScale(k));

    for (const step of steps) expect(changes).toContain(`.pd-world[data-far-k="${step}"] .pd-card__review`);
  });

  it('keeps every Icon size on 12 / 14 / 16 / 18', () => {
    const off: string[] = [];
    for (const file of sourceFiles(srcDir).filter((f) => f.endsWith('.tsx') && !/icons\.tsx$/.test(f)))
      for (const size of iconSizes(readFileSync(file, 'utf8')))
        if (![12, 14, 16, 18].includes(size)) off.push(`${file.slice(srcDir.length + 1)}: ${size}`);

    expect(off).toEqual([]);
  });

  it('reads Icon sizes (the check itself)', () => {
    expect(iconSizes('<Icon name="check" size={13} />\n<Icon\n  name="x"\n  size={15}\n/>')).toEqual([13, 15]);
    expect(iconSizes('<Icon name="a" size={size === \'lg\' ? 16 : 10} />')).toEqual([16, 10]);
    expect(iconSizes('<Icon name="a" />')).toEqual([]);
    expect(iconSizes('<IconButton size={13} />')).toEqual([]);
  });
});

/** Every number in the `size={…}` of an `<Icon>` tag. */
function iconSizes(tsx: string): number[] {
  const sizes: number[] = [];
  for (const tag of tsx.matchAll(/<Icon\b[^>]*?\bsize=\{([^}]*)\}/g))
    for (const n of (tag[1] ?? '').matchAll(/\b\d+\b/g)) sizes.push(Number(n[0]));

  return sizes;
}
