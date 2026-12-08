import { Icon } from '../atoms/Icon';
import type { PlantColour } from '../atoms/plant';
import { colourOf, plantColours } from '../atoms/plant';
import { Text } from '../atoms/Text';

/**
 * Picks the plant's own colour out of the six. Each swatch is a 44×44 target; the chosen one carries a check and an
 * ink ring.
 */
export const ColourPicker = ({ label, value }: { label: string; value: PlantColour }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
    <Text variant="label" tone="muted">
      {label}
    </Text>
    <div role="radiogroup" aria-label={label} style={{ display: 'flex', justifyContent: 'space-between' }}>
      {plantColours.map((c) => (
        <span
          key={c}
          role="radio"
          aria-checked={c === value}
          aria-label={c}
          style={{
            display: 'grid',
            placeItems: 'center',
            width: 'var(--size-touch)',
            height: 'var(--size-touch)',
            borderRadius: 'var(--radius-pill)',
            background: colourOf(c),
            color: 'var(--color-ink)',
            boxShadow: c === value ? '0 0 0 2px var(--color-bg), 0 0 0 4px var(--color-ink)' : undefined,
          }}
        >
          {c === value && <Icon name="check" size={20} />}
        </span>
      ))}
    </div>
  </div>
);
