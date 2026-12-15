import { describe, expect, it } from 'vitest';

import type { DsComponent, DsIssue } from '@uncool-pro/orbito-core';

import { builtWithByLevel, issuesOnScreen, stateScreens } from '../src/app/shell/devModel';

const component = (name: string, level: DsComponent['level']): DsComponent => ({
  name,
  level,
  file: `design-system/${level}/${name}.tsx`,
  documented: true,
  variants: 1,
  uses: [],
  usedBy: [],
  screens: [],
});

describe('what a screen is built with', () => {
  const components = [
    component('Button', 'atoms'),
    component('Text', 'atoms'),
    component('ListItem', 'molecules'),
    component('AppBar', 'organisms'),
  ];

  it('groups the components by atomic level, atoms first, keeping the order the screen uses them in', () => {
    const groups = builtWithByLevel(['AppBar', 'Text', 'ListItem', 'Button'], components);

    expect(groups.map((g) => [g.level, g.components.map((c) => c.name)])).toEqual([
      ['atoms', ['Text', 'Button']],
      ['molecules', ['ListItem']],
      ['organisms', ['AppBar']],
    ]);
  });

  it('leaves out a level nothing is built from, and a name the report does not know', () => {
    const groups = builtWithByLevel(['Button', 'Gone'], components);

    expect(groups.map((g) => g.level)).toEqual(['atoms']);
    expect(builtWithByLevel([], components)).toEqual([]);
  });
});

describe('check:ds on one screen', () => {
  const issue = (severity: DsIssue['severity'], screen?: string): DsIssue => ({
    rule: 'raw-color',
    severity,
    message: 'x',
    screen,
  });

  it('counts the errors and warnings of that screen only; a marked exception (info) is not an issue', () => {
    const issues = [
      issue('error', 'plant-list'),
      issue('warning', 'plant-list'),
      issue('warning', 'plant-list'),
      issue('info', 'plant-list'),
      issue('error', 'schedule'),
      issue('error'),
    ];

    expect(issuesOnScreen(issues, 'plant-list')).toEqual({ errors: 1, warnings: 2, count: 3 });
    expect(issuesOnScreen(issues, 'watered')).toEqual({ errors: 0, warnings: 0, count: 0 });
  });
});

describe('the states of a screen', () => {
  const s = (id: string, code?: string) => ({ id, code, title: `Plants / ${id}` });
  const screens = [
    s('list', 'PL-01'),
    s('detail', 'PL-02'),
    s('list-empty', 'PL-01-E'),
    s('list-loading', 'PL-01-L'),
    s('sandbox'),
  ];

  it('lists the base screen and the screens whose code continues its code after a dash, from any of them', () => {
    const expected = ['list', 'list-empty', 'list-loading'];

    for (const id of ['list', 'list-empty', 'list-loading'])
      expect(stateScreens(screens.find((x) => x.id === id)!, screens).map((x) => x.id)).toEqual(expected);
  });

  it('has none for a screen with no states, and for one with no code', () => {
    expect(stateScreens(screens[1]!, screens)).toEqual([]);
    expect(stateScreens(screens[4]!, screens)).toEqual([]);
  });

  it('does not mistake a code that merely starts the same for a state (PL-1 and PL-10)', () => {
    const near = [s('a', 'PL-1'), s('b', 'PL-10')];

    expect(stateScreens(near[0]!, near)).toEqual([]);
  });

  it('takes the states the flows declare first, in their order, from the step or any of its states', () => {
    const declared = [
      { screen: 'detail', of: 'list' },
      { screen: 'sandbox', of: 'list' },
    ];

    for (const id of ['list', 'detail', 'sandbox'])
      expect(stateScreens(screens.find((x) => x.id === id)!, screens, declared).map((x) => x.id)).toEqual([
        'list',
        'detail',
        'sandbox',
      ]);
  });

  it('falls back to codes for a screen the flows say nothing about, and ignores states of screens that are gone', () => {
    const declared = [{ screen: 'gone', of: 'list' }];

    expect(stateScreens(screens[0]!, screens, declared).map((x) => x.id)).toEqual([
      'list',
      'list-empty',
      'list-loading',
    ]);
  });
});
