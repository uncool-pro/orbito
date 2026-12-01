import type { ReactNode } from 'react';

import { IconButton } from '../atoms/IconButton';
import { Text } from '../atoms/Text';

type AppBarProps = {
  title?: string;
  /** A tab root: the title is the big headline on the left. */
  large?: boolean;
  /** A nested screen: a 44×44 back button on the left. */
  back?: boolean;
  /** Up to two icon buttons (or one tonal button) on the right. */
  actions?: ReactNode;
};

/**
 * The top of a phone screen, under the status bar. Tab roots carry a big headline title with their actions; nested
 * screens a clear back button, a centred title and at most one action. It has no ground of its own: it sits on the
 * screen's ground, a plant colour included.
 */
export const AppBar = ({ title, large = false, back = false, actions }: AppBarProps) =>
  large ? (
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-2)',
        minHeight: 60,
        padding: 'var(--space-1) var(--space-4) var(--space-2)',
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>{title && <Text variant="headline">{title}</Text>}</div>
      {actions && <div style={{ display: 'flex', gap: 'var(--space-2)' }}>{actions}</div>}
    </header>
  ) : (
    <header
      style={{
        display: 'grid',
        gridTemplateColumns: '1fr auto 1fr',
        alignItems: 'center',
        gap: 'var(--space-2)',
        minHeight: 56,
        padding: '0 var(--space-3)',
      }}
    >
      <div style={{ display: 'flex' }}>{back && <IconButton icon="chevron-left" label="Back" back />}</div>
      <div style={{ minWidth: 0, maxWidth: 220 }}>
        {title && (
          <Text variant="heading" align="center" truncate>
            {title}
          </Text>
        )}
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>{actions}</div>
    </header>
  );
