import { useLinkProps } from '@uncool-pro/orbito-runtime';
import type { LinkTarget } from '@uncool-pro/orbito-runtime';

import { Icon } from '../atoms/Icon';
import type { IconName } from '../atoms/Icon';
import { Text } from '../atoms/Text';

type NavItemProps = LinkTarget & { icon: IconName; label: string; count?: string; current?: boolean };

/**
 * An item of the web side navigation, 44px high. The current page is white and bold and is not a link (no arrow from a
 * page to itself on the board).
 */
export const NavItem = ({ icon, label, count, current = false, ...link }: NavItemProps) => {
  const linkProps = useLinkProps(current ? {} : link);
  const pressable = !current && !!(link.to || link.back);

  return (
    <div
      role="link"
      aria-current={current ? 'page' : undefined}
      tabIndex={pressable ? 0 : undefined}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-3)',
        height: 'var(--size-touch)',
        padding: '0 var(--space-3)',
        borderRadius: 'var(--radius-sm)',
        background: current ? 'var(--color-surface)' : 'transparent',
        boxShadow: current ? 'inset 0 0 0 1px var(--color-line)' : undefined,
        color: current ? 'var(--color-ink)' : 'var(--color-ink-muted)',
        cursor: pressable ? 'pointer' : undefined,
      }}
      {...linkProps}
    >
      <Icon name={icon} size={20} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <Text variant={current ? 'heading' : 'body'} tone={current ? 'default' : 'muted'} as="span" truncate>
          {label}
        </Text>
      </span>
      {count && (
        <Text variant="label" tone="muted">
          {count}
        </Text>
      )}
    </div>
  );
};
