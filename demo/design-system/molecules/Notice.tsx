import type { ReactNode } from 'react';

import { Icon } from '../atoms/Icon';
import type { IconName } from '../atoms/Icon';
import { Text } from '../atoms/Text';

/**
 * A short message inside a screen: what happened or what is waiting, and what it means for the person. Neutral on a
 * white card; danger when something failed.
 */
export const Notice = ({
  icon,
  title,
  children,
  tone = 'neutral',
}: {
  icon: IconName;
  title: string;
  children?: ReactNode;
  tone?: 'neutral' | 'danger';
}) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'flex-start',
      gap: 'var(--space-3)',
      padding: 'var(--space-4)',
      borderRadius: 'var(--radius-lg)',
      background: 'var(--color-surface)',
      boxShadow: 'inset 0 0 0 1px var(--color-line)',
    }}
  >
    <span
      style={{
        flex: 'none',
        display: 'grid',
        placeItems: 'center',
        width: 40,
        height: 40,
        borderRadius: 'var(--radius-pill)',
        background: tone === 'danger' ? 'var(--color-danger-soft)' : 'var(--color-surface-sunken)',
        color: tone === 'danger' ? 'var(--color-danger)' : 'var(--color-ink)',
      }}
    >
      <Icon name={icon} size={20} />
    </span>
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-half)',
        minWidth: 0,
        paddingTop: 'var(--space-1)',
      }}
    >
      <Text variant="heading">{title}</Text>
      {children && (
        <Text variant="label" tone="muted">
          {children}
        </Text>
      )}
    </div>
  </div>
);
