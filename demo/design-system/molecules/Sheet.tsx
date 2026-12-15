import type { ReactNode } from 'react';

/**
 * The off-white sheet that rises over a coloured hero and holds the rest of a plant's screen. Rounded on top, it runs
 * to the bottom of the screen.
 */
export const Sheet = ({ children }: { children: ReactNode }) => (
  <div
    style={{
      position: 'relative',
      zIndex: 1,
      display: 'flex',
      flexDirection: 'column',
      gap: 'var(--space-6)',
      // it rises over the hero by its own corner radius, so the colour shows around the rounded corners
      marginTop: 'calc(var(--radius-xl) * -1)',
      padding: 'var(--space-6) var(--space-4) var(--space-7)',
      borderRadius: 'var(--radius-xl) var(--radius-xl) 0 0',
      background: 'var(--color-bg)',
    }}
  >
    {children}
  </div>
);
