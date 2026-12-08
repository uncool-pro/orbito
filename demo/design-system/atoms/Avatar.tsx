import type { PlantColour } from './plant';
import { colourOf } from './plant';

/** A person, by initials on a colour (Leafy has no profile photos in its mockups). 40px in rows, 64px on a profile. */
export const Avatar = ({
  initials,
  colour = 'sage',
  size = 40,
}: {
  initials: string;
  colour?: PlantColour;
  size?: 40 | 64;
}) => (
  <span
    aria-hidden
    style={{
      flex: 'none',
      display: 'grid',
      placeItems: 'center',
      width: size,
      height: size,
      borderRadius: 'var(--radius-pill)',
      background: colourOf(colour),
      color: 'var(--color-ink)',
      font: size === 64 ? 'var(--text-title)' : 'var(--text-label)',
      letterSpacing: 'var(--tracking-snug)',
    }}
  >
    {initials}
  </span>
);
