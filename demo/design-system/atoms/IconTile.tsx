import { Icon } from './Icon';
import type { IconName } from './Icon';
import type { PlantColour } from './plant';
import { colourOf } from './plant';

/**
 * An icon on a small rounded square (40×40): the leading visual of a settings row. Quiet ground by default; a plant
 * colour only when the row is about that plant.
 */
export const IconTile = ({ icon, colour }: { icon: IconName; colour?: PlantColour }) => (
  <span
    aria-hidden
    style={{
      flex: 'none',
      display: 'grid',
      placeItems: 'center',
      width: 40,
      height: 40,
      borderRadius: 'var(--radius-sm)',
      background: colour ? colourOf(colour) : 'var(--color-surface-sunken)',
      color: 'var(--color-ink)',
    }}
  >
    <Icon name={icon} size={20} />
  </span>
);
