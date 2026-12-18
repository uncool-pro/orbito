import type { Token } from '@uncool-pro/orbito-core';

import { parseTypeStyle } from './model';

/**
 * What the catalog says about one element of a component the person clicked, like the Inspect tab of a design tool: its
 * size, its padding and gap, its corners, its colours and its type, each named by the token that holds that value when
 * one does. Pure: it gets the computed values as text (from `getComputedStyle`) and the project's tokens, so it is
 * tested without a browser. A value no token holds is shown as it is, which is what a designer wants to see too.
 */

/** The computed values the catalog reads from an element; CSS property names, as `getComputedStyle` gives them. */
export type Computed = {
  width: number;
  height: number;
  paddingTop: string;
  paddingRight: string;
  paddingBottom: string;
  paddingLeft: string;
  display: string;
  flexDirection: string;
  rowGap: string;
  columnGap: string;
  borderRadius: string;
  borderWidth: string;
  borderColor: string;
  backgroundColor: string;
  color: string;
  fontSize: string;
  lineHeight: string;
  fontWeight: string;
  boxShadow: string;
  opacity: string;
};

/** One line of the inspection: what it is, the value as the design has it, and the token that holds it. */
export type InspectLine = { label: string; value: string; token?: string };

type Rgba = [number, number, number, number];

/** A colour as numbers, from `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()` or `rgba()`; null for anything else. */
export const parseColour = (value: string): Rgba | null => {
  const v = value.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(v)?.[1];

  if (hex) {
    const full = hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex;
    const n = (i: number) => Number.parseInt(full.slice(i, i + 2), 16);

    return [n(0), n(2), n(4), full.length === 8 ? Math.round((n(6) / 255) * 100) / 100 : 1];
  }
  const fn = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(v);

  if (!fn) return null;
  const alpha = fn[4] === undefined ? 1 : fn[4].endsWith('%') ? Number.parseFloat(fn[4]) / 100 : Number(fn[4]);

  return [Number(fn[1]), Number(fn[2]), Number(fn[3]), Math.round(alpha * 100) / 100];
};

const sameColour = (a: Rgba, b: Rgba) => a.every((x, i) => Math.abs(x - (b[i] as number)) <= (i === 3 ? 0.02 : 1));

/** A length in px from `12px` or `0.75rem` (16 px to the rem); null for anything else. */
export const parsePx = (value: string): number | null => {
  const m = /^(-?[\d.]+)(px|rem)?$/.exec(value.trim());

  if (!m) return null;

  return Math.round(Number(m[1]) * (m[2] === 'rem' ? 16 : 1) * 100) / 100;
};

/** `#1a7f5a` or `rgb(26, 127, 90)` as the designer writes it: hex, with the opacity after it when it is not full. */
export const showColour = (value: string): string => {
  const c = parseColour(value);

  if (!c) return value;
  const hex = `#${c
    .slice(0, 3)
    .map((n) => Math.round(n).toString(16).padStart(2, '0'))
    .join('')}`;

  return c[3] < 1 ? `${hex} · ${Math.round(c[3] * 100)}%` : hex;
};

const px = (n: number) => `${Math.round(n * 100) / 100}`;

/** The tokens of one kind, by the value they hold, for a lookup. */
export type TokenIndex = {
  colour: (value: string) => string | undefined;
  space: (n: number) => string | undefined;
  radius: (n: number) => string | undefined;
  type: (size: number, lineHeight: number | null, weight: string) => string | undefined;
  shadow: (value: string) => string | undefined;
};

/**
 * Looks tokens up by value. `resolved` gives what a token's value really is in the page (a colour that points at another
 * token, `var(--color-green-600)`, is what that one holds); without it a token is taken as written.
 */
export const tokenIndex = (tokens: Record<string, Token[]>, resolved?: (name: string) => string): TokenIndex => {
  const tokenValue = (t: Token) => (resolved?.(t.name) || t.value).trim();
  const colours = (tokens.color ?? []).flatMap((t) => {
    const c = parseColour(tokenValue(t));

    return c ? [{ name: t.name, c }] : [];
  });
  const byPx = (group: string) => {
    const m = new Map<number, string>();

    for (const t of tokens[group] ?? []) {
      const n = parsePx(tokenValue(t));

      if (n !== null && !m.has(n)) m.set(n, t.name);
    }

    return m;
  };
  const space = byPx('space');
  const radius = byPx('radius');
  const fonts = new Map((tokens.font ?? []).map((t) => [t.name, t]));
  const types = (tokens.type ?? []).flatMap((t) => {
    const s = parseTypeStyle(t.value, fonts);
    const size = s ? parsePx(s.size) : null;

    if (!s || size === null) return [];
    const line = s.lineHeight ? parsePx(s.lineHeight) : null;
    // a unitless line height multiplies the size
    const lh = line !== null && s.lineHeight && !/px|rem/.test(s.lineHeight) ? line * size : line;
    const weight = s.weight === 'bold' ? '700' : s.weight === 'normal' ? '400' : s.weight;

    return [{ name: t.name, size, lh, weight }];
  });
  const shadows = (tokens.shadow ?? []).map((t) => ({ name: t.name, v: tokenValue(t).replace(/\s+/g, ' ') }));

  return {
    colour: (value) => {
      const c = parseColour(value);

      return c ? colours.find((x) => sameColour(x.c, c))?.name : undefined;
    },
    space: (n) => space.get(Math.round(n * 100) / 100),
    radius: (n) => radius.get(Math.round(n * 100) / 100),
    type: (size, lineHeight, weight) =>
      types.find(
        (x) =>
          Math.abs(x.size - size) < 0.1 &&
          x.weight === weight &&
          (x.lh === null || lineHeight === null || Math.abs(x.lh - lineHeight) < 0.6),
      )?.name,
    shadow: (value) => shadows.find((x) => x.v === value.replace(/\s+/g, ' '))?.name,
  };
};

