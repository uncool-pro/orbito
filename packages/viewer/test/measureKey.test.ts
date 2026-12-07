import { describe, expect, it } from 'vitest';

import { createAltStore, stepAlt } from '../src/app/measureKey';
import type { KeyInput } from '../src/app/measureKey';

const down = (extra: Partial<KeyInput> = {}): KeyInput => ({ type: 'keydown', key: 'Alt', ...extra });
const up = (extra: Partial<KeyInput> = {}): KeyInput => ({ type: 'keyup', key: 'Alt', ...extra });

describe('stepAlt', () => {
  it('switches on with Alt (Option on a Mac reports the same key) and prevents the browser menu', () => {
    expect(stepAlt(false, down())).toEqual({ held: true, prevent: true });
  });

  it('switches off when Alt is released, and prevents the key up (that is what keeps the Windows menu away)', () => {
    expect(stepAlt(true, up())).toEqual({ held: false, prevent: true });
  });

  it('switches off on Esc and leaves Esc alone for everyone else', () => {
    expect(stepAlt(true, { type: 'keydown', key: 'Escape' })).toEqual({ held: false, prevent: false });
  });

  it('does not switch back on while the key repeats after Esc', () => {
    expect(stepAlt(false, down({ repeat: true }))).toEqual({ held: false, prevent: true });
    expect(stepAlt(true, down({ repeat: true }))).toEqual({ held: true, prevent: true });
  });

  it('leaves other keys alone', () => {
    expect(stepAlt(true, { type: 'keydown', key: 'Tab' })).toEqual({ held: true, prevent: false });
    expect(stepAlt(false, { type: 'keydown', key: 'd' })).toEqual({ held: false, prevent: false });
  });

  it('touches only plain Alt: with Ctrl, Cmd or Shift it neither measures nor prevents', () => {
    for (const mod of ['ctrlKey', 'metaKey', 'shiftKey'] as const) {
      expect(stepAlt(false, down({ [mod]: true }))).toEqual({ held: false, prevent: false });
      expect(stepAlt(true, up({ [mod]: true }))).toEqual({ held: false, prevent: false });
    }
  });

  it('leaves Alt to a field the person types in', () => {
    expect(stepAlt(false, down({ editable: true }))).toEqual({ held: false, prevent: false });
    expect(stepAlt(true, up({ editable: true }))).toEqual({ held: false, prevent: false });
  });
});

const key = (type: string, init: Record<string, unknown> = {}) => {
  const e = new Event(type, { cancelable: true });

  return Object.assign(e, { key: 'Alt', ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, ...init });
};

const setup = () => {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const store = createAltStore(win, doc);
  const changes: boolean[] = [];
  const stop = store.subscribe(() => changes.push(store.get()));

  return { win, doc, store, changes, stop };
};

describe('the Alt store', () => {
  it('is on while Alt is held and off after it is released, and the key events are prevented', () => {
    const { win, store, changes } = setup();
    const downEvent = key('keydown');
    const upEvent = key('keyup');

    win.dispatchEvent(downEvent);
    expect(store.get()).toBe(true);
    expect(downEvent.defaultPrevented).toBe(true);
    win.dispatchEvent(upEvent);
    expect(store.get()).toBe(false);
    expect(upEvent.defaultPrevented).toBe(true);
    expect(changes).toEqual([true, false]);
  });

  it('tells its listeners once per change, not for every repeat of the key', () => {
    const { win, changes } = setup();

    win.dispatchEvent(key('keydown'));
    win.dispatchEvent(key('keydown', { repeat: true }));
    win.dispatchEvent(key('keydown', { repeat: true }));
    expect(changes).toEqual([true]);
  });

  it('does not prevent Alt+Tab-like combinations: other keys are never prevented', () => {
    const { win } = setup();
    const tab = key('keydown', { key: 'Tab' });

    win.dispatchEvent(key('keydown'));
    win.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(false);
  });

  it('switches off when the window loses focus, when the tab is hidden and on Esc', () => {
    const { win, doc, store } = setup();

    win.dispatchEvent(key('keydown'));
    win.dispatchEvent(new Event('blur'));
    expect(store.get()).toBe(false);

    win.dispatchEvent(key('keydown'));
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(store.get()).toBe(false);

    doc.hidden = false;
    win.dispatchEvent(key('keydown', { repeat: false }));
    win.dispatchEvent(key('keydown', { key: 'Escape' }));
    expect(store.get()).toBe(false);
    win.dispatchEvent(key('keydown', { repeat: true }));
    expect(store.get()).toBe(false);
  });

  it('remembers where the pointer was, so measuring starts under a pointer that is not moving', () => {
    const { win, store } = setup();

    expect(store.pointer()).toBeNull();
    win.dispatchEvent(Object.assign(new Event('pointermove'), { clientX: 12, clientY: 34 }));
    expect(store.pointer()).toEqual({ x: 12, y: 34 });
  });

  it('listens to the window only while someone is subscribed', () => {
    const { win, store, stop } = setup();

    stop();
    win.dispatchEvent(key('keydown'));
    expect(store.get()).toBe(false);
  });
});
