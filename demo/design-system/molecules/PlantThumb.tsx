import { Icon } from '../atoms/Icon';
import type { PlantLook } from '../atoms/plant';
import { colourOf } from '../atoms/plant';
import { PlantPhoto } from '../atoms/PlantPhoto';

/**
 * A plant at a glance, in a row or a table: its colour with its photo. A blended photo fills the square; a framed one
 * sits inside it with a thin coloured edge; a plant without a photo shows the leaf on its colour.
 */
export const PlantThumb = ({
  look,
  name,
  size = 48,
  round = false,
}: {
  look: PlantLook;
  /** The plant's name, as the photo's alt text. */
  name: string;
  size?: 32 | 40 | 48 | 56;
  /** A circle instead of a rounded square (stacks of plants in a room). */
  round?: boolean;
}) => {
  const framed = look.photo && look.fit === 'frame';

  return (
    <span
      style={{
        flex: 'none',
        display: 'grid',
        placeItems: 'center',
        width: size,
        height: size,
        boxSizing: 'border-box',
        padding: framed ? (round ? 'var(--space-half)' : 'var(--space-1)') : 0,
        overflow: 'hidden',
        isolation: 'isolate',
        borderRadius: round ? 'var(--radius-pill)' : size >= 48 ? 'var(--radius-sm)' : 'var(--radius-xs)',
        background: colourOf(look.colour),
        color: 'var(--color-ink-muted)',
      }}
    >
      {look.photo ? (
        <PlantPhoto
          look={look}
          alt={name}
          radius={round ? 'pill' : 'xs'}
          focus={look.thumb?.focus}
          zoom={look.thumb?.zoom}
        />
      ) : (
        <Icon name="leaf" size={Math.round(size * 0.45)} label={name} />
      )}
    </span>
  );
};
