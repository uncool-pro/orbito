import type { ReactNode } from 'react';

import { HomeIndicator } from '../atoms/HomeIndicator';

/**
 * The bottom of a task screen: its main button (and at most one more) at a normal 52px, with the screen margins
 * around it and the home indicator below. `bar` gives it the translucent ground for screens whose content scrolls
 * under it; `none` lets it sit straight on a plant colour or on a short screen.
 */
export const ActionBar = ({ ground = 'bar', children }: { ground?: 'bar' | 'none'; children: ReactNode }) => (
  <div
    style={{
      background: ground === 'bar' ? 'var(--color-bar)' : 'transparent',
      backdropFilter: ground === 'bar' ? 'var(--effect-bar-blur)' : undefined,
      WebkitBackdropFilter: ground === 'bar' ? 'var(--effect-bar-blur)' : undefined,
      boxShadow: ground === 'bar' ? 'inset 0 1px 0 var(--color-line)' : undefined,
    }}
  >
    <div style={{ display: 'flex', gap: 'var(--space-2)', padding: 'var(--space-3) var(--space-4) var(--space-1)' }}>
      {children}
    </div>
    <HomeIndicator />
  </div>
);
