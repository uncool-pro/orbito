import type { CSSProperties, ElementType, ReactNode } from 'react';

export type TextVariant =
  | 'display'
  | 'headline'
  | 'number'
  | 'title'
  | 'heading'
  | 'button'
  | 'body'
  | 'label'
  | 'caption';
export type TextTone = 'default' | 'muted' | 'inverse' | 'danger';

const tones: Record<TextTone, string> = {
  default: 'var(--color-ink)',
  muted: 'var(--color-ink-muted)',
  inverse: 'var(--color-ink-inverse)',
  danger: 'var(--color-danger)',
};
const tags: Record<TextVariant, ElementType> = {
  display: 'h1',
  headline: 'h1',
  number: 'span',
  title: 'h2',
  heading: 'h3',
  button: 'span',
  body: 'p',
  label: 'span',
  caption: 'span',
};
const tracking: Partial<Record<TextVariant, string>> = {
  display: 'var(--tracking-tight)',
  headline: 'var(--tracking-tight)',
  number: 'var(--tracking-tight)',
  title: 'var(--tracking-snug)',
  heading: 'var(--tracking-snug)',
  button: 'var(--tracking-snug)',
};
const blocky = new Set<TextVariant>(['display', 'headline', 'number', 'title', 'heading', 'body']);

type TextProps = {
  variant?: TextVariant;
  tone?: TextTone;
  /** Another element than the default for the variant (e.g. a `p` for a label that stands alone). */
  as?: ElementType;
  align?: 'start' | 'center';
  /** Cut to one line with an ellipsis (names in narrow tiles and table cells). */
  truncate?: boolean;
  children: ReactNode;
};

/**
 * All text in the product. Each variant is one type token; big variants are pulled together (tracking tokens) and
 * balanced over their lines.
 */
export const Text = ({ variant = 'body', tone = 'default', as, align, truncate, children }: TextProps) => {
  const Tag = as ?? tags[variant];
  const style: CSSProperties = {
    margin: 0,
    display: blocky.has(variant) ? 'block' : undefined,
    font: `var(--text-${variant})`,
    letterSpacing: tracking[variant],
    color: tones[tone],
    textAlign: align,
    textWrap: variant === 'display' || variant === 'headline' ? 'balance' : variant === 'body' ? 'pretty' : undefined,
    ...(truncate ? { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 } : {}),
  };

  return <Tag style={style}>{children}</Tag>;
};
