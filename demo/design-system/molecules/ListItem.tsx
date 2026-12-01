import type { ReactNode } from 'react';
import { useLinkProps } from '@uncool-pro/orbito-runtime';
import type { LinkTarget } from '@uncool-pro/orbito-runtime';

import { Icon } from '../atoms/Icon';
import { Text } from '../atoms/Text';

type ListItemProps = LinkTarget & {
  title: string;
  subtitle?: string;
  /** A thumb, an icon tile or an avatar. */
  leading?: ReactNode;
  /** A switch, a value or a badge at the end. */
  trailing?: ReactNode;
};

/**
 * A row of a list: leading visual, a name, an optional line under it and something at the end. At least 64px high.
 * When it opens another screen the whole row is the target and it ends with a chevron. It has no ground of its own:
 * it lives in a ListGroup.
 */
export const ListItem = ({ title, subtitle, leading, trailing, ...link }: ListItemProps) => {
  const linkProps = useLinkProps(link);
  const pressable = !!(link.to || link.back);

  return (
    <div
      role={pressable ? 'button' : undefined}
      tabIndex={pressable ? 0 : undefined}
      aria-label={pressable ? title : undefined}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-3)',
        minHeight: 'var(--size-row)',
        boxSizing: 'border-box',
        padding: 'var(--space-2) var(--space-4)',
        cursor: pressable ? 'pointer' : undefined,
      }}
      {...linkProps}
    >
      {leading}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--space-half)' }}>
        <Text variant="heading" truncate>
          {title}
        </Text>
        {subtitle && (
          <Text variant="label" tone="muted">
            {subtitle}
          </Text>
        )}
      </div>
      {trailing}
      {link.to && (
        <span style={{ color: 'var(--color-ink-muted)', display: 'flex' }}>
          <Icon name="chevron-right" size={20} />
        </span>
      )}
    </div>
  );
};
