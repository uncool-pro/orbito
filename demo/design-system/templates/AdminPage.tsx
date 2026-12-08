import type { ReactNode } from 'react';
import { PageScreen } from '@uncool-pro/orbito-runtime';

import type { AdminSection } from '../organisms/SideNav';
import { SideNav } from '../organisms/SideNav';

/**
 * Every page of the Leafy admin (web): the side navigation stays in place, the page content scrolls next to it, centred
 * and at most size-page wide.
 */
export const AdminPage = ({
  current,
  attention,
  children,
}: {
  current: AdminSection;
  /** The count next to the catalogue in the navigation: templates that need work. */
  attention?: string;
  children: ReactNode;
}) => (
  <div style={{ color: 'var(--color-ink)' }}>
    <PageScreen background="var(--color-bg)" side={<SideNav current={current} attention={attention} />}>
      <main
        style={{
          maxWidth: 'var(--size-page)',
          margin: '0 auto',
          padding: 'var(--space-7) var(--space-7) var(--space-8)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-6)',
        }}
      >
        {children}
      </main>
    </PageScreen>
  </div>
);
