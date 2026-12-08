/**
 * "Hide UI", as in Figma: one key that takes both side panels away and brings them back. Pure logic here (what is open
 * after the key, which key it is); the shell wires it (`state.tsx`, `Shell.tsx`).
 */
export type Panels = { drawer: boolean; inspector: boolean };

/** The panels as they are now, and the ones that were open the last time something was: what the key brings back. */
export type PanelState = { now: Panels; before: Panels };

/**
 * What the key does. If either panel is open, both are hidden and the open ones are remembered; if both are hidden, the
 * remembered ones come back. `before` always has a panel open (see `togglePanelState`), so something always comes back.
 */
export const toggleBoth = ({ now, before }: PanelState): PanelState => {
  if (now.drawer || now.inspector) return { now: { drawer: false, inspector: false }, before: now };

  return { now: before, before };
};

/**
 * One panel opened or closed by hand. Whatever way the panels were last open, by hand or by the key, is what the key
 * brings back: closing the last open panel by hand keeps that one as the one to bring back.
 */
export const togglePanelState = ({ now, before }: PanelState, which: keyof Panels): PanelState => {
  const next = { ...now, [which]: !now[which] };

  return { now: next, before: next.drawer || next.inspector ? next : now.drawer || now.inspector ? now : before };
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
const OPEN_POPOVER = '[role="dialog"][aria-modal="true"], .pd-modemenu, .pd-dg-legend';
const INSIDE_POPOVER = '[role="dialog"], [role="menu"], dialog[open], details[open]';

/** True when a dialog or a popover has the keyboard: the focus is inside one, or a modal or a menu is open. */
export const popoverOwnsKeys = (target: EventTarget | null): boolean =>
  (target instanceof Element && !!target.closest(INSIDE_POPOVER)) || !!document.querySelector(OPEN_POPOVER);
