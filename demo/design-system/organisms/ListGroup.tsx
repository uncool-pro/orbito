import { Children } from 'react';
import type { ReactNode } from 'react';

import { Text } from '../atoms/Text';

/**
 * Rows that belong together on one white card, with hairlines between them (inset from the left, the iOS way) and an
 * optional small title above.
 */
export const ListGroup = ({ title, aside, children }: { title?: string; aside?: string; children: ReactNode }) => (
  <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
    {title && (
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          padding: '0 var(--space-1)',
        }}
      >
        <Text variant="label">{title}</Text>
        {aside && (
          <Text variant="label" tone="muted">
            {aside}
          </Text>
        )}
      </div>
    )}
    <div style={{ borderRadius: 'var(--radius-lg)', background: 'var(--color-surface)', overflow: 'hidden' }}>
      {Children.toArray(children).map((row, i) => (
        <div key={(row as { key?: string }).key ?? i} style={{ position: 'relative' }}>
          {i > 0 && (
            <span
              aria-hidden
              style={{
                position: 'absolute',
                top: 0,
                left: 'var(--space-4)',
                right: 0,
                height: 1,
                background: 'var(--color-line)',
              }}
            />
          )}
          {row}
        </div>
      ))}
    </div>
  </section>
);
