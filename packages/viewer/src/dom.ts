/**
 * True when a key press belongs to something the person is typing in (a field, a dropdown, editable text): shortcuts of
 * the board and of the shell leave those keys alone.
 */
export const isTextField = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** The name of the modifier key on this computer, for a hint: ⌘ on a Mac, Ctrl elsewhere. */
export const modKeyName = (): string =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
