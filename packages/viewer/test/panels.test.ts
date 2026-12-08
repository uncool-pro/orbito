import { describe, expect, it } from 'vitest';

import { isHideUiKey, toggleBoth } from '../src/app/shell/panels';

const both = { drawer: true, inspector: true };
const none = { drawer: false, inspector: false };

describe('toggleBoth', () => {
  it('hides both when both are open, and remembers them', () => {
    expect(toggleBoth(both, both)).toEqual({ now: none, before: both });
  });

  it('hides both when only one is open, and remembers which', () => {
    const left = { drawer: true, inspector: false };

    expect(toggleBoth(left, both)).toEqual({ now: none, before: left });
  });

  it('brings back the ones that were open', () => {
    const right = { drawer: false, inspector: true };

    expect(toggleBoth(none, right)).toEqual({ now: right, before: right });
  });

  it('brings back both when nothing was remembered as open', () => {
    expect(toggleBoth(none, none)).toEqual({ now: both, before: both });
  });

  it('is its own undo', () => {
    const left = { drawer: true, inspector: false };
    const hidden = toggleBoth(left, both);

    expect(toggleBoth(hidden.now, hidden.before).now).toEqual(left);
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
