import { Icon } from '../atoms/Icon';
import type { IconName } from '../atoms/Icon';
import { Text } from '../atoms/Text';

type FieldProps = {
  label: string;
  value?: string;
  placeholder?: string;
  /** A short explanation under the field (where a suggested value comes from). */
  hint?: string;
  /** What is wrong, shown instead of the hint. */
  error?: string;
  /** The field has the cursor. */
  focused?: boolean;
  /** An icon at the end: chevron-down for a field that opens a picker. */
  trailing?: IconName;
};

/** The text cursor of a focused field: before the placeholder, after a value. */
const Caret = ({ on }: { on: boolean }) =>
  on ? (
    <span
      aria-hidden
      style={{
        display: 'inline-block',
        width: 2,
        height: '1.15em',
        margin: '0 var(--space-half)',
        verticalAlign: 'text-bottom',
        background: 'var(--color-ink)',
      }}
    />
  ) : null;

/** A labelled text field, 52px high. Static in mockups: it shows a value or a placeholder, and its state. */
export const Field = ({ label, value, placeholder, hint, error, focused, trailing }: FieldProps) => {
  const edge = error ? 'var(--color-danger)' : focused ? 'var(--color-ink)' : 'var(--color-line-strong)';

  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      <Text variant="label" tone="muted">
        {label}
      </Text>
      <span
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-2)',
          height: 'var(--size-control)',
          padding: '0 var(--space-4)',
          boxSizing: 'border-box',
          borderRadius: 'var(--radius-sm)',
          background: 'var(--color-surface)',
          boxShadow: `inset 0 0 0 ${focused || error ? 2 : 1}px ${edge}`,
          font: 'var(--text-body)',
          color: value ? 'var(--color-ink)' : 'var(--color-ink-muted)',
        }}
      >
        <span style={{ flex: 1, minWidth: 0 }}>
          {!value && <Caret on={!!focused} />}
          {value ?? placeholder}
          {value && <Caret on={!!focused} />}
        </span>
        {trailing && (
          <span style={{ display: 'flex', color: 'var(--color-ink-muted)' }}>
            <Icon name={trailing} size={20} />
          </span>
        )}
      </span>
      {(error || hint) && (
        <Text variant="label" tone={error ? 'danger' : 'muted'}>
          {error ?? hint}
        </Text>
      )}
    </label>
  );
};
