import { Icon } from './Icon';
import type { IconName } from './Icon';
import type { PlantColour } from './plant';
import { colourOf } from './plant';

/**
 * The big mark at the top of a state screen (failed, sent): an icon in a 72px circle. Danger for what failed; a plant
 * colour for a happy ending.
 */
export const StateMark = ({ icon, tone = 'danger' }: { icon: IconName; tone?: 'danger' | PlantColour }) => (
  <span
    aria-hidden
    style={{
      display: 'grid',
      placeItems: 'center',
      width: 72,
      height: 72,
      borderRadius: 'var(--radius-pill)',
      background: tone === 'danger' ? 'var(--color-danger-soft)' : colourOf(tone),
      color: tone === 'danger' ? 'var(--color-danger)' : 'var(--color-ink)',
    }}
  >
    <Icon name={icon} size={32} />
  </span>
);
