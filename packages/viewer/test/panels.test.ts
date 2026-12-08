import { describe, expect, it } from 'vitest';

import { isHideUiKey, toggleBoth, togglePanelState } from '../src/app/shell/panels';

const both = { drawer: true, inspector: true };
const none = { drawer: false, inspector: false };

describe('toggleBoth', () => {
  it('hides both when both are open, and remembers them', () => {
    expect(toggleBoth({ now: both, before: both })).toEqual({ now: none, before: both });
  });

  it('hides both when only one is open, and remembers which', () => {
    const left = { drawer: true, inspector: false };

    expect(toggleBoth({ now: left, before: both })).toEqual({ now: none, before: left });
  });

  it('brings back the ones that were open', () => {
    const right = { drawer: false, inspector: true };

    expect(toggleBoth({ now: none, before: right })).toEqual({ now: right, before: right });
  });

  it('is its own undo', () => {
    const left = { drawer: true, inspector: false };
    const hidden = toggleBoth({ now: left, before: both });

    expect(toggleBoth(hidden).now).toEqual(left);
  });
});

describe('togglePanelState', () => {
  const start = { now: both, before: both };

  it('closes and opens one panel by hand', () => {
    const closed = togglePanelState(start, 'drawer');

    expect(closed.now).toEqual({ drawer: false, inspector: true });
    expect(togglePanelState(closed, 'drawer').now).toEqual(both);
  });

  it('remembers what was open, so the key never has nothing to bring back', () => {
    // each panel closed by hand: the last panel that was open is the one the key brings back
    const oneLeft = togglePanelState(start, 'drawer');
    const allHidden = togglePanelState(oneLeft, 'inspector');

    expect(allHidden.now).toEqual(none);
    expect(allHidden.before).toEqual({ drawer: false, inspector: true });
    expect(toggleBoth(allHidden).now).toEqual({ drawer: false, inspector: true });
  });

  it('remembers the panel opened by hand after the key hid both', () => {
    const hidden = toggleBoth(start);
    const opened = togglePanelState(hidden, 'drawer');

    expect(opened.now).toEqual({ drawer: true, inspector: false });
    expect(toggleBoth(toggleBoth(opened)).now).toEqual({ drawer: true, inspector: false });
  });
});

describe('isHideUiKey', () => {
  const key = { key: '\\', code: 'Backslash', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false };

  it('is Ctrl + backslash and Cmd + backslash', () => {
    expect(isHideUiKey(key)).toBe(true);
    expect(isHideUiKey({ ...key, ctrlKey: false, metaKey: true })).toBe(true);
  });

  it('is nothing without Ctrl or Cmd, and nothing with Alt (AltGr on Windows) or Shift', () => {
    expect(isHideUiKey({ ...key, ctrlKey: false })).toBe(false);
    expect(isHideUiKey({ ...key, altKey: true })).toBe(false);
    expect(isHideUiKey({ ...key, shiftKey: true })).toBe(false);
  });

  it('is another key with Ctrl: no', () => {
    expect(isHideUiKey({ ...key, key: '/', code: 'Slash' })).toBe(false);
  });

  it('follows the key where the layout puts the backslash elsewhere', () => {
    expect(isHideUiKey({ ...key, code: 'IntlBackslash' })).toBe(true);
    expect(isHideUiKey({ ...key, key: '#', code: 'Backslash' })).toBe(true);
  });
});
