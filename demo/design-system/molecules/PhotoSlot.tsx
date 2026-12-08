import { Icon } from '../atoms/Icon';
import type { PlantColour } from '../atoms/plant';
import { colourOf } from '../atoms/plant';
import { Text } from '../atoms/Text';

/**
 * Where a new plant's photo goes, before there is one: a block in the colour picked for the plant, with a camera and
 * what to do. The whole slot is the target.
 */
export const PhotoSlot = ({ colour }: { colour: PlantColour }) => (
  <div
    role="button"
    tabIndex={0}
    aria-label="Add a photo"
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: 'var(--space-4)',
      padding: 'var(--space-4)',
      borderRadius: 'var(--radius-lg)',
      background: colourOf(colour),
      cursor: 'pointer',
    }}
  >
    <span
      style={{
        flex: 'none',
        display: 'grid',
        placeItems: 'center',
        width: 64,
        height: 64,
        borderRadius: 'var(--radius-md)',
        background: 'var(--color-veil)',
        color: 'var(--color-ink)',
      }}
    >
      <Icon name="camera" size={28} />
    </span>
    <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-half)' }}>
      <Text variant="heading">Add a photo</Text>
      <Text variant="label" tone="muted">
        On a light background it blends into the colour
      </Text>
    </span>
  </div>
);
