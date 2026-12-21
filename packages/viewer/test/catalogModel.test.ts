import { describe, expect, it } from 'vitest';

import type { Token } from '@uncool-pro/orbito-core';

import {
  isPlainColour,
  contrastLevel,
  contrastNotes,
  describeTypeStyle,
  familyName,
  parseTypeStyle,
  usedWeights,
  variantGrid,
} from '../src/ds/model';

const tok = (name: string, value: string, extra: Partial<Token> = {}): Token => ({ name, value, ...extra });
const map = (...tokens: Token[]) => new Map(tokens.map((t) => [t.name, t]));

describe('variantGrid', () => {
  it('puts renderings with the same name in one row and each state in its own column, Default first', () => {
    const grid = variantGrid([
      { name: 'Primary', state: 'Pressed' },
      { name: 'Primary' },
      { name: 'Primary', state: 'Disabled' },
      { name: 'Ghost' },
      { name: 'Ghost', state: 'Disabled' },
    ]);

    expect(grid.hasStates).toBe(true);
    expect(grid.states).toEqual(['Default', 'Pressed', 'Disabled']);
    expect(grid.rows.map((r) => r.name)).toEqual(['Primary', 'Ghost']);
    expect(grid.rows[0]?.cells.map((c) => c?.state)).toEqual([undefined, 'Pressed', 'Disabled']);
    // a state the variant does not have is an empty cell, not a shifted one
    expect(grid.rows[1]?.cells.map((c) => !!c)).toEqual([true, false, true]);
  });

  it('keeps the order states first appear in when there is no Default one', () => {
    const grid = variantGrid([
      { name: 'Plain', state: 'Empty' },
      { name: 'Plain', state: 'Filled' },
    ]);

    expect(grid.states).toEqual(['Empty', 'Filled']);
    expect(grid.rows).toHaveLength(1);
  });

  it('is a single column of tiles for docs written before states: every variant its own row', () => {
    const grid = variantGrid([{ name: 'Primary', note: 'The main action.' }, { name: 'Secondary' }]);

    expect(grid.hasStates).toBe(false);
    expect(grid.states).toEqual(['Default']);
    expect(grid.rows.map((r) => [r.name, r.note, r.cells.length])).toEqual([
      ['Primary', 'The main action.', 1],
      ['Secondary', undefined, 1],
    ]);
  });

  it('is empty for a component with no variants', () => {
    expect(variantGrid([]).rows).toEqual([]);
  });
});

describe('contrast notes', () => {
  it('rates text against its background by WCAG: AAA from 7, AA from 4.5, a fail below', () => {
    expect(contrastLevel(7.2)).toBe('AAA');
    expect(contrastLevel(4.6)).toBe('AA');
    expect(contrastLevel(4.4)).toBe('fail');
    // large text is allowed less
    expect(contrastLevel(3.2, true)).toBe('AA');
    expect(contrastLevel(4.6, true)).toBe('AAA');
    expect(contrastLevel(2.9, true)).toBe('fail');
  });

  it('has one note per background a colour names, measured when both are plain hex colours', () => {
    const ink = tok('color-ink', '#10261a', { on: ['color-bg', 'color-glow', 'color-missing'] });
    const all = map(ink, tok('color-bg', '#eef7ea'), tok('color-glow', 'rgba(255, 255, 255, 0.5)'));
    const [bg, glow, missing] = contrastNotes(ink, all);

    expect(bg?.ratio).toBeGreaterThan(14);
    expect(bg?.level).toBe('AAA');
    // a translucent colour and a background that is not a token cannot be measured here: said so, not guessed
    expect(glow).toMatchObject({ on: 'color-glow', ratio: null, level: null });
    expect(missing).toMatchObject({ on: 'color-missing', ratio: null, level: null });
  });

  it('marks a pair that fails', () => {
    const pale = tok('color-pale', '#bbbbbb', { on: ['color-white'] });
    const [note] = contrastNotes(pale, map(pale, tok('color-white', '#ffffff')));

    expect(note?.level).toBe('fail');
  });

  it('measures a part that is not text against 3:1, after the text pairs, with no AAA level', () => {
    const edge = tok('color-edge', '#767676', { on: ['color-white'], nonTextOn: ['color-white', 'color-mist'] });
    const notes = contrastNotes(edge, map(edge, tok('color-white', '#ffffff'), tok('color-mist', '#d0d0d0')));

    expect(notes.map((n) => [n.on, n.nonText ?? false, n.level])).toEqual([
      ['color-white', false, 'AA'],
      ['color-white', true, 'AA'],
      ['color-mist', true, 'fail'],
    ]);
  });

  it('has no notes for a colour that names no background', () => {
    expect(contrastNotes(tok('color-bg', '#fff'), map())).toEqual([]);
  });
});

describe('type styles', () => {
  const fonts = map(tok('font-sans', "'Inter', system-ui, sans-serif"));

  it('reads weight, size, line height and typeface from the font shorthand', () => {
    const style = parseTypeStyle('750 28px/34px var(--font-sans)', fonts);

    expect(style).toEqual({ weight: '750', size: '28px', lineHeight: '34px', family: 'Inter' });
    expect(describeTypeStyle(style!)).toBe('750 · 28 / 34 px · Inter');
  });

  it('takes the first family of a plain list, and a style with no line height', () => {
    expect(parseTypeStyle('600 16px "Source Serif", Georgia, serif', fonts)).toEqual({
      weight: '600',
      size: '16px',
      lineHeight: undefined,
      family: 'Source Serif',
    });
    expect(familyName('var(--missing)', fonts)).toBe('var(--missing)');
  });

  it('says a value it cannot read is not a style', () => {
    expect(parseTypeStyle('inherit', fonts)).toBeNull();
  });

  it('lists the weights used, lightest first and named when they have a name', () => {
    const styles = ['750 28px/34px x', '400 15px/21px x', '600 16px/22px x', '600 12px/16px x'].map((v) =>
      parseTypeStyle(v, fonts),
    );

    expect(usedWeights([...styles, null])).toEqual(['Regular 400', 'Semibold 600', '750']);
  });
});

describe('isPlainColour', () => {
  it('tells a solid colour from a see-through one, whichever way its alpha is written', () => {
    expect(isPlainColour('#121a15')).toBe(true);
    expect(isPlainColour('rgba(18, 26, 21, 0.07)')).toBe(false);
    expect(isPlainColour('rgb(0 0 0 / 40%)')).toBe(false);
    expect(isPlainColour('rgb(0 0 0 / 100%)')).toBe(true);
    expect(isPlainColour('white')).toBe(true);
    expect(isPlainColour('transparent')).toBe(false);
    expect(isPlainColour('#00000080')).toBe(false);
  });
});
