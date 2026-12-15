import type { ReactNode } from 'react';

import type { PlantLook } from '../atoms/plant';
import { colourOf } from '../atoms/plant';
import { PlantPhoto } from '../atoms/PlantPhoto';
import { Text } from '../atoms/Text';

type ColourHeroProps = {
  look: PlantLook;
  /** The plant's name: the photo's alt text. */
  name: string;
  /** The statement, in display type: "Water today.", "Monstera". Use a line break for two lines. */
  headline: ReactNode;
  /** A line under the headline (latin name, what happened). */
  sub?: string;
  /** Right under the headline: a stat that belongs to the statement. */
  under?: ReactNode;
  /** Height of the hero; `screen` takes the whole screen, under the floating bottom bar too (a success screen). */
  height?: number | 'screen';
  /** How much of a blended photo's bottom (0–0.6) goes below the hero's edge: hides a pot or hands on a full screen. */
  crop?: number;
  /** Laid over the bottom of the hero, in front of the photo: stats. */
  children?: ReactNode;
};

// the photo box keeps the photos' 4:5 shape, so a photo is never cut at its sides: 68% of the hero's width at the top
// of a screen, the whole width on a screen of its own
const photoWidth = (screen: boolean) => (screen ? 1 : 0.68);
const PHOTO_SHAPE = 5 / 4;

/**
 * The top of a plant's own screen, on its colour (the screen's ground is the same colour): a display headline on the
 * left and the plant's photo rising from the bottom on the right. The photo blends into the colour, or sits framed
 * when its background is a room. A Sheet that follows overlaps its bottom with its rounded corners.
 */
export const ColourHero = ({ look, name, headline, sub, under, height = 320, crop = 0, children }: ColourHeroProps) => {
  const framed = look.fit === 'frame';
  const screen = height === 'screen';

  return (
    <div
      style={{
        position: 'relative',
        isolation: 'isolate',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-5)',
        // a whole screen also covers the strip under the floating bar (DeviceScreen gives its content that height)
        height: screen ? 'calc(100% + var(--pd-overlay-h, 0px))' : height,
        marginBottom: screen ? 'calc(var(--pd-overlay-h, 0px) * -1)' : undefined,
        boxSizing: 'border-box',
        padding: screen
          ? 'var(--space-3) var(--space-4) calc(var(--pd-overlay-h, 0px) + var(--space-5))'
          : 'var(--space-3) var(--space-4) calc(var(--space-5) + var(--radius-xl))',
        background: colourOf(look.colour),
      }}
    >
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-2)',
          maxWidth: '72%',
        }}
      >
        <Text variant="display">{headline}</Text>
        {sub && (
          <Text variant="label" tone="muted">
            {sub}
          </Text>
        )}
      </div>
      {under && <div style={{ position: 'relative', zIndex: 1, display: 'flex' }}>{under}</div>}
      <div
        style={{
          // no z-index or transform here: a stacking context of its own would leave the photo nothing to blend into
          position: 'absolute',
          right: framed ? 'var(--space-4)' : 0,
          bottom: framed ? 'calc(var(--space-5) + var(--radius-xl))' : 0,
          // a percentage margin is a share of the hero's width, like the photo's own height: crop is a share of the photo
          marginBottom: framed ? undefined : `${-crop * photoWidth(screen) * PHOTO_SHAPE * 100}%`,
          width: framed ? '46%' : `${photoWidth(screen) * 100}%`,
          aspectRatio: framed ? '3 / 4' : '4 / 5',
        }}
      >
        <PlantPhoto look={look} alt={name} />
      </div>
      {children && (
        <div style={{ position: 'relative', zIndex: 1, marginTop: 'auto', display: 'flex', gap: 'var(--space-2)' }}>
          {children}
        </div>
      )}
    </div>
  );
};
