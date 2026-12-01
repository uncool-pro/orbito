import { useLinkProps } from '@uncool-pro/orbito-runtime';

import { HomeIndicator } from '../atoms/HomeIndicator';
import { Icon } from '../atoms/Icon';
import type { IconName } from '../atoms/Icon';
import { Text } from '../atoms/Text';

export type TabKey = 'plants' | 'schedule' | 'profile';

const tabs: { key: TabKey; label: string; icon: IconName; to: string }[] = [
  { key: 'plants', label: 'Plants', icon: 'leaf', to: 'plant-list' },
  { key: 'schedule', label: 'Schedule', icon: 'calendar', to: 'schedule' },
  { key: 'profile', label: 'Profile', icon: 'user', to: 'profile' },
];

const Tab = ({ tab, current }: { tab: (typeof tabs)[number]; current: boolean }) => {
  const linkProps = useLinkProps(current ? {} : { to: tab.to });

  return (
    <div
      role="tab"
      aria-selected={current}
      aria-label={tab.label}
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 'var(--space-1)',
        minHeight: 52,
        paddingTop: 'var(--space-2)',
        boxSizing: 'border-box',
        color: current ? 'var(--color-ink)' : 'var(--color-ink-muted)',
        cursor: current ? undefined : 'pointer',
      }}
      {...linkProps}
    >
      <Icon name={tab.icon} />
      <Text variant="caption" tone={current ? 'default' : 'muted'}>
        {tab.label}
      </Text>
    </div>
  );
};

/**
 * The app's three sections, at the bottom of the tab root screens, the iOS way: a translucent bar the list scrolls
 * under, a hairline on top, the home indicator below. The current tab is ink and is not a link (no arrow from a screen
 * to itself on the board).
 */
export const TabBar = ({ current }: { current: TabKey }) => (
  <div
    style={{
      background: 'var(--color-bar)',
      backdropFilter: 'var(--effect-bar-blur)',
      WebkitBackdropFilter: 'var(--effect-bar-blur)',
      boxShadow: 'inset 0 1px 0 var(--color-line)',
    }}
  >
    <nav role="tablist" style={{ display: 'flex', padding: '0 var(--space-4)' }}>
      {tabs.map((t) => (
        <Tab key={t.key} tab={t} current={t.key === current} />
      ))}
    </nav>
    <HomeIndicator />
  </div>
);
