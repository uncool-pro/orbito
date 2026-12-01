import { Text } from '../atoms/Text';

/**
 * One choice out of two to four named options, all visible at once (light: shade, indirect, sun). 44px high; the
 * chosen option is a white segment raised over the track.
 */
export const SegmentedControl = ({ label, options, value }: { label: string; options: string[]; value: string }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
    <Text variant="label" tone="muted">
      {label}
    </Text>
    <div
      role="radiogroup"
      aria-label={label}
      style={{
        display: 'flex',
        gap: 'var(--space-half)',
        height: 'var(--size-touch)',
        padding: 'var(--space-half)',
        boxSizing: 'border-box',
        borderRadius: 'var(--radius-sm)',
        background: 'var(--color-surface-sunken)',
      }}
    >
      {options.map((o) => (
        <span
          key={o}
          role="radio"
          aria-checked={o === value}
          style={{
            flex: 1,
            display: 'grid',
            placeItems: 'center',
            borderRadius: 'var(--radius-xs)',
            background: o === value ? 'var(--color-surface)' : 'transparent',
            boxShadow: o === value ? 'var(--shadow-raised)' : undefined,
          }}
        >
          <Text variant="label" tone={o === value ? 'default' : 'muted'}>
            {o}
          </Text>
        </span>
      ))}
    </div>
  </div>
);
