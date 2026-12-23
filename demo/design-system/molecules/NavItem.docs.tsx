import type { ReactNode } from 'react';
import { defineDocs } from '@uncool-pro/orbito-core';

import { NavItem } from './NavItem';

const Rail = ({ children }: { children: ReactNode }) => (
  <div
    style={{ padding: 'var(--space-3)', background: 'var(--color-surface-sunken)', borderRadius: 'var(--radius-lg)' }}
  >
    {children}
  </div>
);

export default defineDocs({
  component: 'NavItem',
  group: 'Navigation',
  description:
    'An item of the web side navigation: icon, label, an optional count. The current page is white and bold.',
  guidelines: {
    do: ['Use a count only when it asks for action (12 templates to fix), not for totals.'],
    dont: ["Don't make the current page a link."],
  },
  variants: [
    {
      name: 'Current',
      width: 240,
      render: () => (
        <Rail>
          <NavItem icon="layout-grid" label="Dashboard" current />
        </Rail>
      ),
    },
    {
      name: 'Link with a count',
      width: 240,
      render: () => (
        <Rail>
          <NavItem icon="book-open" label="Plant catalogue" count="12" to="admin-catalog" />
        </Rail>
      ),
    },
    {
      name: 'Not designed yet (no link)',
      width: 240,
      render: () => (
        <Rail>
          <NavItem icon="users" label="Users" />
        </Rail>
      ),
    },
  ],
});
