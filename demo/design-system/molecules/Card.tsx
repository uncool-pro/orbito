import type { ReactNode } from 'react';

import { Text } from '../atoms/Text';

/**
 * A white card on a web page: an optional title with an action next to it, then its content. `flush` lets a table or a
 * list run to the card's edges.
 */
export const Card = ({
  title,
  subtitle,
  action,
  flush = false,
  children,
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  flush?: boolean;
  children: ReactNode;
}) => (
  <section
    style={{
      display: 'flex',
      flexDirection: 'column',
      minWidth: 0,
      borderRadius: 'var(--radius-lg)',
      background: 'var(--color-surface)',
      boxShadow: 'inset 0 0 0 1px var(--color-line)',
      overflow: 'hidden',
    }}
  >
    {title && (
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-4)',
          padding: 'var(--space-5) var(--space-6) var(--space-4)',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-half)' }}>
          <Text variant="title">{title}</Text>
          {subtitle && (
            <Text variant="label" tone="muted">
              {subtitle}
            </Text>
          )}
        </div>
        {action}
      </header>
    )}
    <div style={{ padding: flush ? 0 : title ? '0 var(--space-6) var(--space-6)' : 'var(--space-6)' }}>{children}</div>
  </section>
);
