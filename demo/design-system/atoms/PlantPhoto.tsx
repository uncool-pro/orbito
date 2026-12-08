import type { PlantLook } from './plant';

/**
 * A plant's photo, filling the box it is put in. Blended photos are multiplied into the plant colour behind them, with
 * a lift that turns their light background white, so only the plant stays; framed photos keep their room and get
 * rounded corners. Which one a photo gets is decided once, in the plant's look.
 */
export const PlantPhoto = ({
  look,
  alt,
  radius = 'md',
  focus,
  zoom = 1,
}: {
  look: PlantLook;
  alt: string;
  /** Corner radius of a framed photo. */
  radius?: 'xs' | 'md' | 'pill';
  /** Overrides the look's focus (a square thumb crops differently from a tall tile). */
  focus?: string;
  /** Crops tighter around the focus point (small thumbs of a plant photographed from afar). */
  zoom?: number;
}) => {
  if (!look.photo) return null;
  const blend = look.fit !== 'frame';
  const at = focus ?? look.focus ?? '50% 50%';

  return (
    // no stacking context here (no z-index, opacity or transform on the box): a blended photo must reach the colour
    <div
      style={{
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        borderRadius: blend ? 0 : `var(--radius-${radius})`,
      }}
    >
      <img
        src={look.photo}
        alt={alt}
        draggable={false}
        decoding="async"
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: at,
          transform: zoom === 1 ? undefined : `scale(${zoom})`,
          transformOrigin: at,
          mixBlendMode: blend ? 'multiply' : undefined,
          filter: blend ? 'var(--effect-photo-blend)' : undefined,
          userSelect: 'none',
        }}
      />
    </div>
  );
};
