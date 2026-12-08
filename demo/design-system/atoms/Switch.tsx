/**
 * An on/off switch in the iOS proportions (51×31). In a mockup it shows a state; the row it sits in carries the label.
 * Ink when on, a light track when off.
 */
export const Switch = ({ on, label }: { on: boolean; label: string }) => (
  <span
    role="switch"
    aria-checked={on}
    aria-label={label}
    style={{
      position: 'relative',
      flex: 'none',
      width: 51,
      height: 31,
      borderRadius: 'var(--radius-pill)',
      background: on ? 'var(--color-ink)' : 'var(--color-line-strong)',
      transition: 'background var(--motion-fast) var(--ease-out)',
    }}
  >
    <span
      style={{
        position: 'absolute',
        top: 2,
        left: on ? 22 : 2,
        width: 27,
        height: 27,
        borderRadius: 'var(--radius-pill)',
        background: 'var(--color-surface)',
        boxShadow: 'var(--shadow-raised)',
        transition: 'left var(--motion-fast) var(--ease-out)',
      }}
    />
  </span>
);
