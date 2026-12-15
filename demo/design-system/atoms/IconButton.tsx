import { useLinkProps } from '@uncool-pro/orbito-runtime';
import type { LinkTarget } from '@uncool-pro/orbito-runtime';

import { Icon } from './Icon';
import type { IconName } from './Icon';

export type IconButtonLook = 'plain' | 'tinted' | 'filled';

const looks: Record<IconButtonLook, { background: string; color: string }> = {
  plain: { background: 'transparent', color: 'var(--color-ink)' },
  tinted: { background: 'var(--color-ink-veil)', color: 'var(--color-ink)' },
  filled: { background: 'var(--color-ink)', color: 'var(--color-ink-inverse)' },
};

type IconButtonProps = LinkTarget & { icon: IconName; label: string; look?: IconButtonLook };

/**
 * An icon on its own as a button: back, search, add. Always a 44×44 circle (the touch target) and always with a label
 * for screen readers. `tinted` reads on the ground and on plant colours alike; `filled` (ink) is the main action of a bar.
 */
export const IconButton = ({ icon, label, look = 'tinted', ...link }: IconButtonProps) => {
  const linkProps = useLinkProps(link);

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      style={{
        display: 'inline-grid',
        placeItems: 'center',
        width: 'var(--size-touch)',
        height: 'var(--size-touch)',
        flex: 'none',
        padding: 0,
        border: 0,
        borderRadius: 'var(--radius-pill)',
        cursor: 'pointer',
        ...looks[look],
      }}
      {...linkProps}
    >
      <Icon name={icon} size={22} />
    </button>
  );
};
