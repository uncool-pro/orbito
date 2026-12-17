import { type MouseEvent, type ReactNode, useRef, useState } from 'react';
import { useT } from '../../i18n';
import { Icon } from '../icons';

/**
 * The notes for the person's AI, at the bottom of a right panel: one folded line with their number (red when one of
 * them breaks something), and inside a short note, a button that copies them as plain text and the lines themselves.
 * Nothing here asks for a person's decision, so it never opens by itself (see `notesText.ts`). A browser that refuses
 * to copy gets the same text in a field, selected, to copy by hand. Give it a `key` per page: what it says about the
 * last copy belongs to that page's notes.
 */
export const AiNotes = ({
  count,
  broken = false,
  text,
  children,
}: {
  count: number;
  broken?: boolean;
  text: () => string;
  children: ReactNode;
}) => {
  const t = useT();
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  const [manual, setManual] = useState('');
  const fold = useRef<HTMLDetailsElement>(null);

  if (count === 0) return null;

  const copy = (e: MouseEvent) => {
    // a button in the summary: copying never opens or closes the fold
    e.preventDefault();
    const value = text();
    const failed = () => {
      setManual(value);
      setCopied('no');
      if (fold.current) fold.current.open = true;
    };

    // the Clipboard API first; a browser that refuses it (no permission, an embedded view) still copies a selection
    (navigator.clipboard?.writeText(value) ?? Promise.reject()).then(
      () => setCopied('yes'),
      () => (copySelection(value) ? setCopied('yes') : failed()),
    );
  };

  return (
    <details ref={fold} className="pd-ainotes" data-pd-ui>
      <summary>
        {t.aiNotes} <span className={`pd-count${broken ? ' is-error' : ''}`}>{count}</span>
        <button type="button" className="pd-ainotes__copy" onClick={copy} title={t.aiNotesCopyTip}>
          <Icon name={copied === 'yes' ? 'check' : 'copy'} size={12} />
          {copied === 'yes' ? t.aiNotesCopied : copied === 'no' ? t.aiNotesCopyFailed : t.aiNotesCopy}
        </button>
      </summary>
      <p className="pd-muted">{t.aiNotesNote}</p>
      {copied === 'no' && (
        <textarea
          className="pd-ainotes__manual"
          readOnly
          rows={6}
          value={manual}
          aria-label={t.aiNotesCopyTip}
          ref={(el) => el?.select()}
        />
      )}
      {children}
    </details>
  );
};

/** Copies text through a selection, for a browser that refuses the Clipboard API: a hidden field, selected, copied. */
const copySelection = (value: string): boolean => {
  const field = document.createElement('textarea');
  // the button keeps the focus: selecting the field takes it away, so it goes back once the field is gone
  const before = document.activeElement as HTMLElement | null;

  field.value = value;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.append(field);
  field.select();
  try {
    // execCommand is old, but it is the only way left when the Clipboard API is refused
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    before?.focus();
  }
};
