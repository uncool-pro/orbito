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
  /** A part that is not text (an edge, a fill, an icon): 3:1 is the bar (WCAG 1.4.11), and there is no AAA level. */
  nonText?: boolean;
};

/** WCAG 2.x: text needs 4.5:1 (AA) or 7:1 (AAA); large text 3:1 or 4.5:1. */
export const contrastLevel = (ratio: number, large = false): ContrastLevel => {
  if (ratio >= (large ? 4.5 : 7)) return 'AAA';

  return ratio >= (large ? 3 : 4.5) ? 'AA' : 'fail';
};

/**
 * One note per background a colour says it sits on: first as text (`on`), then as a part that is not text
 * (`nonTextOn`), each in the order the token lists them.
 */
export const contrastNotes = (token: Token, all: ReadonlyMap<string, Token>): ContrastNote[] => {
  const ratioOn = (on: string) => {
    const bg = all.get(on);

    return bg ? contrastRatio(token.value, bg.value) : null;
  };

  return [
    ...(token.on ?? []).map((on) => {
      const ratio = ratioOn(on);

      return { on, ratio, level: ratio === null ? null : contrastLevel(ratio, token.large) };
    }),
    ...(token.nonTextOn ?? []).map((on) => {
      const ratio = ratioOn(on);
      const level: ContrastLevel | null = ratio === null ? null : ratio >= 3 ? 'AA' : 'fail';

      return { on, ratio, level, nonText: true };
    }),
  ];
};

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

/** A token group's title: the interface's name for a group it knows, else the project's own key, capitalised. */
export const groupTitle = (names: Readonly<Record<string, string>>, group: string): string =>
  names[group] ?? `${group.charAt(0).toUpperCase()}${group.slice(1)}`.replace(/[-_]/g, ' ');

/** A colour that is drawn as it is: a hex value, `rgb()` or `hsl()` with no transparency. */
export const isPlainColour = (value: string): boolean => {
  const x = value.trim();

  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(x)) return true;
  const m = x.match(/^(?:rgb|hsl)a?\(([^)]*)\)$/i);

  if (!m) return !/^(transparent|#[0-9a-f]{4}|#[0-9a-f]{8})$/i.test(x) && !/\/\s*[\d.]+%?\s*\)$/.test(x);
  const parts = (m[1] as string).split(/[\s,/]+/).filter(Boolean);
  const alpha = parts[3] ?? '1';
  const a = alpha.endsWith('%') ? Number.parseFloat(alpha) / 100 : Number.parseFloat(alpha);

  return parts.length === 3 || (parts.length === 4 && a >= 1);
};

