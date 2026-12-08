/**
 * True when a key press belongs to something the person is typing in (a field, a dropdown, editable text): shortcuts of
 * the board and of the shell leave those keys alone.
 */
export const isTextField = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

const CONTROL =
  'button, a[href], input, select, textarea, summary, label, [contenteditable], [tabindex]:not([tabindex="-1"]), ' +
  '[role="button"], [role="switch"], [role="radio"], [role="checkbox"], [role="tab"], [role="link"], [role="option"], ' +
  '[role^="menuitem"]';

/** True when the target is a control (or inside one): a key such as Space belongs to it, not to the page around it. */
export const isControl = (target: EventTarget | null): boolean =>
  target instanceof Element && target !== document.body && !!target.closest(CONTROL);

/** The name of the modifier key on this computer, for a hint: ⌘ on a Mac, Ctrl elsewhere. */
export const modKeyName = (): string =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
