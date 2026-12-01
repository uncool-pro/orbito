/**
 * The bottom strip of a phone with the home indicator bar (34px high, the bar 134×5). The status bar at the top comes
 * from Orbito's DeviceScreen; this is its counterpart at the bottom. Bars put it under their content; a screen without
 * a bar gets it from the PhoneScreen template.
 */
export const HomeIndicator = () => (
  <div
    aria-hidden
    style={{
      height: 'var(--size-home-area)',
      display: 'flex',
      alignItems: 'flex-end',
      justifyContent: 'center',
      paddingBottom: 'var(--space-2)',
      boxSizing: 'border-box',
      pointerEvents: 'none',
    }}
  >
    <span
      style={{
        width: 'var(--size-home-indicator)',
        height: 5,
        borderRadius: 'var(--radius-pill)',
        background: 'var(--color-ink)',
      }}
    />
  </div>
);