const transparent = (value: string) => {
  const c = parseColour(value);

  return !c || c[3] === 0;
};

/** One side or four sides of a box (padding): a single line when all are the same, else top, right, bottom, left. */
const sides = (label: string, values: number[], tokens: TokenIndex): InspectLine[] => {
  if (values.every((v) => v === 0)) return [];
  const names = values.map((v) => (v === 0 ? undefined : tokens.space(v)));

  if (values.every((v) => v === values[0])) return [{ label, value: `${px(values[0] as number)}`, token: names[0] }];
  const value = values.map(px).join(' · ');
  const token = names.some(Boolean) ? names.map((n, i) => n ?? px(values[i] as number)).join(' · ') : undefined;

  return [{ label, value, token }];
};

/** The lines a person reads about the element: only what it has (no padding, no line about padding). */
export const inspectLines = (s: Computed, tokens: TokenIndex): InspectLine[] => {
  const out: InspectLine[] = [{ label: 'size', value: `${px(s.width)} × ${px(s.height)}` }];
  const pad = [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map((v) => parsePx(v) ?? 0);

  out.push(...sides('padding', pad, tokens));
  // the gap that runs the way the children do: across a row, down a column; a grid shows both when they differ
  const row = parsePx(s.rowGap) ?? 0;
  const col = parsePx(s.columnGap) ?? 0;
  const across = s.display.includes('flex') && !s.flexDirection.startsWith('column');
  const gaps = s.display.includes('grid') && row !== col ? [col, row] : [across ? col : row];

  if (gaps.some(Boolean))
    out.push(
      gaps.length === 1
        ? { label: 'gap', value: px(gaps[0] as number), token: tokens.space(gaps[0] as number) }
        : {
            label: 'gap',
            value: gaps.map(px).join(' · '),
            token: gaps.some((g) => tokens.space(g))
              ? gaps.map((g) => tokens.space(g) ?? px(g)).join(' · ')
              : undefined,
          },
    );
  const corner = s.borderRadius.split(' ')[0] ?? '';
  const radius = parsePx(corner);

  // a round corner given in % (a pill, an avatar) is shown as it is written
  if (corner.endsWith('%') && Number.parseFloat(corner) > 0) out.push({ label: 'radius', value: corner });
  else if (radius) out.push({ label: 'radius', value: px(radius), token: tokens.radius(radius) });
  const border = parsePx(s.borderWidth.split(' ')[0] ?? '');

  if (border && !transparent(s.borderColor))
    out.push({
      label: 'border',
      value: `${px(border)} · ${showColour(s.borderColor)}`,
      token: tokens.colour(s.borderColor),
    });
  if (!transparent(s.backgroundColor))
    out.push({ label: 'fill', value: showColour(s.backgroundColor), token: tokens.colour(s.backgroundColor) });
  out.push({ label: 'text', value: showColour(s.color), token: tokens.colour(s.color) });
  const size = parsePx(s.fontSize);

  if (size !== null) {
    const line = s.lineHeight === 'normal' ? null : parsePx(s.lineHeight);

    out.push({
      label: 'type',
      value: `${s.fontWeight} · ${px(size)}${line !== null ? ` / ${px(line)}` : ''}`,
      token: tokens.type(size, line, s.fontWeight),
    });
  }
  if (s.boxShadow && s.boxShadow !== 'none')
    out.push({ label: 'shadow', value: s.boxShadow, token: tokens.shadow(s.boxShadow) });
  const opacity = Number(s.opacity);

  if (opacity < 1) out.push({ label: 'opacity', value: `${Math.round(opacity * 100)}%` });

  return out;
};

/** The computed values of an element, read once; its size in its own pixels (the board may scale it). */
export const computedOf = (el: Element, scale: number): Computed => {
  const s = getComputedStyle(el);
  const r = el.getBoundingClientRect();

  return {
    width: r.width / scale,
    height: r.height / scale,
    paddingTop: s.paddingTop,
    paddingRight: s.paddingRight,
    paddingBottom: s.paddingBottom,
    paddingLeft: s.paddingLeft,
    display: s.display,
    flexDirection: s.flexDirection,
    rowGap: s.rowGap,
    columnGap: s.columnGap,
    borderRadius: s.borderTopLeftRadius,
    borderWidth: s.borderTopWidth,
    borderColor: s.borderTopColor,
    backgroundColor: s.backgroundColor,
    color: s.color,
    fontSize: s.fontSize,
    lineHeight: s.lineHeight,
    fontWeight: s.fontWeight,
    boxShadow: s.boxShadow,
    opacity: s.opacity,
  };
};
