import type { DiagramShow, FilterGroup } from '@uncool-pro/orbito-core';

import { Icon } from '../app/icons';
import { useT } from '../i18n';
import { Arrow } from './Diagram';

const GROUPS: FilterGroup[] = ['states', 'loops', 'errors', 'other'];

/** What the diagram shows: the main paths are always there; each kind below comes and goes, and a hidden kind keeps its count. */
export const FilterBar = ({
  show,
  counts,
  onToggle,
}: {
  show: DiagramShow;
  counts: Record<FilterGroup, number>;
  onToggle: (g: FilterGroup) => void;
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
          {show[g] && <Icon name="check" size={13} />}
          {t.diagramGroups[g]}
          <small>{counts[g]}</small>
        </button>
      ))}
    </div>
  );
};

/** A small key to the notation, for the first look at a page. */
export const Legend = () => {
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
        <em className="pd-dg-legend__capsule">Tap a card</em>
        <span>{t.diagramUserDoes}</span>
      </p>
    </div>
  );
};
