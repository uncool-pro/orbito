import type { ReactNode } from 'react';

import { Icon } from './Icon';
import type { IconName } from './Icon';

export type BadgeTone = 'ink' | 'veil' | 'quiet' | 'danger';

const tones: Record<BadgeTone, { background: string; color: string }> = {
  ink: { background: 'var(--color-ink)', color: 'var(--color-ink-inverse)' },
  veil: { background: 'var(--color-veil)', color: 'var(--color-ink)' },
  quiet: { background: 'var(--color-surface-sunken)', color: 'var(--color-ink)' },
  danger: { background: 'var(--color-danger-soft)', color: 'var(--color-danger)' },
};

/**
 * A short status in a pill. Ink says "do it today" (it is the only loud mark in the app); veil sits on a plant colour;
 * quiet sits on the ground; danger says something is missing or failed. Not pressable.
 */
export const Badge = ({ tone = 'ink', icon, children }: { tone?: BadgeTone; icon?: IconName; children: ReactNode }) => (
  <span
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 'var(--space-1)',
      height: 26,
      padding: '0 var(--space-3)',
      borderRadius: 'var(--radius-pill)',
      font: 'var(--text-label)',
      whiteSpace: 'nowrap',
      ...tones[tone],
    }}
  >
    {icon && <Icon name={icon} size={14} />}
    {children}
  </span>
);
