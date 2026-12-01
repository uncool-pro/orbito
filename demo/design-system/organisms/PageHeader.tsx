import type { ReactNode } from 'react';

import { Text } from '../atoms/Text';

/**
 * The head of a web page: an optional way back above, the page title in headline type with a line under it, and the
 * page's actions on the right.
 */
export const PageHeader = ({
  title,
  subtitle,
  back,
  actions,
}: {
  title: string;
  subtitle?: string;
  /** A small button above the title that leads back (e.g. to the dashboard). */
  back?: ReactNode;
  actions?: ReactNode;
}) => (
  <header style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
    {back && <div style={{ display: 'flex' }}>{back}</div>}
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 'var(--space-6)' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', minWidth: 0 }}>
        <Text variant="headline">{title}</Text>
        {subtitle && <Text tone="muted">{subtitle}</Text>}
      </div>
      {actions && <div style={{ display: 'flex', gap: 'var(--space-2)', flex: 'none' }}>{actions}</div>}
    </div>
  </header>
);
