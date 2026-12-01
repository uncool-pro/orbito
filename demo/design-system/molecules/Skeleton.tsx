const Bar = ({ width, strong = false }: { width: string; strong?: boolean }) => (
  <i
    style={{
      display: 'block',
      width,
      height: strong ? 14 : 10,
      borderRadius: 'var(--radius-pill)',
      background: 'var(--color-skeleton)',
    }}
  />
);

/**
 * A stand-in for content that is not designed yet, in the look of the product (a white card with soft bars), so a
 * placeholder screen still reads as part of Leafy on the board.
 */
export const Skeleton = ({
  lines = 2,
  leading = false,
  tall = false,
}: {
  lines?: number;
  leading?: boolean;
  tall?: boolean;
}) => (
  <div
    aria-hidden
    style={{
      display: 'flex',
      alignItems: tall ? 'flex-start' : 'center',
      gap: 'var(--space-3)',
      padding: 'var(--space-4)',
      minHeight: tall ? 160 : undefined,
      borderRadius: 'var(--radius-lg)',
      background: 'var(--color-surface)',
      boxShadow: 'inset 0 0 0 1px var(--color-line)',
    }}
  >
    {leading && (
      <span
        style={{
          flex: 'none',
          width: 48,
          height: 48,
          borderRadius: 'var(--radius-sm)',
          background: 'var(--color-skeleton)',
        }}
      />
    )}
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      <Bar width="55%" strong />
      {Array.from({ length: Math.max(0, lines - 1) }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: placeholder bars, nothing else tells them apart
        <Bar key={i} width={i % 2 ? '62%' : '86%'} />
      ))}
    </div>
  </div>
);