const isColour = (value: string) => /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\(|oklch\(|color\()/i.test(value.trim());

/** What colours do, in the order a designer reads them; a colour of none of these keeps the group its name gives it. */
const ROLES: [string, RegExp][] = [
  ['surfaces', /^(bg|background|surface|canvas|skeleton|bar|veil|overlay|backdrop|scrim|page|card)$/],
  ['text', /^(ink|text|fg|foreground|on)$/],
  ['lines', /^(line|border|divider|stroke|outline|separator)$/],
  ['states', /^(danger|error|success|warning|info|positive|negative|critical|caution|focus)$/],
];

export type ColourRole = { key: string; tokens: Token[] };

/**
 * Colours in groups by what they do: surfaces, text (also any colour that names the backgrounds it sits on), lines,
 * then the project's own families (`color-plant-…` → plant) in the order they first appear, and states last. The role
 * is the first word of the name after `color-`.
 */
export const colourRoles = (tokens: readonly Token[]): ColourRole[] => {
  const groups = new Map<string, Token[]>();
  const roleOf = (tok: Token) => {
    const word = tok.name.replace(/^colou?r-/, '').split(/[-_]/)[0] ?? tok.name;
    const known = ROLES.find(([, re]) => re.test(word))?.[0];

    return known ?? (tok.on?.length ? 'text' : word);
  };

  for (const tok of tokens) groups.set(roleOf(tok), [...(groups.get(roleOf(tok)) ?? []), tok]);
  const rank = (key: string) => {
    const i = ROLES.findIndex(([k]) => k === key);

    return i < 0 ? ROLES.length - 1.5 : i === ROLES.length - 1 ? ROLES.length : i;
  };

  return [...groups.entries()].map(([key, list]) => ({ key, tokens: list })).sort((a, b) => rank(a.key) - rank(b.key));
};

export type SampleKind =
  | 'colour'
  | 'space'
  | 'radius'
  | 'shadow'
  | 'motion'
  | 'size'
  | 'tracking'
  | 'font'
  | 'filter'
  | 'value';

/**
 * How a token is drawn on its foundation's page: by the group when Orbito knows it, else by what its values look like
 * (colours as swatches, lengths as sizes, times and easings as motion, filters on a ground that shows them), else as the
 * value written out.
 */
export const sampleKind = (group: string, tokens: readonly Token[]): SampleKind => {
  const g = group.toLowerCase();

  if (g === 'color' || g === 'colour') return 'colour';
  if (g === 'space' || g === 'spacing') return 'space';
  if (g === 'radius' || g === 'radii') return 'radius';
  if (g === 'shadow' || g === 'elevation') return 'shadow';
  if (g === 'motion' || g === 'duration' || g === 'easing') return 'motion';
  if (g === 'size' || g === 'sizes' || g === 'sizing') return 'size';
  if (g === 'tracking' || g === 'letter-spacing') return 'tracking';
  if (g === 'font') return 'font';
  if (g === 'effect' || g === 'filter' || g === 'blur') return 'filter';
  const values = tokens.map((x) => x.value.trim());
  const all = (re: RegExp) => values.length > 0 && values.every((x) => re.test(x));

  if (values.length > 0 && values.every(isColour)) return 'colour';
  if (all(/^-?[\d.]+(px|rem)$/)) return 'size';
  if (all(/^(\d*\.?\d+m?s|cubic-bezier\(.*\)|ease(-in|-out|-in-out)?|linear)$/)) return 'motion';
  if (all(/^(blur|brightness|contrast|saturate|grayscale|sepia|hue-rotate|invert|opacity)\(/)) return 'filter';

  return 'value';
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

export type PageGroup<C> = {
  /** The group the project's docs give (`Buttons`); `null` for components without one, or for a library with no groups. */
  group: string | null;
  components: C[];
};

/**
 * The components of one part of the catalog's left panel under the groups their docs give (`group: 'Buttons'`), like the
 * pages of a design tool's library: groups by name, each listing its components by name, then the components with no
 * group. A library where no component has a group is one list with no heading, exactly as before groups existed.
 */
export const pageGroups = <C extends { name: string; group?: string }>(components: readonly C[]): PageGroup<C>[] => {
  const byName = (a: C, b: C) => a.name.localeCompare(b.name, 'en');
  // a group comes from a project's docs: anything but text is no group
  const groupOf = (c: C) => (typeof c.group === 'string' && c.group.trim()) || null;

  if (!components.some(groupOf))
    return components.length ? [{ group: null, components: [...components].sort(byName) }] : [];
  const names = [...new Set(components.flatMap((c) => groupOf(c) ?? []))].sort((a, b) => a.localeCompare(b, 'en'));
  const loose = components.filter((c) => !groupOf(c));

  return [
    ...names.map((group) => ({ group, components: components.filter((c) => groupOf(c) === group).sort(byName) })),
    ...(loose.length ? [{ group: null, components: [...loose].sort(byName) }] : []),
  ];
};

/**
 * The order the catalog shows the levels in: the biggest blocks first. People judge a design system by its components
 * (a card, a form, a screen template) and see the small parts working inside them; the foundations come last.
 */
export const CATALOG_LEVELS = [...DS_LEVELS].reverse();
