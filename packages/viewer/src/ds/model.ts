import { DS_LEVELS } from '@uncool-pro/orbito-core';

/**
 * What the catalog works out from the project's tokens and component docs, apart from drawing it: the grid of variants
 * and states, the contrast notes under a colour, the numbers of a type style. Pure, so it is tested without a browser.
 */
import { contrastRatio } from '@uncool-pro/orbito-core';
import type { Token, Variant } from '@uncool-pro/orbito-core';

export const DEFAULT_STATE = 'Default';

export type GridRow<V> = {
  /** Name of the variant (`Primary`). */
  name: string;
  /** What it is for: the first note any of its renderings has. */
  note?: string;
  /** One rendering per state, in the order of `VariantGrid.states`; `undefined` where this variant has no such state. */
  cells: (V | undefined)[];
};

export type VariantGrid<V> = {
  /** The columns: states in the order they first appear, `Default` first. A single entry when nothing has a state. */
  states: string[];
  rows: GridRow<V>[];
  /** At least one rendering names a state: the catalog draws a grid with column headings, otherwise plain tiles. */
  hasStates: boolean;
};

/**
 * Variants as rows and states as columns. Renderings with the same `name` are one row, whatever their `state`; one
 * with no `state` is the `Default` one. Documentation written before states existed (one rendering per name, no
 * `state`) becomes a single column, which the catalog draws as tiles.
 */
export const variantGrid = <V extends Pick<Variant, 'name' | 'note' | 'state'>>(
  variants: readonly V[],
): VariantGrid<V> => {
  const stateOf = (v: V) => v.state?.trim() || DEFAULT_STATE;
  const seen = [...new Set(variants.map(stateOf))];
  const states = seen.includes(DEFAULT_STATE) ? [DEFAULT_STATE, ...seen.filter((s) => s !== DEFAULT_STATE)] : seen;
  const rows = new Map<string, GridRow<V>>();

  for (const v of variants) {
    const row = rows.get(v.name) ?? { name: v.name, note: v.note, cells: states.map(() => undefined) };

    row.note ??= v.note;
    row.cells[states.indexOf(stateOf(v))] ??= v;
    rows.set(v.name, row);
  }

  return { states, rows: [...rows.values()], hasStates: variants.some((v) => !!v.state?.trim()) };
};

export type ContrastLevel = 'AAA' | 'AA' | 'fail';

export type ContrastNote = {
  /** The background token the colour is meant to sit on. */
  on: string;
  /** `null` when either value is not a plain hex colour (a gradient, a translucent colour): it cannot be measured here. */
  ratio: number | null;
  level: ContrastLevel | null;
};

/** WCAG 2.x: text needs 4.5:1 (AA) or 7:1 (AAA); large text 3:1 or 4.5:1. */
export const contrastLevel = (ratio: number, large = false): ContrastLevel => {
  if (ratio >= (large ? 4.5 : 7)) return 'AAA';

  return ratio >= (large ? 3 : 4.5) ? 'AA' : 'fail';
};

/** One note per background a text colour says it sits on, in the order the token lists them. */
export const contrastNotes = (token: Token, all: ReadonlyMap<string, Token>): ContrastNote[] =>
  (token.on ?? []).map((on) => {
    const bg = all.get(on);
    const ratio = bg ? contrastRatio(token.value, bg.value) : null;

    return { on, ratio, level: ratio === null ? null : contrastLevel(ratio, token.large) };
  });

export type TypeStyle = { weight: string; size: string; lineHeight?: string; family: string };

/**
 * The parts of a `type` token, which is a CSS `font` shorthand (`600 16px/22px var(--font-sans)`). `family` is the
 * name of the first typeface, looked up in the `font` tokens when the style points at one (`var(--font-sans)`).
 * `null` for a value that is not that shape: the catalog then shows the value as written.
 */
