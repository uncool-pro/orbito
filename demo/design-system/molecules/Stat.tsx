import { Icon } from '../atoms/Icon';
import { Text } from '../atoms/Text';

export type StatGround = 'veil' | 'surface' | 'bg';

const grounds: Record<StatGround, string> = {
  veil: 'var(--color-veil)',
  surface: 'var(--color-surface)',
  bg: 'var(--color-bg)',
};

/**
 * A number that is the point, with what it means under it: "8 days / since the last watering". Veil on a plant
 * colour, surface or bg on the ground. An optional trend line for the admin.
 */
export const Stat = ({
  value,
  label,
  trend,
  ground = 'surface',
  outlined = false,
}: {
  value: string;
  label: string;
  /** A change, e.g. "+3.2% this week" (web). */
  trend?: string;
  ground?: StatGround;
  /** A hairline edge, for a white stat on a white-ish page. */
  outlined?: boolean;
}) => (
  <div
    style={{
      flex: 1,
      minWidth: 0,
      display: 'flex',
      flexDirection: 'column',
      gap: 'var(--space-1)',
      padding: 'var(--space-4)',
      borderRadius: 'var(--radius-md)',
      background: grounds[ground],
      boxShadow: outlined ? 'inset 0 0 0 1px var(--color-line)' : undefined,
    }}
  >
    <Text variant="number">{value}</Text>
    <Text variant="label" tone="muted">
      {label}
    </Text>
    {trend && (
      <span
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-1)',
          marginTop: 'var(--space-2)',
          color: 'var(--color-ink)',
        }}
      >
        <Icon name="trending-up" size={16} />
        <Text variant="label">{trend}</Text>
      </span>
    )}
  </div>
);
