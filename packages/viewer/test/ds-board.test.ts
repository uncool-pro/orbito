import { describe, expect, test } from 'vitest';

import type { Token } from '@uncool-pro/orbito-core';

import { inspectLines, parseColour, parsePx, showColour, tokenIndex } from '../src/ds/inspect';
import type { Computed } from '../src/ds/inspect';
import { catalogPages, pageGroups } from '../src/ds/model';

const tok = (name: string, value: string): Token => ({ name, value, usage: 'test' });

const tokens: Record<string, Token[]> = {
  color: [
    tok('color-brand', '#1A7F5A'),
    tok('color-ink', 'var(--color-ink-raw)'),
    tok('color-bg', '#fff'),
    tok('color-veil', 'rgba(0, 0, 0, 0.5)'),
  ],
  space: [tok('space-2', '8px'), tok('space-4', '1rem'), tok('space-6', '24px')],
  radius: [tok('radius-md', '12px')],
  font: [tok('font-sans', "'Inter', system-ui")],
  type: [tok('type-label', '600 15px/20px var(--font-sans)'), tok('type-body', '400 16px/1.5 var(--font-sans)')],
  shadow: [tok('shadow-card', '0 1px 2px rgba(0,0,0,.1)')],
};

// what the page says a token holds: the one that points at another resolves to that one's value
const resolved = (name: string) => (name === 'color-ink' ? ' #0f1222' : '');

const computed = (over: Partial<Computed> = {}): Computed => ({
  width: 160,
  height: 48,
  paddingTop: '0px',
  paddingRight: '0px',
  paddingBottom: '0px',
  paddingLeft: '0px',
  display: 'block',
  flexDirection: 'row',
  rowGap: 'normal',
  columnGap: 'normal',
  borderRadius: '0px',
  borderWidth: '0px',
  borderColor: 'rgb(0, 0, 0)',
  backgroundColor: 'rgba(0, 0, 0, 0)',
  color: 'rgb(15, 18, 34)',
  fontSize: '16px',
  lineHeight: 'normal',
  fontWeight: '400',
  boxShadow: 'none',
  opacity: '1',
  ...over,
});

describe('inspecting an element of a component', () => {
  const index = tokenIndex(tokens, resolved);

  test('names each value by the token that holds it, as a design tool does', () => {
    const lines = inspectLines(
      computed({
        paddingTop: '8px',
        paddingRight: '16px',
        paddingBottom: '8px',
        paddingLeft: '16px',
        display: 'flex',
        columnGap: '24px',
        borderRadius: '12px',
        backgroundColor: 'rgb(26, 127, 90)',
        color: 'rgb(255, 255, 255)',
        fontSize: '15px',
        lineHeight: '20px',
        fontWeight: '600',
      }),
      index,
    );

    expect(lines).toEqual([
      { label: 'size', value: '160 × 48' },
      { label: 'padding', value: '8 · 16 · 8 · 16', token: 'space-2 · space-4 · space-2 · space-4' },
      { label: 'gap', value: '24', token: 'space-6' },
      { label: 'radius', value: '12', token: 'radius-md' },
      { label: 'fill', value: '#1a7f5a', token: 'color-brand' },
      { label: 'text', value: '#ffffff', token: 'color-bg' },
      { label: 'type', value: '600 · 15 / 20', token: 'type-label' },
    ]);
  });

  test('says only what the element has, and shows a value no token holds as it is', () => {
    const lines = inspectLines(
      computed({
        paddingTop: '8px',
        paddingRight: '8px',
        paddingBottom: '8px',
        paddingLeft: '8px',
        color: 'rgb(1, 2, 3)',
      }),
      index,
    );

    expect(lines.map((l) => l.label)).toEqual(['size', 'padding', 'text', 'type']);
    expect(lines[1]).toEqual({ label: 'padding', value: '8', token: 'space-2' });
    expect(lines[2]).toEqual({ label: 'text', value: '#010203', token: undefined });
  });

  test('reads the gap the children run along, both of a grid, and a round corner in %', () => {
    const gap = (over: Partial<Computed>) => inspectLines(computed(over), index).find((l) => l.label === 'gap');

    expect(gap({ display: 'flex', columnGap: '8px', rowGap: '24px' })).toEqual({
      label: 'gap',
      value: '8',
      token: 'space-2',
    });
    expect(gap({ display: 'flex', flexDirection: 'column', columnGap: '8px', rowGap: '24px' })?.token).toBe('space-6');
    expect(gap({ display: 'grid', columnGap: '8px', rowGap: '24px' })).toEqual({
      label: 'gap',
      value: '8 · 24',
      token: 'space-2 · space-6',
    });
    const round = inspectLines(computed({ borderRadius: '50%' }), index).find((l) => l.label === 'radius');

    expect(round).toEqual({ label: 'radius', value: '50%' });
  });

  test('reads a token that points at another through what the page resolves it to', () => {
    expect(index.colour('rgb(15, 18, 34)')).toBe('color-ink');
  });

  test('matches a type style with a line height given as a factor of its size', () => {
    expect(index.type(16, 24, '400')).toBe('type-body');
    expect(index.type(16, 24, '600')).toBeUndefined();
  });

  test('keeps the opacity of a colour and of the element', () => {
    expect(showColour('rgba(0, 0, 0, 0.5)')).toBe('#000000 · 50%');
    expect(index.colour('rgba(0, 0, 0, 0.5)')).toBe('color-veil');
    const lines = inspectLines(
      computed({ opacity: '0.4', borderWidth: '1px', borderColor: 'rgba(0, 0, 0, 0)' }),
      index,
    );

    // a border nobody can see is not a border
    expect(lines.map((l) => l.label)).toEqual(['size', 'text', 'type', 'opacity']);
    expect(lines.at(-1)).toEqual({ label: 'opacity', value: '40%' });
  });

  test('parses the colours and lengths the browser and the tokens write', () => {
    expect(parseColour('#abc')).toEqual([170, 187, 204, 1]);
    expect(parseColour('rgb(1 2 3 / 50%)')).toEqual([1, 2, 3, 0.5]);
    expect(parseColour('linear-gradient(red, blue)')).toBeNull();
    expect(parsePx('1.5rem')).toBe(24);
    expect(parsePx('auto')).toBeNull();
  });
});