export const parseTypeStyle = (value: string, fonts: ReadonlyMap<string, Token>): TypeStyle | null => {
  const m = value
    .trim()
    .match(
      /^(?:(?:italic|oblique)\s+)?(\d{3}|normal|bold)?\s*([\d.]+(?:px|rem|em))(?:\s*\/\s*([\d.]+(?:px|rem|em)?))?\s+(.+)$/,
    );

  if (!m) return null;
  const [, weight, size, lineHeight, rest] = m as unknown as [
    string,
    string | undefined,
    string,
    string | undefined,
    string,
  ];

  return { weight: weight ?? '400', size, lineHeight, family: familyName(rest, fonts) };
};

/** `'Inter', system-ui…` → `Inter`; `var(--font-sans)` → the first family of that token. */
export const familyName = (value: string, fonts: ReadonlyMap<string, Token>, depth = 0): string => {
  const ref = value.trim().match(/^var\(--([\w-]+)\)$/);

  if (ref && depth < 4) {
    const font = fonts.get(ref[1] as string);

    if (font) return familyName(font.value, fonts, depth + 1);
  }

  return (value.split(',')[0] ?? value).trim().replace(/^['"]|['"]$/g, '');
};

/** The weights the type styles use, lightest first, for the line under the specimen. */
export const usedWeights = (styles: readonly (TypeStyle | null)[]): string[] => {
  const names: Record<string, string> = { '400': 'Regular', '500': 'Medium', '600': 'Semibold', '700': 'Bold' };

  return [
    ...new Set(
      styles.flatMap((s) => (s ? [s.weight === 'bold' ? '700' : s.weight === 'normal' ? '400' : s.weight] : [])),
    ),
  ]
    .sort((a, b) => Number(a) - Number(b))
    .map((w) => (names[w] ? `${names[w]} ${w}` : w));
};

/** `750 · 28 / 34 px · Inter`: the numbers of a type style as one line. Sizes in px share one unit at the end. */
export const describeTypeStyle = (s: TypeStyle): string => {
  const px = (v: string) => (v.endsWith('px') ? v.slice(0, -2) : null);
  const [size, line] = [px(s.size), s.lineHeight ? px(s.lineHeight) : null];
  const measure =
    size && (!s.lineHeight || line)
      ? `${size}${line ? ` / ${line}` : ''} px`
      : `${s.size}${s.lineHeight ? ` / ${s.lineHeight}` : ''}`;

  return `${s.weight} · ${measure} · ${s.family}`;
};

/** The foundations in the order a designer reads them: colour and type first, then space and shape, then the rest. */
const FOUNDATION_ORDER = ['color', 'type', 'font', 'space', 'radius', 'shadow', 'motion'];

export type CatalogPages<C> = {
  /** Token groups, `FOUNDATION_ORDER` first, then any group of the project's own in the order it gives them. */
  foundations: string[];
  /** Atoms, molecules and organisms in one list, by name: a designer looks a component up by what it is called. */
  components: C[];
  /** Whole layouts, by name: they are not parts to build with, so they stand apart. */
  templates: C[];
};

/**
 * The pages of the catalog's left panel, the way a designer's library is laid out: foundations first, then one page per
 * component, by name. The atomic levels stay what the design system is built on (a component builds only on its own level
 * or lower ones); a page shows its level, the list does not split by it.
 */
export const catalogPages = <C extends { name: string; level: string }>(
  components: readonly C[],
  groups: readonly string[],
): CatalogPages<C> => {
  const rank = (g: string) => {
    const i = FOUNDATION_ORDER.indexOf(g);

    return i < 0 ? FOUNDATION_ORDER.length : i;
  };
  const byName = (a: C, b: C) => a.name.localeCompare(b.name, 'en');

  return {
    foundations: [...groups].sort((a, b) => rank(a) - rank(b)),
    components: components.filter((c) => c.level !== 'templates').sort(byName),
    templates: components.filter((c) => c.level === 'templates').sort(byName),
  };
};

/**
 * The order the catalog shows the levels in: the biggest blocks first. People judge a design system by its components
 * (a card, a form, a screen template) and see the small parts working inside them; the foundations come last.
 */
export const CATALOG_LEVELS = [...DS_LEVELS].reverse();
