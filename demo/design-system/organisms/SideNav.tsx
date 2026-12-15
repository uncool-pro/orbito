import { Avatar } from '../atoms/Avatar';
import { Text } from '../atoms/Text';
import { NavItem } from '../molecules/NavItem';

export type AdminSection = 'dashboard' | 'catalogue';

/**
 * The admin's side navigation: the Leafy wordmark, the sections (the current one is not a link) and who is signed in.
 * It stays in place while the page scrolls.
 */
export const SideNav = ({ current, attention }: { current: AdminSection; attention?: string }) => (
  <nav
    aria-label="Admin"
    style={{
      width: 'var(--size-sidenav)',
      height: '100%',
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      gap: 'var(--space-6)',
      padding: 'var(--space-6) var(--space-4)',
      background: 'var(--color-surface-sunken)',
      boxShadow: 'inset -1px 0 0 var(--color-line)',
    }}
  >
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--space-2)', padding: '0 var(--space-3)' }}>
      <Text variant="title">Leafy</Text>
      <Text variant="label" tone="muted">
        Admin
      </Text>
    </div>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
      <NavItem icon="layout-grid" label="Dashboard" current={current === 'dashboard'} to="admin-dashboard" />
      <NavItem
        icon="book-open"
        label="Plant catalogue"
        count={attention}
        current={current === 'catalogue'}
        to="admin-catalog"
      />
      <NavItem icon="users" label="Users" />
      <NavItem icon="bell" label="Reminders" />
    </div>
    <div
      style={{
        marginTop: 'auto',
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-3)',
        padding: 'var(--space-3)',
        borderRadius: 'var(--radius-md)',
        boxShadow: 'inset 0 0 0 1px var(--color-line)',
      }}
    >
      <Avatar initials="SL" colour="lilac" />
      <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <Text variant="heading" truncate>
          Sam Lee
        </Text>
        <Text variant="label" tone="muted">
          Catalogue editor
        </Text>
      </div>
    </div>
  </nav>
);
