import { Icon } from '../atoms/Icon';
import type { IconName } from '../atoms/Icon';
import { Text } from '../atoms/Text';

/** One fact about a plant on a white card: what it is (label) and its value ("Light / Bright, indirect"). */
export const Fact = ({ icon, label, value }: { icon: IconName; label: string; value: string }) => (
  <div
    style={{
      flex: 1,
      minWidth: 0,
      display: 'flex',
      flexDirection: 'column',
      gap: 'var(--space-1)',
      padding: 'var(--space-4)',
      borderRadius: 'var(--radius-md)',
      background: 'var(--color-surface)',
    }}
  >
    <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)', color: 'var(--color-ink-muted)' }}>
      <Icon name={icon} size={16} />
      <Text variant="label" tone="muted">
        {label}
      </Text>
    </span>
    <Text variant="heading">{value}</Text>
  </div>
);
