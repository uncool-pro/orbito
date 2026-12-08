import type { ReactNode } from 'react';

import type { PlantColour } from '../atoms/plant';
import { colourOf } from '../atoms/plant';
import { Text } from '../atoms/Text';

/**
 * One line of a ranking on a web page: what it is, its number, and a bar in the plant's own colour that shows the
 * number against the largest one. The number is always written; the bar only helps compare.
 */
export const BarRow = ({
  leading,
  label,
  detail,
  value,
  share,
  colour,
}: {
  leading?: ReactNode;
  label: string;
  detail?: string;
  value: string;
  /** 0–1: this value against the largest in the list. */
  share: number;
  colour: PlantColour;
}) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', minHeight: 'var(--size-row)' }}>
    {leading}
    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--space-3)' }}>
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--space-2)', minWidth: 0 }}>
          <Text variant="heading" truncate>
            {label}
          </Text>
          {detail && (
            <Text variant="label" tone="muted" truncate>
              {detail}
            </Text>
          )}
        </span>
        <Text variant="heading">{value}</Text>
      </div>
      <span
        aria-hidden
        style={{
          display: 'block',
          height: 8,
          borderRadius: 'var(--radius-pill)',
          background: 'var(--color-surface-sunken)',
          overflow: 'hidden',
        }}
      >
        <span
          style={{
            display: 'block',
            width: `${Math.round(Math.max(0, Math.min(1, share)) * 100)}%`,
            height: '100%',
            borderRadius: 'var(--radius-pill)',
            background: colourOf(colour),
            boxShadow: 'inset 0 0 0 1px var(--color-ink-veil)',
          }}
        />
      </span>
    </div>
  </div>
);
