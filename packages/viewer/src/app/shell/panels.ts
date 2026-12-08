/**
 * "Hide UI", as in Figma: one key that takes both side panels away and brings them back. Pure logic here (what is open
 * after the key, which key it is); the shell wires it (`state.tsx`, `Shell.tsx`).
 */
export type Panels = { drawer: boolean; inspector: boolean };

/**
 * What the key does. If either panel is open, both are hidden and the open ones are remembered; if both are hidden, the
 * remembered ones come back (both, when nothing was remembered as open: a person who closed each by hand wants to see them).
 */
export const toggleBoth = (now: Panels, before: Panels): { now: Panels; before: Panels } => {
  if (now.drawer || now.inspector) return { now: { drawer: false, inspector: false }, before: now };
  const back = before.drawer || before.inspector ? before : { drawer: true, inspector: true };

  return { now: back, before: back };
};

export type HideUiKey = {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
};

/**
 * Ctrl+\ (Cmd+\ on a Mac), nothing else with it. AltGr counts as Ctrl+Alt on Windows and types characters on some layouts, so
 * Alt is never part of it.
 */
export const isHideUiKey = (e: HideUiKey): boolean =>
  (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === '\\' || e.code === 'Backslash');

/** What an open dialog or popover looks like in the page: the key then belongs to it. */
const OPEN_POPOVER = '[role="dialog"][aria-modal="true"], .pd-modemenu, .pd-dg-legend, .pd-viewmenu[open]';
const INSIDE_POPOVER = '[role="dialog"], [role="menu"], dialog[open], details[open]';

/** True when a dialog or a popover has the keyboard: the focus is inside one, or a modal or a menu is open. */
export const popoverOwnsKeys = (target: EventTarget | null): boolean =>
  (target instanceof Element && !!target.closest(INSIDE_POPOVER)) || !!document.querySelector(OPEN_POPOVER);
