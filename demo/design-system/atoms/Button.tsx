import type { CSSProperties, ReactNode } from 'react';
import { useLinkProps } from '@uncool-pro/orbito-runtime';
import type { LinkTarget } from '@uncool-pro/orbito-runtime';

import { Icon } from './Icon';
import type { IconName } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'tonal' | 'ghost';

const looks: Record<ButtonVariant, CSSProperties> = {
  primary: { background: 'var(--color-ink)', color: 'var(--color-ink-inverse)' },
  secondary: {
    background: 'var(--color-surface)',
    color: 'var(--color-ink)',
    boxShadow: 'inset 0 0 0 1px var(--color-line-strong)',
  },
  tonal: { background: 'var(--color-veil)', color: 'var(--color-ink)' },
  ghost: { background: 'transparent', color: 'var(--color-ink)' },
};

type ButtonProps = LinkTarget & {
  variant?: ButtonVariant;
  /** `md` (52px): the main button of a phone screen. `sm` (44px, the touch target): in a bar and on web pages. */
  size?: 'md' | 'sm';
  icon?: IconName;
  /** Takes the whole width of its row (bottom action bars). */
  full?: boolean;
  disabled?: boolean;
  children: ReactNode;
};

/**
 * The only labelled button. Ink is the main action, one per screen area; secondary sits next to it; tonal is for a
 * button on a plant colour; ghost for a quiet way out. Pass `to` / `back` to make it a prototype link.
 */
export const Button = ({ variant = 'primary', size = 'md', icon, full, disabled, children, ...link }: ButtonProps) => {
  const linkProps = useLinkProps(disabled ? {} : link);

  return (
    <button
      type="button"
      disabled={disabled}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--space-2)',
        flex: full ? '1 1 0' : 'none',
        width: full ? '100%' : undefined,
        minWidth: 0,
        height: size === 'md' ? 'var(--size-control)' : 'var(--size-touch)',
        padding: size === 'md' ? '0 var(--space-6)' : '0 var(--space-4)',
        border: 0,
        borderRadius: size === 'md' ? 'var(--radius-md)' : 'var(--radius-pill)',
        font: 'var(--text-button)',
        letterSpacing: 'var(--tracking-snug)',
        whiteSpace: 'nowrap',
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.35 : 1,
        transition: 'opacity var(--motion-fast) var(--ease-out)',
        ...looks[variant],
      }}
      {...linkProps}
    >
      {icon && <Icon name={icon} size={20} />}
      {children}
    </button>
  );
};
