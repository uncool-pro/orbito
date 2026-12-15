import type { PlantLook } from '../atoms/plant';
import { PlantThumb } from './PlantThumb';

/**
 * The plants of one place, as overlapping round thumbs (32px, a ring of the ground between them). Up to four. `slots`
 * keeps the same width in every row of a list, so the names after it line up.
 */
export const PlantStack = ({ plants, slots }: { plants: { name: string; look: PlantLook }[]; slots?: number }) => {
  const shown = plants.slice(0, 4);
  const room = Math.max(slots ?? shown.length, shown.length);

  return (
    <span
      aria-label={plants.map((p) => p.name).join(', ')}
      style={{ display: 'flex', flex: 'none', width: 32 + (room - 1) * 20 }}
    >
      {shown.map((p, i) => (
        <span
          key={p.name}
          style={{
            display: 'flex',
            marginLeft: i ? 'calc(var(--space-3) * -1)' : 0,
            borderRadius: 'var(--radius-pill)',
            boxShadow: '0 0 0 2px var(--color-surface)',
          }}
        >
          <PlantThumb look={p.look} name={p.name} size={32} round />
        </span>
      ))}
    </span>
  );
};