describe('the pages of the catalog', () => {
  const c = (name: string, level: string) => ({ name, level });

  test('foundations first in a designer’s order, then the components by name, the templates apart', () => {
    const pages = catalogPages(
      [
        c('Toggle', 'atoms'),
        c('Card', 'organisms'),
        c('Screen', 'templates'),
        c('Avatar', 'atoms'),
        c('Field', 'molecules'),
      ],
      ['motion', 'space', 'color', 'brand', 'type'],
    );

    expect(pages.foundations).toEqual(['color', 'type', 'space', 'motion', 'brand']);
    expect(pages.components.map((x) => x.name)).toEqual(['Avatar', 'Card', 'Field', 'Toggle']);
    expect(pages.templates.map((x) => x.name)).toEqual(['Screen']);
  });
});

describe('groups in the catalog, like the pages of a design library', () => {
  const c = (name: string, group?: string) => ({ name, group });

  test('a library with no groups is one list by name, with no heading', () => {
    const groups = pageGroups([c('Toggle'), c('Avatar'), c('Field')]);

    expect(groups).toEqual([{ group: null, components: [c('Avatar'), c('Field'), c('Toggle')] }]);
    expect(pageGroups([])).toEqual([]);
  });

  test('groups by name, each listing its components by name, then the components with no group', () => {
    const groups = pageGroups([
      c('Switch', 'Forms'),
      c('Text'),
      c('IconButton', 'Buttons'),
      c('Field', ' Forms '),
      c('Button', 'Buttons'),
      c('Avatar', ''),
    ]);

    expect(groups.map((g) => [g.group, g.components.map((x) => x.name)])).toEqual([
      ['Buttons', ['Button', 'IconButton']],
      ['Forms', ['Field', 'Switch']],
      [null, ['Avatar', 'Text']],
    ]);
  });
});

describe('which catalog section is a board', () => {
  test('a component the system has and a token group with tokens are boards; anything else is a page', async () => {
    const { dsBoard, isPage } = await import('../src/app/shell/common');
    const report = { components: [{ name: 'Button' }], tokens: { color: [tok('color-ink', '#000')], size: [] } };

    expect(dsBoard(report, 'Button')).toBe('Button');
    expect(dsBoard(report, 'tokens/color')).toBe('tokens/color');
    expect(dsBoard(report, 'tokens/size')).toBeUndefined();
    expect(dsBoard(report, 'tokens/nothing')).toBeUndefined();
    expect(dsBoard(report, 'Gone')).toBeUndefined();
    expect(dsBoard(report, 'health')).toBeUndefined();
    expect(isPage('ds', dsBoard(report, 'tokens/color'))).toBe(false);
    expect(isPage('ds', dsBoard(report, 'health'))).toBe(true);
  });
});
