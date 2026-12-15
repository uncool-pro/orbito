import { useSyncExternalStore } from 'react';

/**
 * Measuring like in Figma: hold Alt (Option on a Mac) and hover an element to see its size and distances. One small
 * store listens to the window once and the whole viewer reads it through `useMeasureOn()`; there are no key listeners
 * in the views. Nothing here waits: a key press changes the state in the same event, the next render draws it.
 */

/** What the key handling needs to know about a keyboard event (a plain object, so it is testable without a browser). */
export type KeyInput = {
  type: 'keydown' | 'keyup';
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  repeat?: boolean;
  /** The focus is in a field the person types in: Alt belongs to the field there. */
  editable?: boolean;
};

/**
 * What a key does to "Alt is held". `prevent` says the browser's own use of the key must be stopped.
 *
 * Plain Alt (no Ctrl, Cmd or Shift with it) is ours. On Windows, pressing and releasing Alt alone moves focus to the
 * browser's menu (the page stops getting keys, and the next click is swallowed), and Chromium decides that on the key up:
 * `preventDefault` on the `keyup` of Alt is what keeps the focus in the page, so both the key down and the key up are
 * prevented. Alt together with another key (Alt+Tab, Alt+←, Alt+D) is not touched: only the Alt key itself is prevented,
 * the combinations keep working, and the window losing focus (Alt+Tab) switches measuring off through `blur`.
 * On a Mac the Option key reports `key === 'Alt'` too.
 */
export const stepAlt = (held: boolean, e: KeyInput): { held: boolean; prevent: boolean } => {
  if (e.type === 'keydown' && e.key === 'Escape') return { held: false, prevent: false };
  if (e.key !== 'Alt') return { held, prevent: false };
  const plain = !e.ctrlKey && !e.metaKey && !e.shiftKey;

  if (e.type === 'keyup') return { held: false, prevent: plain && !e.editable };
  if (!plain || e.editable) return { held, prevent: false };
  // the key repeating while it is held must not switch measuring on again after Esc turned it off
  if (e.repeat) return { held, prevent: true };

  return { held: true, prevent: true };
};

/** An options object, not `true`: removing a listener added with `true` fails in some environments (Node's EventTarget). */
const CAPTURE = { capture: true };

type Target = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;

export type AltStore = {
  subscribe: (listener: () => void) => () => void;
  get: () => boolean;
  /** Where the pointer was last seen (screen coordinates), so measuring can start under a pointer that is not moving. */
  pointer: () => { x: number; y: number } | null;
};

const isEditable = (t: EventTarget | null) =>
  typeof HTMLElement !== 'undefined' &&
  t instanceof HTMLElement &&
  (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** The store, on a window and a document (injected, so a test can drive it with plain event targets). */
export const createAltStore = (win: Target, doc: Target & { hidden?: boolean }): AltStore => {
  let held = false;
  let last: { x: number; y: number } | null = null;
  const listeners = new Set<() => void>();
  const set = (next: boolean) => {
    if (next === held) return;
    held = next;
    for (const l of listeners) l();
  };
  const key = (ev: Event) => {
    const e = ev as KeyboardEvent;
    const step = stepAlt(held, {
      type: e.type as KeyInput['type'],
      key: e.key,
      ctrlKey: e.ctrlKey,
      metaKey: e.metaKey,
      shiftKey: e.shiftKey,
      repeat: e.repeat,
      editable: isEditable(e.target),
    });

    if (step.prevent) e.preventDefault();
    set(step.held);
  };
  const off = () => set(false);
  const visibility = () => {
    if (doc.hidden) off();
  };
  const pointer = (ev: Event) => {
    const e = ev as PointerEvent;

    last = { x: e.clientX, y: e.clientY };
  };
  let attached = 0;
  const attach = () => {
    win.addEventListener('keydown', key, CAPTURE);
    win.addEventListener('keyup', key, CAPTURE);
    win.addEventListener('blur', off);
    win.addEventListener('pointermove', pointer, { capture: true, passive: true });
    doc.addEventListener('visibilitychange', visibility);
  };
  const detach = () => {
    win.removeEventListener('keydown', key, CAPTURE);
    win.removeEventListener('keyup', key, CAPTURE);
    win.removeEventListener('blur', off);
    win.removeEventListener('pointermove', pointer, CAPTURE);
    doc.removeEventListener('visibilitychange', visibility);
    held = false;
  };

  return {
    subscribe: (listener) => {
      listeners.add(listener);
      if (attached++ === 0) attach();

      return () => {
        listeners.delete(listener);
        if (--attached === 0) detach();
      };
    },
    get: () => held,
    pointer: () => last,
  };
};

const store: AltStore | null = typeof window === 'undefined' ? null : createAltStore(window, document);

const never = () => () => {};

/** True while Alt (Option) is held. */
export const useMeasureKey = (): boolean =>
  useSyncExternalStore(
    store ? store.subscribe : never,
    () => store?.get() ?? false,
    () => false,
  );

/** Where the pointer was last seen, for measuring to start under it. */
export const lastPointer = () => store?.pointer() ?? null;
