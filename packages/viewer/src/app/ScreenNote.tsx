import { parseScreenNote } from '@uncool-pro/orbito-core';
import type { NoteBlock, NoteRun } from '@uncool-pro/orbito-core';
import { useMemo, useState } from 'react';

import { useT } from '../i18n';
import { recall, remember } from '../remembered';
import { useViewer } from './context';
import { Icon } from './icons';

const OPEN_KEY = 'pd.screenNote';

type Group = { kind: 'p'; block: NoteBlock } | { kind: 'ul'; items: NoteBlock[] };

/** Paragraphs as they are, list items next to each other in one list. */
const groupsOf = (blocks: NoteBlock[]): Group[] =>
  blocks.reduce<Group[]>((out, b) => {
    const last = out[out.length - 1];

    if (b.kind === 'li' && last?.kind === 'ul') last.items.push(b);
    else out.push(b.kind === 'li' ? { kind: 'ul', items: [b] } : { kind: 'p', block: b });

    return out;
  }, []);

const Runs = ({ runs }: { runs: NoteRun[] }) => (
  <>
    {runs.map((r, i) =>
      // biome-ignore lint/suspicious/noArrayIndexKey: the runs of one line, in their order, never reordered
      r.bold ? <b key={i}>{r.text}</b> : <span key={i}>{r.text}</span>,
    )}
  </>
);

/**
 * Whether the note is open: it stays open while the person clicks through the prototype (each screen remounts the
 * view), and on this computer until they close it.
 */
export const useScreenNoteOpen = () => {
  const [open, setOpen] = useState(() => recall(OPEN_KEY) === '1');

  return {
    open,
    toggle: (to = !open) => {
      setOpen(to);
      remember(OPEN_KEY, to ? '1' : '0');
    },
  };
};

/** The button above a screen in the prototype that opens its note; only on a screen that has one. */
export const ScreenNoteToggle = ({ screen, open, onClick }: { screen: string; open: boolean; onClick: () => void }) => {
  const t = useT();
  const { notes } = useViewer();

  if (!notes[screen]) return null;

  return (
    <button type="button" className="pd-notetoggle" aria-pressed={open} onClick={onClick} data-pd-note-toggle>
      <Icon name="info" size={14} />
      {t.screenNote}
    </button>
  );
};

/**
 * The note next to a screen (`<id>.why.md`): what the sources say, why the screen is so, what to say about it. Beside
 * the screen, outside it (never inside what the screen draws), for whoever presents the prototype.
 */
export const ScreenNote = ({ screen, onClose }: { screen: string; onClose: () => void }) => {
  const t = useT();
  const { notes, nameOf } = useViewer();
  const text = notes[screen];
  const sections = useMemo(() => (text ? parseScreenNote(text) : []), [text]);

  return (
    <aside className="pd-note" data-pd-ui data-pd-note={screen} aria-label={t.screenNote}>
      <header>
        <Icon name="info" size={16} />
        <b>{nameOf(screen)}</b>
        <button type="button" className="pd-iconbtn pd-iconbtn--sm" aria-label={t.closeScreenNote} onClick={onClose}>
          <Icon name="x" size={14} />
        </button>
      </header>
      <div className="pd-note__body">
        {sections.length === 0 && <p className="pd-note__none">{t.screenNoteNone}</p>}
        {sections.map((s, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the sections of one note, in their order
          <section key={i}>
            {s.title && <h3>{s.title}</h3>}
            {groupsOf(s.blocks).map((g, j) =>
              g.kind === 'ul' ? (
                // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one section, in their order
                <ul key={j}>
                  {g.items.map((b, k) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: list items in their order
                    <li key={k}>
                      <Runs runs={b.runs} />
                    </li>
                  ))}
                </ul>
              ) : (
                // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one section, in their order
                <p key={j}>
                  <Runs runs={g.block.runs} />
                </p>
              ),
            )}
          </section>
        ))}
      </div>
    </aside>
  );
};
