import { useEffect, useRef, useState } from 'react';

import type { DiagramShow, FilterGroup } from '@uncool-pro/orbito-core';

import { Icon } from '../app/icons';
import { useT } from '../i18n';
import { Arrow } from '../notation/Notation';

const GROUPS: FilterGroup[] = ['states', 'loops', 'errors', 'other'];

/**
 * What the diagram shows: the main paths are always there; each kind below comes and goes, and a hidden kind keeps its
 * count. At its end a small help button (page level) opens the key to the notation.
 */
export const FilterBar = ({
  show,
  counts,
  onToggle,
  legend = false,
}: {
  show: DiagramShow;
  counts: Record<FilterGroup, number>;
  onToggle: (g: FilterGroup) => void;
  legend?: boolean;
}) => {
  const t = useT();

  return (
    <div className="pd-dg-filter" data-pd-ui role="toolbar" aria-label={t.diagramShow}>
      <span className="pd-dg-filter__label">
        <Icon name="filter" size={14} />
        {t.diagramShow}
      </span>
      {GROUPS.map((g) => (
        <button key={g} type="button" aria-pressed={show[g]} data-filter={g} onClick={() => onToggle(g)}>
          {show[g] && <Icon name="check" size={14} />}
          {t.diagramGroups[g]}
          <small>{counts[g]}</small>
        </button>
      ))}
      {legend && <Help />}
    </div>
  );
};

/** The help button and the key it opens under the bar: closed at first, closed by Esc and by a click anywhere else. */
const Help = () => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // the key is spent on closing the key: it must not also clear the selection behind it
      e.stopPropagation();
      setOpen(false);
    };

    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', esc, true);

    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', esc, true);
    };
  }, [open]);

  return (
    <span className="pd-dg-help" ref={box}>
      <button
        type="button"
        data-help
        aria-expanded={open}
        aria-label={t.diagramHelp}
        title={t.diagramHowToRead}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="circle-help" size={16} />
      </button>
      {open && <Legend />}
    </span>
  );
};

/** A small key to the notation. */
const Legend = () => {
  const t = useT();
  const line = (dashed: boolean) => (
    <svg width={52} height={12} className="pd-dg-hue--teal pd-dg-legend__svg" aria-hidden="true">
      <Arrow
        pts={[
          { x: 5, y: 6 },
          { x: 48, y: 6 },
        ]}
        dashed={dashed}
      />
    </svg>
  );

  return (
    <div className="pd-dg-legend" data-pd-ui>
      <h4>{t.diagramHowToRead}</h4>
      <p>
        {line(false)}
        <span>{t.diagramNext}</span>
      </p>
      <p>
        {line(true)}
        <span>{t.diagramLeads}</span>
      </p>
      <p>
        <em className="pd-dg-legend__capsule">{t.tapCard}</em>
        <span>{t.diagramUserDoes}</span>
      </p>
    </div>
  );
};
